using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using Windows.Devices.Enumeration;
using Windows.Devices.Bluetooth.Rfcomm;
using Windows.Networking.Sockets;
using Windows.Storage.Streams;

const int Port = 47831;
var bluetooth = new BluetoothBridge();
var sockets = new ConcurrentDictionary<Guid, WebSocket>();
var allowedOrigins = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
{
    "https://badcoder-app.vercel.app",
    "https://badcoder.vercel.app"
};

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls($"http://127.0.0.1:{Port}");
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(allowedOrigins.ToArray()).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();
app.Use(async (context, next) =>
{
    if (context.Request.Headers.ContainsKey("Access-Control-Request-Private-Network"))
        context.Response.Headers["Access-Control-Allow-Private-Network"] = "true";
    await next();
});
app.UseCors();
app.UseWebSockets();

app.MapGet("/api/status", () => Results.Json(new
{
    ready = true,
    connected = bluetooth.IsConnected,
    bluetooth = "RFCOMM"
}));

app.MapGet("/api/devices", async () =>
{
    try
    {
        var devices = await bluetooth.FindPeersAsync();
        return Results.Json(new { devices });
    }
    catch (Exception ex)
    {
        return Results.Problem(ex.Message, statusCode: 500);
    }
});

app.MapPost("/api/connect", async (ConnectRequest request) =>
{
    try
    {
        await bluetooth.ConnectAsync(request.DeviceId);
        return Results.Json(new { connected = bluetooth.IsConnected });
    }
    catch (Exception ex)
    {
        return Results.Json(new { connected = false, error = ex.Message }, statusCode: 400);
    }
});

app.MapPost("/api/send", async (SendRequest request) =>
{
    try
    {
        if (string.IsNullOrWhiteSpace(request.Text) || request.Text.Length > 16000)
            return Results.BadRequest(new { error = "Message must be between 1 and 16000 characters." });
        await bluetooth.SendAsync(request.Text);
        return Results.Ok(new { sent = true });
    }
    catch (Exception ex)
    {
        return Results.Problem(ex.Message, statusCode: 400);
    }
});

app.MapPost("/api/disconnect", async () =>
{
    await bluetooth.DisconnectAsync();
    return Results.Ok(new { connected = false });
});

app.Map("/ws", async context =>
{
    var origin = context.Request.Headers.Origin.ToString();
    if (!allowedOrigins.Contains(origin) || !context.WebSockets.IsWebSocketRequest)
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }

    using var ws = await context.WebSockets.AcceptWebSocketAsync();
    var id = Guid.NewGuid();
    sockets[id] = ws;
    try
    {
        var buffer = new byte[256];
        while (ws.State == WebSocketState.Open)
        {
            var result = await ws.ReceiveAsync(buffer, context.RequestAborted);
            if (result.MessageType == WebSocketMessageType.Close) break;
        }
    }
    catch (OperationCanceledException) { }
    catch (WebSocketException) { }
    finally
    {
        sockets.TryRemove(id, out _);
    }
});

bluetooth.MessageReceived += async text =>
{
    var payload = JsonSerializer.SerializeToUtf8Bytes(new { type = "message", text });
    foreach (var pair in sockets.ToArray())
    {
        if (pair.Value.State != WebSocketState.Open) continue;
        try { await pair.Value.SendAsync(payload, WebSocketMessageType.Text, true, CancellationToken.None); }
        catch { sockets.TryRemove(pair.Key, out _); }
    }
};

bluetooth.ConnectionChanged += async connected =>
{
    var payload = JsonSerializer.SerializeToUtf8Bytes(new { type = "status", connected });
    foreach (var pair in sockets.ToArray())
    {
        if (pair.Value.State != WebSocketState.Open) continue;
        try { await pair.Value.SendAsync(payload, WebSocketMessageType.Text, true, CancellationToken.None); }
        catch { sockets.TryRemove(pair.Key, out _); }
    }
};

await bluetooth.StartAdvertisingAsync();
Console.WriteLine("BAD CODER Bluetooth Companion is running.");
Console.WriteLine($"Local bridge: http://127.0.0.1:{Port}");
Console.WriteLine("Keep this window open while using Bluetooth Share.");
await app.RunAsync();

record ConnectRequest(string DeviceId);
record SendRequest(string Text);

sealed class BluetoothBridge
{
    private static readonly Guid ServiceId = Guid.Parse("7D6A4C21-9C3E-4F67-9B12-6BADC0DE4783");
    private RfcommServiceProvider? _provider;
    private StreamSocketListener? _listener;
    private StreamSocket? _socket;
    private DataReader? _reader;
    private DataWriter? _writer;
    private readonly SemaphoreSlim _writeLock = new(1, 1);
    private CancellationTokenSource? _receiveCts;

    public bool IsConnected => _socket is not null;
    public event Func<string, Task>? MessageReceived;
    public event Func<bool, Task>? ConnectionChanged;

    public async Task StartAdvertisingAsync()
    {
        _provider = await RfcommServiceProvider.CreateAsync(RfcommServiceId.FromUuid(ServiceId));
        _listener = new StreamSocketListener();
        _listener.ConnectionReceived += async (_, args) =>
        {
            await AttachSocketAsync(args.Socket);
        };
        await _listener.BindServiceNameAsync(
            _provider.ServiceId.AsString(),
            SocketProtectionLevel.BluetoothEncryptionWithAuthentication);
        _provider.StartAdvertising(_listener);
    }

    public async Task<object[]> FindPeersAsync()
    {
        var selector = RfcommDeviceService.GetDeviceSelector(RfcommServiceId.FromUuid(ServiceId));
        var found = await DeviceInformation.FindAllAsync(selector);
        return found.Select(d => (object)new { id = d.Id, name = d.Name }).ToArray();
    }

    public async Task ConnectAsync(string deviceId)
    {
        if (string.IsNullOrWhiteSpace(deviceId)) throw new ArgumentException("Choose a Bluetooth PC first.");
        var service = await RfcommDeviceService.FromIdAsync(deviceId)
            ?? throw new InvalidOperationException("Bluetooth service is no longer available. Scan again.");
        var socket = new StreamSocket();
        await socket.ConnectAsync(service.ConnectionHostName, service.ConnectionServiceName,
            SocketProtectionLevel.BluetoothEncryptionWithAuthentication);
        await AttachSocketAsync(socket);
    }

    private async Task AttachSocketAsync(StreamSocket socket)
    {
        await DisconnectAsync();
        _socket = socket;
        _reader = new DataReader(socket.InputStream) { InputStreamOptions = InputStreamOptions.Partial };
        _writer = new DataWriter(socket.OutputStream);
        _receiveCts = new CancellationTokenSource();
        if (ConnectionChanged is not null) await ConnectionChanged(true);
        _ = ReceiveLoopAsync(_receiveCts.Token);
    }

    public async Task SendAsync(string text)
    {
        if (_writer is null) throw new InvalidOperationException("Not connected to another PC.");
        var bytes = Encoding.UTF8.GetBytes(text);
        await _writeLock.WaitAsync();
        try
        {
            _writer.WriteUInt32((uint)bytes.Length);
            _writer.WriteBytes(bytes);
            await _writer.StoreAsync();
            await _writer.FlushAsync();
        }
        finally { _writeLock.Release(); }
    }

    private async Task ReceiveLoopAsync(CancellationToken cancellationToken)
    {
        try
        {
            while (!cancellationToken.IsCancellationRequested && _reader is not null)
            {
                var header = await _reader.LoadAsync(4).AsTask(cancellationToken);
                if (header < 4) break;
                var length = _reader.ReadUInt32();
                if (length == 0 || length > 65536) throw new InvalidDataException("Invalid Bluetooth message size.");
                var loaded = await _reader.LoadAsync(length).AsTask(cancellationToken);
                if (loaded != length) break;
                var bytes = new byte[checked((int)length)];
                _reader.ReadBytes(bytes);
                var message = Encoding.UTF8.GetString(bytes);
                if (MessageReceived is not null) await MessageReceived(message);
            }
        }
        catch (OperationCanceledException) { }
        catch (Exception ex) { Console.WriteLine($"Bluetooth receive: {ex.Message}"); }
        finally
        {
            await DisconnectAsync();
        }
    }

    public async Task DisconnectAsync()
    {
        _receiveCts?.Cancel();
        _receiveCts?.Dispose();
        _receiveCts = null;
        _reader?.Dispose();
        _writer?.Dispose();
        _reader = null;
        _writer = null;
        _socket?.Dispose();
        _socket = null;
        if (ConnectionChanged is not null) await ConnectionChanged(false);
    }
}

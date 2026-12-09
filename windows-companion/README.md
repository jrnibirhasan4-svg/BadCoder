# BAD CODER Bluetooth Companion (Windows)

This is the Windows-side bridge for the dashboard's **Bluetooth Share** page. It uses Windows Bluetooth Classic RFCOMM, not WebRTC and not Wi-Fi.

## Requirements

- Windows 10 version 2004 or newer / Windows 11
- Bluetooth adapter and driver enabled
- .NET 8 SDK to build
- Both PCs must run this companion app

## Build a self-contained Windows executable

From this folder in PowerShell:

```powershell
dotnet publish .\BadCoder.BluetoothCompanion.csproj -c Release -r win-x64 --self-contained true
```

The executable is written under:

```
bin\Release\net8.0-windows10.0.19041.0\win-x64\publish\BadCoder.BluetoothCompanion.exe
```

Run the executable on both PCs and keep it open. It advertises the BAD CODER RFCOMM service and exposes a loopback-only bridge on 127.0.0.1:47831 for the signed-in dashboard.

## Pairing and connection

1. Turn Bluetooth on in Windows on both PCs.
2. Run the companion executable on both PCs.
3. Open BAD CODER > Bluetooth Share on both PCs.
4. Scan for the other PC's BAD CODER RFCOMM service and connect.
5. Keep the companion process and dashboard page open while chatting.

The companion does not automatically pair Windows devices in Settings; RFCOMM service discovery and an authenticated Bluetooth socket are used. Windows may prompt for authorization depending on adapter/driver/security state.

## Security

- The bridge binds only to 127.0.0.1, never to the LAN.
- WebSocket requests are restricted to the production BAD CODER origin.
- Bluetooth RFCOMM uses Windows Bluetooth authenticated encryption.
- Text is relayed only between the connected Bluetooth peers; this companion does not persist messages.

## Current status

Source scaffold is committed, but it has **not yet been compiled or tested on two physical Bluetooth PCs**. Do not distribute it as a finished installer until it builds and the two-PC connection test passes. A signed installer and robust reconnect/pairing UX are still required.

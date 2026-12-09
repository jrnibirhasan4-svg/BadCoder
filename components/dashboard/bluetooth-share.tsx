"use client";

import * as React from "react";
import { Bluetooth, BluetoothConnected, BluetoothSearching, Copy, Loader2, Radio, RefreshCw, Send, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";

type Device = { id: string; name: string };
type ChatMessage = { id: number; text: string; mine: boolean; time: string };

const AGENT = "http://127.0.0.1:47831";

export default function BluetoothShare() {
  const [agentReady, setAgentReady] = React.useState(false);
  const [devices, setDevices] = React.useState<Device[]>([]);
  const [selected, setSelected] = React.useState("");
  const [connected, setConnected] = React.useState(false);
  const [scanning, setScanning] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [error, setError] = React.useState("");
  const socket = React.useRef<WebSocket | null>(null);
  const id = React.useRef(0);

  const addMessage = React.useCallback((text: string, mine: boolean) => {
    setMessages((items) => [...items, { id: ++id.current, text, mine, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }]);
  }, []);

  const checkAgent = React.useCallback(async () => {
    try {
      const response = await fetch(AGENT + "/api/status", { cache: "no-store" });
      if (!response.ok) throw new Error("Companion app unavailable");
      const data = await response.json() as { ready: boolean; connected: boolean };
      setAgentReady(data.ready);
      setConnected(data.connected);
      // The other PC may initiate the RFCOMM connection. In that case this
      // dashboard must still attach its local WebSocket to receive messages.
      if (data.connected && (!socket.current || socket.current.readyState === WebSocket.CLOSED)) {
        openSocket();
      } else if (!data.connected && socket.current) {
        socket.current.close();
        socket.current = null;
      }
      setError("");
    } catch {
      setAgentReady(false);
      setConnected(false);
    }
  }, []);

  React.useEffect(() => {
    void checkAgent();
    const timer = window.setInterval(() => void checkAgent(), 5000);
    return () => {
      window.clearInterval(timer);
      socket.current?.close();
    };
  }, [checkAgent]);

  async function scan() {
    setScanning(true);
    setError("");
    try {
      const response = await fetch(AGENT + "/api/devices");
      if (!response.ok) throw new Error("Device scan failed");
      const data = await response.json() as { devices: Device[] };
      setDevices(data.devices);
      if (!data.devices.length) setError("কোনো compatible Bluetooth device পাওয়া যায়নি। দুই PC-তেই Companion App চালু আছে এবং Bluetooth On আছে কি না দেখুন।");
    } catch {
      setError("Bluetooth Companion App-এর সঙ্গে যোগাযোগ করা যাচ্ছে না। Windows app চালু আছে কি না দেখুন।");
    } finally {
      setScanning(false);
    }
  }

  async function connect() {
    if (!selected) return;
    setError("");
    try {
      const response = await fetch(AGENT + "/api/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: selected }),
      });
      const data = await response.json() as { connected?: boolean; error?: string };
      if (!response.ok || !data.connected) throw new Error(data.error || "Bluetooth connection failed");
      setConnected(true);
      openSocket();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bluetooth connection failed");
    }
  }

  function openSocket() {
    socket.current?.close();
    const ws = new WebSocket("ws://127.0.0.1:47831/ws");
    socket.current = ws;
    ws.onmessage = (event) => {
      try {
        const packet = JSON.parse(String(event.data)) as { type: string; text?: string; connected?: boolean };
        if (packet.type === "message" && packet.text) addMessage(packet.text, false);
        if (packet.type === "status") setConnected(Boolean(packet.connected));
      } catch { /* Ignore malformed local agent packets. */ }
    };
    ws.onclose = () => setConnected(false);
    ws.onerror = () => setError("Local Bluetooth bridge connection পাওয়া যায়নি।");
  }

  async function send() {
    const text = draft.trim();
    if (!text) return;
    try {
      const response = await fetch(AGENT + "/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) throw new Error("Message send failed");
      addMessage(text, true);
      setDraft("");
    } catch {
      setError("Message পাঠানো যায়নি। Bluetooth connection পরীক্ষা করুন।");
    }
  }

  async function disconnect() {
    try { await fetch(AGENT + "/api/disconnect", { method: "POST" }); } catch { /* local app may already be closed */ }
    socket.current?.close();
    setConnected(false);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand"><Bluetooth className="h-4 w-4" /> BLUETOOTH CLASSIC</div>
          <h1 className="text-3xl font-extrabold tracking-tight">Bluetooth Share</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Windows PC থেকে Bluetooth-এর মাধ্যমে সরাসরি Text আদান-প্রদান করুন। Internet বা একই Wi-Fi প্রয়োজন নেই।</p>
        </div>
        <Button variant="outline" onClick={() => void checkAgent()}><RefreshCw className="h-4 w-4" /> Check Companion</Button>
      </div>

      <div className="card flex items-center gap-3 p-4">
        <span className={connected ? "grid h-10 w-10 place-items-center rounded-xl bg-success/10 text-success" : "grid h-10 w-10 place-items-center rounded-xl bg-surface-2 text-muted"}>
          {connected ? <BluetoothConnected className="h-5 w-5" /> : <Unplug className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{connected ? "Bluetooth connected" : agentReady ? "Companion app detected" : "Companion app not detected"}</p>
          <p className="mt-0.5 text-xs text-muted">{agentReady ? "Windows Bluetooth service is available to the dashboard." : "Install and open BAD CODER Bluetooth Companion on this PC."}</p>
        </div>
        <span className={connected ? "rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success" : "rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted"}>{connected ? "Connected" : agentReady ? "Ready" : "Offline"}</span>
      </div>

      {!agentReady && <section className="card space-y-3 p-5">
        <h2 className="font-bold">First-time setup</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-muted">
          <li><a className="font-semibold text-brand underline" href="https://github.com/jrnibirhasan4-svg/BadCoder/actions/runs/48371664826" target="_blank" rel="noreferrer">Download Windows Companion ZIP</a> — Actions পেজের Artifacts থেকে ZIP নামান।</li>
          <li>ZIP extract করে দুই PC-তেই <strong>BadCoder.BluetoothCompanion.exe</strong> চালু করুন। এটি self-contained; আলাদা .NET install লাগবে না।</li>
          <li>দুই PC-তেই Bluetooth On রাখুন। Windows Firewall prompt এলে Private network access দিন।</li>
          <li>এই পেজ refresh করে Companion status check করুন, তারপর Scan করে অন্য PC-তে Connect করুন।</li>
        </ol>
        <p className="text-xs text-muted">এটি unsigned test build, installer নয়। প্রথমে দুইটি Windows PC-তে বাস্তব Bluetooth test করা বাকি।</p>
      </section>}

      {agentReady && !connected && <section className="card space-y-4 p-5">
        <div className="flex items-center gap-2"><BluetoothSearching className="h-5 w-5 text-brand" /><h2 className="font-bold">Find nearby PC</h2></div>
        <p className="text-sm text-muted">অন্য PC-তে Companion App চালু রাখুন। তারপর Scan করে device select করুন।</p>
        <Button onClick={() => void scan()} disabled={scanning}>{scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />} Scan Bluetooth Devices</Button>
        {devices.map((device) => <label key={device.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3">
          <input type="radio" name="bluetooth-device" checked={selected === device.id} onChange={() => setSelected(device.id)} />
          <Bluetooth className="h-5 w-5 text-brand" /><span className="text-sm font-medium">{device.name}</span>
        </label>)}
        {selected && <Button onClick={() => void connect()}>Connect to PC</Button>}
      </section>}

      {connected && <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div><h2 className="font-bold">Bluetooth text chat</h2><p className="mt-1 text-xs text-muted">Direct Bluetooth Classic RFCOMM connection</p></div>
          <Button size="sm" variant="outline" onClick={() => void disconnect()}><Unplug className="h-4 w-4" /> Disconnect</Button>
        </div>
        <div className="flex min-h-64 flex-col gap-3 p-4 sm:p-5">
          {messages.length === 0 ? <p className="py-12 text-center text-sm text-muted">Bluetooth connected. Send your first message.</p> : messages.map((m) => <div key={m.id} className={m.mine ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-4 py-2.5 text-sm text-white" : "mr-auto max-w-[85%] rounded-2xl rounded-bl-sm bg-surface-2 px-4 py-2.5 text-sm"}><p className="whitespace-pre-wrap break-words">{m.text}</p><p className="mt-1 text-right text-[10px] opacity-70">{m.time}</p></div>)}
        </div>
        <div className="flex items-end gap-2 border-t border-line p-3 sm:p-4">
          <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} placeholder="Write a message…" />
          <Button onClick={() => void send()} disabled={!draft.trim()} className="h-12"><Send className="h-4 w-4" /> Send</Button>
        </div>
      </section>}

      {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{error}</div>}

      <div className="rounded-xl border border-line bg-surface-2/50 p-4 text-xs leading-5 text-muted">
        <p className="font-semibold text-fg">Connection details</p>
        <p className="mt-1">এই সেকশন Bluetooth Classic RFCOMM ব্যবহারের জন্য তৈরি। এটি Nearby Share-এর Wi-Fi/WebRTC connection থেকে আলাদা। Bluetooth range adapter ও পরিবেশের ওপর নির্ভর করবে।</p>
      </div>
    </div>
  );
}

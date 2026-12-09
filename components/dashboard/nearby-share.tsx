"use client";

import * as React from "react";
import { ArrowDown, Check, Copy, Link2, Loader2, MessageSquare, Radio, RefreshCw, Send, Unplug, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";

type ChatMessage = { id: number; text: string; mine: boolean; time: string };
type Signal = { type: "offer" | "answer"; sdp: string };

function waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const timeout = window.setTimeout(done, 15000);
    function done() {
      window.clearTimeout(timeout);
      pc.removeEventListener("icegatheringstatechange", check);
      resolve();
    }
    function check() {
      if (pc.iceGatheringState === "complete") done();
    }
    pc.addEventListener("icegatheringstatechange", check);
  });
}

function makeCode(signal: RTCSessionDescriptionInit): string {
  if ((signal.type !== "offer" && signal.type !== "answer") || !signal.sdp) {
    throw new Error("Connection code তৈরি করা যায়নি।");
  }
  return JSON.stringify({ type: signal.type, sdp: signal.sdp } satisfies Signal);
}

function readCode(value: string, expected: Signal["type"]): RTCSessionDescriptionInit {
  const parsed = JSON.parse(value) as Partial<Signal>;
  if (parsed.type !== expected || typeof parsed.sdp !== "string" || !parsed.sdp.includes("v=0")) {
    throw new Error(expected === "offer" ? "সঠিক Offer Code দিন।" : "সঠিক Reply Code দিন।");
  }
  return { type: parsed.type, sdp: parsed.sdp };
}

export default function NearbyShare() {
  const peerRef = React.useRef<RTCPeerConnection | null>(null);
  const channelRef = React.useRef<RTCDataChannel | null>(null);
  const nextId = React.useRef(0);
  const [status, setStatus] = React.useState("Not connected");
  const [connected, setConnected] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [role, setRole] = React.useState<"create" | "join" | null>(null);
  const [offerCode, setOfferCode] = React.useState("");
  const [replyCode, setReplyCode] = React.useState("");
  const [offerInput, setOfferInput] = React.useState("");
  const [replyInput, setReplyInput] = React.useState("");
  const [draft, setDraft] = React.useState("");
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [copied, setCopied] = React.useState<"offer" | "reply" | null>(null);
  const [error, setError] = React.useState("");

  const addMessage = React.useCallback((text: string, mine: boolean) => {
    setMessages((old) => [...old, {
      id: ++nextId.current,
      text,
      mine,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    }]);
  }, []);

  const bindChannel = React.useCallback((channel: RTCDataChannel) => {
    channelRef.current = channel;
    channel.onopen = () => {
      setConnected(true);
      setStatus("Connected — ready to share");
      setError("");
    };
    channel.onclose = () => {
      setConnected(false);
      setStatus("Connection closed");
    };
    channel.onerror = () => setError("Connection-এ সমস্যা হয়েছে। আবার Pair করে দেখুন।");
    channel.onmessage = (event) => {
      if (typeof event.data === "string") addMessage(event.data, false);
    };
  }, [addMessage]);

  const newPeer = React.useCallback(() => {
    channelRef.current?.close();
    peerRef.current?.close();
    const pc = new RTCPeerConnection({ iceServers: [] });
    peerRef.current = pc;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") {
        setConnected(false);
        setStatus("Could not connect");
        setError("দুই PC একই Wi-Fi/Hotspot-এ আছে কি না দেখুন। Router-এর AP/client isolation বন্ধ থাকতে হবে।");
      } else if (pc.connectionState === "disconnected") {
        setConnected(false);
        setStatus("Connection interrupted");
      }
    };
    return pc;
  }, []);

  React.useEffect(() => () => {
    channelRef.current?.close();
    peerRef.current?.close();
  }, []);

  async function createOffer() {
    setWorking(true);
    setError("");
    setOfferCode("");
    setReplyCode("");
    setRole("create");
    setStatus("Preparing connection code…");
    try {
      const pc = newPeer();
      bindChannel(pc.createDataChannel("badcoder-text", { ordered: true }));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);
      if (!pc.localDescription?.sdp) throw new Error("Offer তৈরি করা যায়নি।");
      setOfferCode(makeCode(pc.localDescription));
      setStatus("Offer ready — send it to the other PC");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Offer তৈরি করা যায়নি।");
      setStatus("Could not prepare connection");
    } finally {
      setWorking(false);
    }
  }

  async function joinWithOffer() {
    setWorking(true);
    setError("");
    setReplyCode("");
    setRole("join");
    setStatus("Reading offer…");
    try {
      const offer = readCode(offerInput.trim(), "offer");
      const pc = newPeer();
      pc.ondatachannel = (event) => bindChannel(event.channel);
      await pc.setRemoteDescription(offer);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc);
      if (!pc.localDescription?.sdp) throw new Error("Reply Code তৈরি করা যায়নি।");
      setReplyCode(makeCode(pc.localDescription));
      setStatus("Reply ready — send it back to the first PC");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Offer গ্রহণ করা যায়নি।");
      setStatus("Could not join");
    } finally {
      setWorking(false);
    }
  }

  async function finishPairing() {
    setWorking(true);
    setError("");
    setStatus("Connecting to the other PC…");
    try {
      const answer = readCode(replyInput.trim(), "answer");
      const pc = peerRef.current;
      if (!pc) throw new Error("আগে Create Connection চাপুন।");
      await pc.setRemoteDescription(answer);
      setStatus("Connecting… keep this page open");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reply Code গ্রহণ করা যায়নি।");
      setStatus("Could not finish pairing");
    } finally {
      setWorking(false);
    }
  }

  async function copyCode(value: string, which: "offer" | "reply") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(which);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      setError("Copy করা যায়নি। Code select করে manually copy করুন।");
    }
  }

  function sendMessage() {
    const text = draft.trim();
    const channel = channelRef.current;
    if (!text || !channel || channel.readyState !== "open") return;
    channel.send(text);
    addMessage(text, true);
    setDraft("");
  }

  function reset() {
    channelRef.current?.close();
    peerRef.current?.close();
    peerRef.current = null;
    channelRef.current = null;
    setConnected(false);
    setRole(null);
    setStatus("Not connected");
    setOfferCode("");
    setReplyCode("");
    setOfferInput("");
    setReplyInput("");
    setMessages([]);
    setError("");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand"><Radio className="h-4 w-4" /> LOCAL NETWORK</div>
          <h1 className="text-3xl font-extrabold tracking-tight">Nearby Text Share</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">একই Wi-Fi বা Hotspot-এ থাকা দুই PC-র মধ্যে সরাসরি Text আদান-প্রদান করুন। Internet ছাড়াই কাজ করবে।</p>
        </div>
        <Button variant="outline" onClick={reset}><RefreshCw className="h-4 w-4" /> Reset</Button>
      </div>

      <div className="card flex items-center gap-3 p-4">
        <span className={connected ? "grid h-10 w-10 place-items-center rounded-xl bg-success/10 text-success" : "grid h-10 w-10 place-items-center rounded-xl bg-surface-2 text-muted"}>
          {connected ? <Wifi className="h-5 w-5" /> : <Unplug className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{status}</p>
          <p className="mt-0.5 text-xs text-muted">{connected ? "Your messages go directly between the two PCs." : "Keep both PCs on the same local Wi-Fi or hotspot."}</p>
        </div>
        <span className={connected ? "rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success" : "rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted"}>{connected ? "Online locally" : "Waiting"}</span>
      </div>

      {!connected && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="card space-y-3 p-5">
            <div className="flex items-center gap-2"><Link2 className="h-5 w-5 text-brand" /><h2 className="font-bold">PC 1 — Create connection</h2></div>
            <p className="text-sm leading-6 text-muted">এই PC-তে Offer Code তৈরি করুন। Code-টি PC 2-তে পাঠান।</p>
            <Button onClick={createOffer} disabled={working}>{working && role === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />} Create Connection</Button>
            {offerCode && <div className="space-y-2">
              <label className="text-xs font-semibold text-muted">OFFER CODE — PC 2-তে দিন</label>
              <Textarea readOnly value={offerCode} rows={5} className="font-mono text-xs" />
              <Button variant="outline" onClick={() => copyCode(offerCode, "offer")}><Copy className="h-4 w-4" /> {copied === "offer" ? "Copied" : "Copy Offer Code"}</Button>
            </div>}
            {role === "create" && offerCode && <div className="space-y-2 border-t border-line pt-3">
              <label className="text-xs font-semibold text-muted">PC 2-এর REPLY CODE এখানে দিন</label>
              <Textarea value={replyInput} onChange={(e) => setReplyInput(e.target.value)} rows={4} placeholder="Paste Reply Code here…" className="font-mono text-xs" />
              <Button onClick={finishPairing} disabled={working || !replyInput.trim()}>{working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Complete Pairing</Button>
            </div>}
          </section>

          <section className="card space-y-3 p-5">
            <div className="flex items-center gap-2"><MessageSquare className="h-5 w-5 text-brand" /><h2 className="font-bold">PC 2 — Join connection</h2></div>
            <p className="text-sm leading-6 text-muted">PC 1 থেকে পাওয়া Offer Code এখানে Paste করে Reply Code তৈরি করুন।</p>
            <Textarea value={offerInput} onChange={(e) => setOfferInput(e.target.value)} rows={5} placeholder="Paste Offer Code here…" className="font-mono text-xs" />
            <Button onClick={joinWithOffer} disabled={working || !offerInput.trim()}>{working && role === "join" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowDown className="h-4 w-4" />} Generate Reply Code</Button>
            {replyCode && <div className="space-y-2 border-t border-line pt-3">
              <label className="text-xs font-semibold text-muted">REPLY CODE — PC 1-এ ফেরত দিন</label>
              <Textarea readOnly value={replyCode} rows={5} className="font-mono text-xs" />
              <Button variant="outline" onClick={() => copyCode(replyCode, "reply")}><Copy className="h-4 w-4" /> {copied === "reply" ? "Copied" : "Copy Reply Code"}</Button>
            </div>}
          </section>
        </div>
      )}

      {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{error}</div>}

      {connected && (
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div><h2 className="font-bold">Private local chat</h2><p className="mt-1 text-xs text-muted">Direct, encrypted WebRTC connection</p></div>
            <Button size="sm" variant="outline" onClick={reset}><Unplug className="h-4 w-4" /> Disconnect</Button>
          </div>
          <div className="flex min-h-64 flex-col gap-3 p-4 sm:p-5">
            {messages.length === 0 ? <div className="grid flex-1 place-items-center py-10 text-center text-sm text-muted"><div><MessageSquare className="mx-auto mb-2 h-7 w-7 opacity-50" />Connection ready. Send your first message.</div></div> : messages.map((m) => (
              <div key={m.id} className={m.mine ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-4 py-2.5 text-sm text-white" : "mr-auto max-w-[85%] rounded-2xl rounded-bl-sm bg-surface-2 px-4 py-2.5 text-sm"}>
                <p className="whitespace-pre-wrap break-words">{m.text}</p><p className={m.mine ? "mt-1 text-right text-[10px] text-white/70" : "mt-1 text-right text-[10px] text-muted"}>{m.time}</p>
              </div>
            ))}
          </div>
          <div className="flex items-end gap-2 border-t border-line p-3 sm:p-4">
            <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} placeholder="Write a message…" className="max-h-36 min-h-12 resize-y" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} />
            <Button onClick={sendMessage} disabled={!draft.trim()} className="h-12"><Send className="h-4 w-4" /> Send</Button>
          </div>
        </section>
      )}

      <div className="rounded-xl border border-line bg-surface-2/50 p-4 text-xs leading-5 text-muted">
        <p className="font-semibold text-fg">Important</p>
        <p className="mt-1">প্রথমবার Pair করার সময় দুই PC-তেই এই পেজ খোলা রাখুন। Text সরাসরি local network দিয়ে যাবে; কোনো cloud/server-এ message save হবে না। Router-এ client isolation চালু থাকলে বা Windows Firewall connection block করলে Pair নাও হতে পারে। ১৬–৩৩ ফুট দূরত্ব Wi-Fi signal-এর ওপর নির্ভর করবে, নিশ্চিত সীমা নয়।</p>
      </div>
    </div>
  );
}

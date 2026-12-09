"use client";
import * as React from "react";
import { Flag, Inbox, Link2Off, Share2, TriangleAlert } from "lucide-react";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modal, useConfirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { DataTable } from "@/components/admin/data-table";
import { emailOf, one } from "@/components/admin/helpers";
import { api } from "@/lib/client";
import { cn, formatDate } from "@/lib/utils";

interface ShareRow {
  id: string;
  resource_type: "file" | "text";
  mode: "public" | "private";
  allow_download: boolean;
  expires_at: string | null;
  revoked_at: string | null;
  view_count: number;
  download_count: number;
  created_at: string;
  profiles: unknown;
  files: unknown;
  texts: unknown;
}
interface ReportRow {
  id: string;
  share_id: string | null;
  reason: string;
  details: string | null;
  status: "open" | "reviewed" | "dismissed";
  created_at: string;
}
interface MessageRow {
  id: string;
  name: string;
  email: string;
  message: string;
  created_at: string;
}

const TABS = [
  { v: "links", l: "Share links", i: Share2 },
  { v: "reports", l: "Abuse reports", i: Flag },
  { v: "messages", l: "Contact messages", i: Inbox },
] as const;

export default function AdminSharesPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [tab, setTab] = React.useState<(typeof TABS)[number]["v"]>("links");
  const [activeOnly, setActiveOnly] = React.useState(true);
  const [tick, setTick] = React.useState(0);
  const [killOpen, setKillOpen] = React.useState(false);
  const [killText, setKillText] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function revoke(s: ShareRow) {
    if (!(await confirm({ title: "Revoke this link?", description: `Anyone using this ${s.mode} link loses access immediately.`, confirmLabel: "Revoke link", destructive: true }))) return;
    try {
      await api(`/api/admin/shares/${s.id}`, { method: "DELETE" });
      toast.success("Link revoked");
      setTick((t) => t + 1);
    } catch (e) {
      toast.error("Could not revoke", (e as Error).message);
    }
  }
  async function setReport(r: ReportRow, status: ReportRow["status"]) {
    try {
      await api(`/api/admin/reports/${r.id}`, { method: "PATCH", body: { status } });
      setTick((t) => t + 1);
    } catch (e) {
      toast.error("Could not update", (e as Error).message);
    }
  }
  async function killAll() {
    setBusy(true);
    try {
      const r = await api<{ revoked: number }>("/api/admin/shares/revoke-all", { method: "POST", body: { confirm: "REVOKE ALL" } });
      toast.success(`${r.revoked} links revoked`);
      setKillOpen(false);
      setKillText("");
      setTick((t) => t + 1);
    } catch (e) {
      toast.error("Could not revoke", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Share Links"
        description="Every link on the platform. Tokens are never shown, only the owner can copy a link."
        actions={
          <Button variant="danger" onClick={() => setKillOpen(true)}>
            <TriangleAlert className="h-4 w-4" /> Revoke all links
          </Button>
        }
      />
      <div className="mb-4 inline-flex flex-wrap rounded-xl border border-line bg-surface p-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.v} role="tab" aria-selected={tab === t.v} onClick={() => setTab(t.v)} className={cn("inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition", tab === t.v ? "bg-brand/12 text-brand" : "text-muted hover:text-fg")}>
            <t.i className="h-4 w-4" /> {t.l}
          </button>
        ))}
      </div>

      {tab === "links" && (
        <DataTable<ShareRow>
          resource="shares"
          query={activeOnly ? "active=1" : ""}
          refreshKey={tick}
          searchable={false}
          empty={{ icon: Share2, title: "No links", description: activeOnly ? "No active links right now." : undefined }}
          toolbar={
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Active only
            </label>
          }
          columns={[
            { key: "what", header: "Item", render: (s) => <span className="font-semibold">{s.resource_type === "file" ? one(s.files as { name: string })?.name ?? "Deleted file" : one(s.texts as { title: string })?.title ?? "Deleted text"}</span> },
            { key: "owner", header: "Owner", hideOnMobile: true, render: (s) => <span className="text-muted">{emailOf(s.profiles)}</span> },
            { key: "mode", header: "Type", render: (s) => <Badge tone={s.mode === "private" ? "warning" : "brand"}>{s.mode === "private" ? "Password" : "Public"}</Badge> },
            {
              key: "state",
              header: "State",
              render: (s) =>
                s.revoked_at ? <Badge tone="danger">Revoked</Badge> : s.expires_at && new Date(s.expires_at) <= new Date() ? <Badge>Expired</Badge> : <Badge tone="success">Active</Badge>,
            },
            { key: "use", header: "Views / downloads", hideOnMobile: true, render: (s) => <span className="text-muted">{s.view_count} / {s.download_count}</span> },
            { key: "exp", header: "Expires", hideOnMobile: true, render: (s) => <span className="text-muted">{s.expires_at ? formatDate(s.expires_at, true) : "Never"}</span> },
            {
              key: "act",
              header: "",
              className: "text-right",
              render: (s) =>
                !s.revoked_at && (
                  <Button size="sm" variant="ghost" className="text-danger hover:bg-danger/10" onClick={() => revoke(s)}>
                    <Link2Off className="h-4 w-4" /> Revoke
                  </Button>
                ),
            },
          ]}
        />
      )}

      {tab === "reports" && (
        <DataTable<ReportRow>
          resource="reports"
          refreshKey={tick}
          searchable={false}
          empty={{ icon: Flag, title: "No reports", description: "Reports submitted from shared pages appear here." }}
          columns={[
            { key: "reason", header: "Reason", render: (r) => <span className="font-semibold">{r.reason}</span> },
            { key: "details", header: "Details", hideOnMobile: true, render: (r) => <span className="line-clamp-2 max-w-md text-muted">{r.details || "-"}</span> },
            { key: "status", header: "Status", render: (r) => <Badge tone={r.status === "open" ? "warning" : "neutral"}>{r.status}</Badge> },
            { key: "date", header: "Received", hideOnMobile: true, render: (r) => <span className="text-muted">{formatDate(r.created_at, true)}</span> },
            {
              key: "act",
              header: "",
              className: "text-right",
              render: (r) => (
                <div className="flex justify-end gap-1.5">
                  {r.status !== "reviewed" && <Button size="sm" variant="outline" onClick={() => setReport(r, "reviewed")}>Reviewed</Button>}
                  {r.status !== "dismissed" && <Button size="sm" variant="ghost" onClick={() => setReport(r, "dismissed")}>Dismiss</Button>}
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === "messages" && (
        <DataTable<MessageRow>
          resource="messages"
          searchable={false}
          empty={{ icon: Inbox, title: "No messages", description: "Messages from the landing page contact form appear here." }}
          columns={[
            { key: "from", header: "From", render: (m) => (<div><p className="font-semibold">{m.name}</p><a href={`mailto:${m.email}`} className="text-xs text-brand hover:underline">{m.email}</a></div>) },
            { key: "msg", header: "Message", render: (m) => <span className="line-clamp-3 max-w-xl whitespace-pre-line text-muted">{m.message}</span> },
            { key: "date", header: "Received", hideOnMobile: true, render: (m) => <span className="text-muted">{formatDate(m.created_at, true)}</span> },
          ]}
        />
      )}

      <Modal
        open={killOpen}
        onClose={() => setKillOpen(false)}
        title="Revoke every active link?"
        size="sm"
        locked={busy}
        footer={
          <>
            <Button variant="ghost" onClick={() => setKillOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={killText !== "REVOKE ALL"} loading={busy} onClick={killAll}>Revoke all</Button>
          </>
        }
      >
        <p className="text-sm text-muted">Every public and private link on the platform stops working immediately. Users must create new links. Type <span className="font-mono font-semibold text-fg">REVOKE ALL</span> to confirm.</p>
        <Input className="mt-4" value={killText} onChange={(e) => setKillText(e.target.value)} aria-label="Type REVOKE ALL" autoComplete="off" />
      </Modal>
    </div>
  );
}

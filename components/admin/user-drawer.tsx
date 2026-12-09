"use client";
import * as React from "react";
import Link from "next/link";
import { Ban, KeyRound, LogOut, Minus, Plus, ShieldCheck, Trash2, UserCheck, UserX } from "lucide-react";
import { Modal, useConfirm } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge, ErrorNotice, ProgressBar, Skeleton } from "@/components/ui/feedback";
import { Input, Label, Switch } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { TextViewer } from "@/components/admin/text-viewer";
import { api } from "@/lib/client";
import { formatBytes, formatDate, timeAgo } from "@/lib/utils";

interface Detail {
  profile: { id: string; email: string; role: string; status: "active" | "suspended"; can_upload: boolean; created_at: string; last_seen_at: string | null };
  blocked: boolean;
  isOwner: boolean;
  usage: { used_bytes: number; reserved_bytes: number; file_count: number } | null;
  limitBytes: number;
  fileCount: number;
  activeShares: number;
  texts: number;
  recentFiles: { id: string; name: string; size_bytes: number; created_at: string; deleted_at: string | null }[];
  recentTexts: { id: string; title: string; updated_at: string }[];
}

const GB = 1024 ** 3;

export function UserDrawer({ userId, onClose, onChanged }: { userId: string | null; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [d, setD] = React.useState<Detail | null>(null);
  const [error, setError] = React.useState("");
  const [limitGb, setLimitGb] = React.useState("1");
  const [reason, setReason] = React.useState("");
  const [deleteEmail, setDeleteEmail] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [textId, setTextId] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    if (!userId) return;
    api<Detail>(`/api/admin/users/${userId}`)
      .then((r) => {
        setD(r);
        setLimitGb(String(+(r.limitBytes / GB).toFixed(3)));
        setError("");
      })
      .catch((e) => setError(e.message));
  }, [userId]);

  React.useEffect(() => {
    setD(null);
    setError("");
    setReason("");
    setDeleteEmail("");
    load();
  }, [userId, load]);

  const run = async (key: string, fn: () => Promise<unknown>, ok: string, close = false) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      onChanged();
      if (close) onClose();
      else load();
    } catch (e) {
      toast.error("Action failed", (e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const patch = (body: Record<string, unknown>) => api(`/api/admin/users/${userId}`, { method: "PATCH", body });
  const act = (body: Record<string, unknown>) => api(`/api/admin/users/${userId}/actions`, { method: "POST", body });

  const pct = d && d.limitBytes ? (((d.usage?.used_bytes ?? 0) as number) / d.limitBytes) * 100 : 0;
  const protectedAcct = !!d?.isOwner;
  const bump = (delta: number) => setLimitGb((v) => String(Math.max(0, +((parseFloat(v) || 0) + delta).toFixed(3))));

  return (
    <>
      <Modal open={!!userId} onClose={onClose} title={d?.profile.email ?? "User"} description="Account details and controls" size="lg">
        {error ? (
          <ErrorNotice message={error} onRetry={load} />
        ) : !d ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-24" />
            <Skeleton className="h-40" />
          </div>
        ) : (
          <div className="space-y-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={d.profile.status === "active" ? "success" : "danger"}>{d.profile.status === "active" ? "Active" : "Suspended"}</Badge>
              {d.blocked && <Badge tone="danger">Email blocked</Badge>}
              {!d.profile.can_upload && <Badge tone="warning">Uploads off</Badge>}
              {d.isOwner && <Badge tone="brand">Owner</Badge>}
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted">Created</dt>
                <dd className="mt-0.5 font-semibold">{formatDate(d.profile.created_at, true)}</dd>
              </div>
              <div>
                <dt className="text-muted">Last login</dt>
                <dd className="mt-0.5 font-semibold">{d.profile.last_seen_at ? `${formatDate(d.profile.last_seen_at, true)}` : "Never"}</dd>
              </div>
              <div>
                <dt className="text-muted">Shared links / texts</dt>
                <dd className="mt-0.5 font-semibold">
                  {d.activeShares} / {d.texts}
                </dd>
              </div>
            </dl>

            <section>
              <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wide text-muted">Storage</h3>
              <div className="flex items-baseline justify-between text-sm">
                <span>
                  {formatBytes(d.usage?.used_bytes ?? 0)} of {formatBytes(d.limitBytes, 1)} &middot; {d.fileCount} files
                </span>
                <span className="text-muted">{formatBytes(Math.max(d.limitBytes - (d.usage?.used_bytes ?? 0) - (d.usage?.reserved_bytes ?? 0), 0))} free</span>
              </div>
              <ProgressBar value={pct} tone={pct >= 90 ? "danger" : "brand"} className="mt-2" />
              <div className="mt-4 flex flex-wrap items-end gap-2">
                <div className="w-36">
                  <Label htmlFor="limit">Limit (GB)</Label>
                  <Input id="limit" type="number" min={0} step={0.5} value={limitGb} onChange={(e) => setLimitGb(e.target.value)} className="h-10" />
                </div>
                <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => bump(-1)} aria-label="Decrease by 1 GB">
                  <Minus className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => bump(1)} aria-label="Increase by 1 GB">
                  <Plus className="h-4 w-4" />
                </Button>
                <Button
                  loading={busy === "limit"}
                  onClick={() => {
                    const n = parseFloat(limitGb);
                    if (!Number.isFinite(n) || n < 0) return toast.error("Enter a valid limit");
                    run("limit", () => patch({ limitBytes: Math.round(n * GB) }), "Storage limit updated");
                  }}
                >
                  Set limit
                </Button>
              </div>
            </section>

            <section className="rounded-xl border border-line p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold">Allow uploads</p>
                  <p className="text-[13px] text-muted">When off, this account cannot upload new files.</p>
                </div>
                <Switch checked={d.profile.can_upload} onChange={(v) => run("upload", () => patch({ canUpload: v }), v ? "Uploads enabled" : "Uploads disabled")} label="Allow uploads" disabled={!!busy} />
              </div>
            </section>

            <section>
              <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wide text-muted">Account controls</h3>
              <div className="flex flex-wrap gap-2">
                {d.profile.status === "active" ? (
                  <Button
                    variant="outline"
                    disabled={protectedAcct}
                    loading={busy === "status"}
                    onClick={async () => {
                      if (await confirm({ title: "Suspend this account?", description: "The user is signed out everywhere and cannot sign in until reactivated. Their files are kept.", confirmLabel: "Suspend", destructive: true }))
                        run("status", () => patch({ status: "suspended" }), "Account suspended");
                    }}
                  >
                    <UserX className="h-4 w-4" /> Suspend
                  </Button>
                ) : (
                  <Button variant="outline" loading={busy === "status"} onClick={() => run("status", () => patch({ status: "active" }), "Account reactivated")}>
                    <UserCheck className="h-4 w-4" /> Reactivate
                  </Button>
                )}
                <Button
                  variant="outline"
                  disabled={protectedAcct}
                  loading={busy === "revoke"}
                  onClick={async () => {
                    if (await confirm({ title: "Revoke all sessions?", description: "The user is signed out on every device. They can sign in again.", confirmLabel: "Revoke sessions", destructive: true }))
                      run("revoke", () => act({ action: "revoke_sessions" }), "Sessions revoked");
                  }}
                >
                  <LogOut className="h-4 w-4" /> Revoke sessions
                </Button>
              </div>
              {!d.blocked && !protectedAcct && (
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <div className="min-w-[200px] flex-1">
                    <Label htmlFor="reason" hint="optional">Block reason</Label>
                    <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="h-10" />
                  </div>
                  <Button
                    variant="outline"
                    loading={busy === "block"}
                    onClick={async () => {
                      if (await confirm({ title: `Block ${d.profile.email}?`, description: "The address is added to the blocklist, cannot register again, and every session is revoked immediately.", confirmLabel: "Block email", destructive: true }))
                        run("block", () => act({ action: "block_email", reason: reason || undefined }), "Email blocked");
                    }}
                  >
                    <Ban className="h-4 w-4" /> Block email
                  </Button>
                </div>
              )}
              {d.blocked && (
                <p className="mt-3 flex items-center gap-2 text-[13px] text-muted">
                  <ShieldCheck className="h-4 w-4" /> This email is on the blocklist. Manage it in{" "}
                  <Link href="/admin/blocklist" className="font-semibold text-brand hover:underline">Email Blocklist</Link>.
                </p>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[13px] font-bold uppercase tracking-wide text-muted">Recent files</h3>
                <Link href={`/admin/files?owner=${d.profile.id}`} className="text-[13px] font-semibold text-brand hover:underline">All files</Link>
              </div>
              {d.recentFiles.length === 0 ? (
                <p className="text-sm text-muted">No files.</p>
              ) : (
                <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                  {d.recentFiles.map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="truncate">{f.name}{f.deleted_at && <span className="ml-2 text-xs text-muted">(trash)</span>}</span>
                      <span className="shrink-0 text-xs text-muted">{formatBytes(f.size_bytes)} &middot; {timeAgo(f.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wide text-muted">Saved texts</h3>
              {d.recentTexts.length === 0 ? (
                <p className="text-sm text-muted">No texts.</p>
              ) : (
                <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                  {d.recentTexts.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="truncate">{t.title}</span>
                      <Button size="sm" variant="ghost" onClick={() => setTextId(t.id)}>View</Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {!protectedAcct && (
              <section className="rounded-xl border border-danger/30 bg-danger/5 p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-danger">
                  <KeyRound className="h-4 w-4" /> Delete account
                </h3>
                <p className="mt-1.5 text-[13px] text-muted">
                  Permanently removes the account, all {d.fileCount} files from Supabase Storage, texts, folders and links. This cannot be undone.
                  Type <span className="font-mono font-semibold text-fg">{d.profile.email}</span> to confirm.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Input value={deleteEmail} onChange={(e) => setDeleteEmail(e.target.value)} placeholder={d.profile.email} aria-label="Type the email to confirm deletion" className="h-10 min-w-[220px] flex-1" autoComplete="off" />
                  <Button
                    variant="danger"
                    disabled={deleteEmail.trim().toLowerCase() !== d.profile.email.toLowerCase()}
                    loading={busy === "delete"}
                    onClick={async () => {
                      if (await confirm({ title: "Delete this account permanently?", description: `${d.profile.email} and all of their data will be erased.`, confirmLabel: "Delete forever", destructive: true }))
                        run("delete", () => act({ action: "delete", confirmEmail: deleteEmail }), "Account deleted", true);
                    }}
                  >
                    <Trash2 className="h-4 w-4" /> Delete account
                  </Button>
                </div>
              </section>
            )}
          </div>
        )}
      </Modal>
      <TextViewer id={textId} onClose={() => setTextId(null)} />
    </>
  );
}

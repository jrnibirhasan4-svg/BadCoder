"use client";
import * as React from "react";
import { Check, Copy, Globe, Link2Off, Lock } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label, PasswordInput, Select, Switch } from "@/components/ui/field";
import { Badge } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { api } from "@/lib/client";
import { cn, formatDate, siteUrl } from "@/lib/utils";

interface ShareRow {
  id: string;
  token: string;
  slug: string;
  resource_type: "file" | "text";
  file_id: string | null;
  text_id: string | null;
  mode: "public" | "private";
  allow_download: boolean;
  expires_at: string | null;
  revoked_at: string | null;
  download_count: number;
  view_count: number;
}

const EXPIRY: { label: string; ms: number | null }[] = [
  { label: "Never", ms: null },
  { label: "1 hour", ms: 3600e3 },
  { label: "24 hours", ms: 86400e3 },
  { label: "7 days", ms: 7 * 86400e3 },
  { label: "30 days", ms: 30 * 86400e3 },
];

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = React.useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        }
      }}
    >
      {done ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
      {done ? "Copied" : label}
    </Button>
  );
}

export function ShareDialog({
  open,
  onClose,
  resourceType,
  resourceId,
  name,
}: {
  open: boolean;
  onClose: () => void;
  resourceType: "file" | "text";
  resourceId: string;
  name: string;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [mode, setMode] = React.useState<"public" | "private">("public");
  const [password, setPassword] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [allowDownload, setAllowDownload] = React.useState(true);
  const [expiry, setExpiry] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [links, setLinks] = React.useState<ShareRow[]>([]);
  const [created, setCreated] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const r = await api<{ shares: ShareRow[] }>("/api/shares");
      const now = Date.now();
      setLinks(
        r.shares.filter(
          (s) =>
            !s.revoked_at &&
            (!s.expires_at || new Date(s.expires_at).getTime() > now) &&
            (resourceType === "file" ? s.file_id === resourceId : s.text_id === resourceId),
        ),
      );
    } catch {
      /* list is optional */
    }
  }, [resourceId, resourceType]);

  React.useEffect(() => {
    if (open) {
      setMode("public");
      setPassword("");
      setSlug("");
      setAllowDownload(true);
      setExpiry(0);
      setError("");
      setCreated(null);
      load();
    }
  }, [open, load]);

  const urlFor = (shortName: string) => `${siteUrl()}/s/${shortName}`;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const ms = EXPIRY[expiry].ms;
      const r = await api<{ share: { token: string; slug: string } }>("/api/shares", {
        method: "POST",
        body: {
          resourceType,
          resourceId,
          mode,
          slug: slug.trim().toLowerCase() || undefined,
          password: mode === "private" ? password : undefined,
          allowDownload,
          expiresAt: ms ? new Date(Date.now() + ms).toISOString() : null,
        },
      });
      setCreated(urlFor(r.share.slug));
      setPassword("");
      setSlug("");
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(s: ShareRow) {
    const ok = await confirm({
      title: "Revoke this link?",
      description: "Anyone using it will immediately lose access. This cannot be undone.",
      confirmLabel: "Revoke link",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/shares/${s.id}`, { method: "DELETE" });
      toast.success("Link revoked");
      if (created && created.endsWith(s.slug)) setCreated(null);
      load();
    } catch (err) {
      toast.error("Could not revoke link", (err as Error).message);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Share" description={name} size="md" locked={busy}>
      {created ? (
        <div className="mb-6 rounded-xl border border-success/30 bg-success/8 p-4">
          <p className="mb-2.5 text-sm font-semibold text-success">Link created</p>
          <div className="flex gap-2">
            <Input readOnly value={created} onFocus={(e) => e.target.select()} aria-label="Share link" className="h-10 font-mono text-xs" />
            <CopyButton text={created} />
          </div>
        </div>
      ) : (
        <form onSubmit={create} className="space-y-5">
          <div role="radiogroup" aria-label="Link type" className="grid grid-cols-2 gap-2.5">
            {(
              [
                { v: "public", icon: Globe, t: "Public", d: "Anyone with the link" },
                { v: "private", icon: Lock, t: "Private", d: "Password required" },
              ] as const
            ).map((o) => (
              <button
                type="button"
                key={o.v}
                role="radio"
                aria-checked={mode === o.v}
                onClick={() => setMode(o.v)}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition",
                  mode === o.v ? "border-brand bg-brand/8 ring-4 ring-brand/10" : "border-line hover:border-brand/40",
                )}
              >
                <o.icon className={cn("mb-2 h-5 w-5", mode === o.v ? "text-brand" : "text-muted")} />
                <span className="block text-sm font-semibold">{o.t}</span>
                <span className="block text-xs text-muted">{o.d}</span>
              </button>
            ))}
          </div>

          <div>
            <Label htmlFor="share-slug">Short link name</Label>
            <Input id="share-slug" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32))} placeholder="e.g. nibir1" maxLength={32} />
            <p className="mt-1 text-xs text-muted">Your link will look like /s/{slug || "your-name"}. Leave blank to generate one automatically.</p>
          </div>

          {mode === "private" && (
            <div>
              <Label htmlFor="share-pw">Password</Label>
              <PasswordInput id="share-pw" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={6} />
            </div>
          )}

          <div>
            <Label htmlFor="share-exp">Expires</Label>
            <Select id="share-exp" value={expiry} onChange={(e) => setExpiry(Number(e.target.value))}>
              {EXPIRY.map((x, i) => (
                <option key={x.label} value={i}>
                  {x.label}
                </option>
              ))}
            </Select>
          </div>

          {resourceType === "file" && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-line p-3.5">
              <div>
                <p className="text-sm font-semibold">Allow download</p>
                <p className="text-xs text-muted">When off, recipients can only view supported file types.</p>
              </div>
              <Switch checked={allowDownload} onChange={setAllowDownload} label="Allow download" />
            </div>
          )}

          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" loading={busy}>
            Create link
          </Button>
        </form>
      )}

      {links.length > 0 && (
        <div>
          <h3 className="mb-2.5 text-[13px] font-bold uppercase tracking-wide text-muted">Active links</h3>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {links.map((s) => (
              <li key={s.id} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={s.mode === "private" ? "warning" : "brand"}>{s.mode === "private" ? "Private" : "Public"}</Badge>
                    <span className="text-xs text-muted">{s.expires_at ? `Expires ${formatDate(s.expires_at, true)}` : "No expiry"}</span>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-muted">{urlFor(s.slug)}</p>
                </div>
                <CopyButton text={urlFor(s.slug)} />
                <button
                  onClick={() => revoke(s)}
                  aria-label="Revoke link"
                  className="rounded-lg p-2 text-muted transition hover:bg-danger/10 hover:text-danger"
                >
                  <Link2Off className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

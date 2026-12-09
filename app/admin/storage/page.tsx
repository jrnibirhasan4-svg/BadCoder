"use client";
import * as React from "react";
import Link from "next/link";
import { CloudCog, Database, HardDrive, RefreshCw, Trash2 } from "lucide-react";
import { Badge, ErrorNotice, PageHeader, ProgressBar, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { DataTable } from "@/components/admin/data-table";
import { emailOf, one } from "@/components/admin/helpers";
import { api } from "@/lib/client";
import { formatBytes, formatDate, timeAgo } from "@/lib/utils";

interface Storage {
  db: { usedBytes: number; reservedBytes: number; fileCount: number; trashBytes: number; trashCount: number };
  storage: { bytes: number; objects: number; truncated: boolean; scannedAt: string } | null;
  top: { user_id: string; used_bytes: number; reserved_bytes: number; file_count: number; profiles: unknown; storage_limits: unknown }[];
  uploadsEnabled: boolean;
}
interface TrashRow {
  id: string;
  name: string;
  size_bytes: number;
  deleted_at: string;
  profiles: unknown;
}
interface OpRow {
  id: number;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
  profiles: unknown;
}

export default function StoragePage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [s, setS] = React.useState<Storage | null>(null);
  const [error, setError] = React.useState("");
  const [scanning, setScanning] = React.useState(false);
  const [days, setDays] = React.useState("30");
  const [purging, setPurging] = React.useState(false);
  const [tick, setTick] = React.useState(0);

  const load = React.useCallback(async (scan = false) => {
    if (scan) setScanning(true);
    try {
      setS(await api<Storage>(`/api/admin/storage${scan ? "?scan=1" : ""}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setScanning(false);
    }
  }, []);
  React.useEffect(() => {
    load();
  }, [load]);

  const accounted = s ? s.db.usedBytes + s.db.reservedBytes : 0;
  const drift = s?.storage ? s.storage.bytes - accounted : 0;

  async function purge() {
    const n = Math.max(0, parseInt(days, 10) || 0);
    if (!(await confirm({ title: `Purge trash older than ${n} days?`, description: "Matching files from every user are deleted from Supabase Storage permanently (up to 200 per run).", confirmLabel: "Purge", destructive: true }))) return;
    setPurging(true);
    try {
      const r = await api<{ deleted: number; failed: number; more: boolean }>("/api/admin/storage", { method: "POST", body: { olderThanDays: n } });
      toast.success(`${r.deleted} files purged`, r.failed ? `${r.failed} failed` : r.more ? "More remain. Run again." : undefined);
      setTick((t) => t + 1);
      load();
    } catch (e) {
      toast.error("Purge failed", (e as Error).message);
    } finally {
      setPurging(false);
    }
  }

  async function removeFile(f: TrashRow) {
    if (!(await confirm({ title: `Delete "${f.name}" permanently?`, description: "Removed from Supabase Storage and the owner's quota.", confirmLabel: "Delete", destructive: true }))) return;
    try {
      await api(`/api/admin/files/${f.id}`, { method: "DELETE" });
      toast.success("File deleted");
      setTick((t) => t + 1);
      load();
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  }

  return (
    <div>
      <PageHeader
        title="Storage Management"
        description="The database ledger and the real Supabase Storage bucket are different numbers. Both are shown."
        actions={
          <Button onClick={() => load(true)} loading={scanning}>
            <RefreshCw className="h-4 w-4" /> Scan Storage now
          </Button>
        }
      />
      {error && <ErrorNotice message={error} onRetry={() => load()} />}

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card p-6">
          <h2 className="flex items-center gap-2 text-base font-bold"><Database className="h-4 w-4 text-brand" /> Database ledger</h2>
          <p className="mt-1 text-[13px] text-muted">What the quota system has recorded for all users.</p>
          {s ? (
            <dl className="mt-5 grid grid-cols-2 gap-y-4 text-sm">
              <div><dt className="text-muted">Used</dt><dd className="mt-0.5 font-display text-xl font-extrabold">{formatBytes(s.db.usedBytes)}</dd></div>
              <div><dt className="text-muted">Reserved by uploads in progress</dt><dd className="mt-0.5 font-display text-xl font-extrabold">{formatBytes(s.db.reservedBytes)}</dd></div>
              <div><dt className="text-muted">Files</dt><dd className="mt-0.5 font-semibold">{s.db.fileCount.toLocaleString()}</dd></div>
              <div><dt className="text-muted">In trash</dt><dd className="mt-0.5 font-semibold">{s.db.trashCount} files, {formatBytes(s.db.trashBytes)}</dd></div>
            </dl>
          ) : <Skeleton className="mt-5 h-24" />}
        </section>

        <section className="card p-6">
          <h2 className="flex items-center gap-2 text-base font-bold"><CloudCog className="h-4 w-4 text-violet" /> Supabase Storage (actual)</h2>
          <p className="mt-1 text-[13px] text-muted">Counted by listing the bucket, so it includes anything the database does not know about.</p>
          {!s ? <Skeleton className="mt-5 h-24" /> : !s.storage ? (
            <p className="mt-6 text-sm text-muted">Not scanned yet. Use “Scan Storage now”. Large buckets take longer.</p>
          ) : (
            <>
              <dl className="mt-5 grid grid-cols-2 gap-y-4 text-sm">
                <div><dt className="text-muted">Bucket size</dt><dd className="mt-0.5 font-display text-xl font-extrabold">{formatBytes(s.storage.bytes)}</dd></div>
                <div><dt className="text-muted">Objects</dt><dd className="mt-0.5 font-display text-xl font-extrabold">{s.storage.objects.toLocaleString()}</dd></div>
                <div className="col-span-2">
                  <dt className="text-muted">Difference from ledger</dt>
                  <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold">
                    {drift >= 0 ? "+" : "-"}{formatBytes(Math.abs(drift))}
                    <Badge tone={Math.abs(drift) < 1024 * 1024 ? "success" : "warning"}>{Math.abs(drift) < 1024 * 1024 ? "In sync" : "Check"}</Badge>
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-muted">
                Scanned {timeAgo(s.storage.scannedAt)}.{s.storage.truncated && " Stopped at 100,000 objects, so this is a lower bound."} A positive difference can mean orphaned objects or uploads in progress.
              </p>
            </>
          )}
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <h2 className="border-b border-line px-6 py-4 text-base font-bold">Per-user usage</h2>
        {!s ? <div className="p-6"><Skeleton className="h-32" /></div> : s.top.length === 0 ? (
          <p className="p-6 text-sm text-muted">No usage yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {s.top.map((t) => {
              const lim = Number(one(t.storage_limits as { limit_bytes: number } | { limit_bytes: number }[])?.limit_bytes ?? 0);
              const pct = lim ? (Number(t.used_bytes) / lim) * 100 : 0;
              return (
                <li key={t.user_id} className="grid items-center gap-3 px-6 py-3.5 sm:grid-cols-[1.4fr_2fr_auto]">
                  <span className="truncate text-sm font-semibold">{emailOf(t.profiles)}</span>
                  <div>
                    <ProgressBar value={pct} tone={pct >= 90 ? "danger" : "brand"} className="h-1.5" />
                    <p className="mt-1 text-xs text-muted">{formatBytes(Number(t.used_bytes))} of {formatBytes(lim, 1)} &middot; {t.file_count} files</p>
                  </div>
                  <Link href="/admin/users" className="text-[13px] font-semibold text-brand hover:underline">Change limit</Link>
                </li>
              );
            })}
          </ul>
        )}
        <p className="border-t border-line bg-surface-2/40 px-6 py-3 text-xs text-muted">Showing the 15 largest accounts. Set limits per user from Users. Uploads can be disabled globally in Upload Settings or per user.</p>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">Deleted files</h2>
            <p className="text-[13px] text-muted">Files users moved to trash. They still use Supabase Storage space and count toward quota until deleted for good.</p>
          </div>
          <div className="flex items-end gap-2">
            <div className="w-28">
              <Label htmlFor="days">Older than (days)</Label>
              <Input id="days" type="number" min={0} value={days} onChange={(e) => setDays(e.target.value)} className="h-10" />
            </div>
            <Button variant="danger" loading={purging} onClick={purge}><Trash2 className="h-4 w-4" /> Purge</Button>
          </div>
        </div>
        <DataTable<TrashRow>
          resource="trash"
          refreshKey={tick}
          searchPlaceholder="Search deleted files"
          empty={{ icon: Trash2, title: "Trash is empty across the platform" }}
          columns={[
            { key: "n", header: "File", render: (f) => <span className="font-semibold">{f.name}</span> },
            { key: "o", header: "Owner", hideOnMobile: true, render: (f) => <span className="text-muted">{emailOf(f.profiles)}</span> },
            { key: "s", header: "Size", render: (f) => <span className="text-muted">{formatBytes(f.size_bytes)}</span> },
            { key: "d", header: "Deleted", hideOnMobile: true, render: (f) => <span className="text-muted">{formatDate(f.deleted_at, true)}</span> },
            { key: "a", header: "", className: "text-right", render: (f) => <Button size="sm" variant="ghost" className="text-danger hover:bg-danger/10" onClick={() => removeFile(f)}>Delete</Button> },
          ]}
        />
      </section>

      <section className="mt-8">
        <h2 className="mb-1 flex items-center gap-2 text-base font-bold"><HardDrive className="h-4 w-4 text-muted" /> Storage operations</h2>
        <p className="mb-3 text-[13px] text-muted">Recent file uploads, rejections and deletions.</p>
        <DataTable<OpRow>
          resource="logs"
          query="action=file."
          refreshKey={tick}
          searchable={false}
          pageSize={10}
          empty={{ icon: HardDrive, title: "No storage operations yet" }}
          columns={[
            { key: "a", header: "Operation", render: (o) => <span className="font-mono text-[13px] font-medium">{o.action}</span> },
            { key: "u", header: "User", hideOnMobile: true, render: (o) => <span className="text-muted">{emailOf(o.profiles)}</span> },
            { key: "m", header: "Detail", hideOnMobile: true, render: (o) => <span className="block max-w-xs truncate text-muted">{String(o.metadata?.name ?? o.metadata?.code ?? "")}</span> },
            { key: "t", header: "When", render: (o) => <span className="text-muted">{timeAgo(o.created_at)}</span> },
          ]}
        />
      </section>
    </div>
  );
}

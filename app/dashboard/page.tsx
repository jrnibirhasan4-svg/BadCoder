"use client";
import * as React from "react";
import Link from "next/link";
import { Clock, Files, HardDrive, Share2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorNotice, PageHeader, ProgressBar, Skeleton } from "@/components/ui/feedback";
import { FileIcon } from "@/components/dashboard/file-icon";
import { useUpload } from "@/components/dashboard/upload-modal";
import { FILES_CHANGED } from "@/components/dashboard/folders";
import { api } from "@/lib/client";
import { FILE_TYPES } from "@/lib/file-types";
import { cn, formatBytes, timeAgo } from "@/lib/utils";

interface Stats {
  totalFiles: number;
  usedBytes: number;
  reservedBytes: number;
  limitBytes: number;
  availableBytes: number;
  trashedFiles: number;
  activeShares: number;
  texts: number;
  recent: { id: string; name: string; ext: string; size_bytes: number; created_at: string }[];
  byExt: { ext: string; size_bytes: number }[];
}

const KIND_COLORS: Record<string, { label: string; cls: string }> = {
  document: { label: "Documents", cls: "bg-brand" },
  image: { label: "Images", cls: "bg-violet" },
  audio: { label: "Audio", cls: "bg-cyan" },
  archive: { label: "Archives", cls: "bg-warning" },
};

export default function OverviewPage() {
  const upload = useUpload();
  const [s, setS] = React.useState<Stats | null>(null);
  const [error, setError] = React.useState("");

  const load = React.useCallback(() => {
    api<Stats>("/api/stats")
      .then((d) => {
        setS(d);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, []);
  React.useEffect(() => {
    load();
    window.addEventListener(FILES_CHANGED, load);
    return () => window.removeEventListener(FILES_CHANGED, load);
  }, [load]);

  const pct = s && s.limitBytes ? ((s.usedBytes + s.reservedBytes) / s.limitBytes) * 100 : 0;

  // storage by type, computed from the user's own file list returned by the API
  const byKind = React.useMemo(() => {
    const m: Record<string, number> = {};
    for (const f of s?.byExt ?? []) {
      const k = FILE_TYPES[f.ext]?.kind ?? "document";
      m[k] = (m[k] ?? 0) + Number(f.size_bytes);
    }
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [s]);
  const kindTotal = byKind.reduce((t, [, v]) => t + v, 0);

  const cards = [
    { label: "Total files", value: s ? String(s.totalFiles) : "", icon: Files, tone: "bg-brand/12 text-brand" },
    { label: "Storage used", value: s ? formatBytes(s.usedBytes) : "", icon: HardDrive, tone: "bg-violet/15 text-violet" },
    { label: "Available storage", value: s ? formatBytes(s.availableBytes) : "", icon: HardDrive, tone: "bg-cyan/15 text-cyan" },
    { label: "Active shared links", value: s ? String(s.activeShares) : "", icon: Share2, tone: "bg-success/12 text-success" },
  ];

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Live numbers from your account."
        actions={
          <Button onClick={() => upload.open()}>
            <Upload className="h-4 w-4" /> Upload
          </Button>
        }
      />
      {error && <ErrorNotice message={error} onRetry={load} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-5">
            <span className={cn("mb-4 grid h-10 w-10 place-items-center rounded-xl", c.tone)}>
              <c.icon className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <p className="text-[13px] font-medium text-muted">{c.label}</p>
            {s ? <p className="mt-1 font-display text-2xl font-extrabold">{c.value}</p> : <Skeleton className="mt-2 h-7 w-24" />}
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <section className="card p-6 lg:col-span-2" aria-labelledby="usage-h">
          <h2 id="usage-h" className="text-base font-bold">
            Storage usage
          </h2>
          {s ? (
            <>
              <div className="mt-5 flex items-end justify-between">
                <p className="font-display text-3xl font-extrabold">{Math.round(pct)}%</p>
                <p className="text-sm text-muted">
                  {formatBytes(s.usedBytes)} of {formatBytes(s.limitBytes, 0)}
                </p>
              </div>
              <ProgressBar value={pct} tone={pct >= 90 ? "danger" : "brand"} className="mt-3 h-3" />
              {pct >= 90 && <p className="mt-3 text-[13px] font-medium text-danger">You are almost out of space. Uploads stop when the limit is reached.</p>}

              <h3 className="mb-3 mt-8 text-[13px] font-bold uppercase tracking-wide text-muted">By file type</h3>
              {kindTotal === 0 ? (
                <p className="text-sm text-muted">Nothing stored yet.</p>
              ) : (
                <>
                  <div className="flex h-3 overflow-hidden rounded-full bg-surface-2" role="img" aria-label="Storage by file type">
                    {byKind.map(([k, v]) => (
                      <div key={k} className={KIND_COLORS[k]?.cls ?? "bg-muted"} style={{ width: `${(v / kindTotal) * 100}%` }} />
                    ))}
                  </div>
                  <ul className="mt-4 space-y-2">
                    {byKind.map(([k, v]) => (
                      <li key={k} className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <i className={cn("h-2.5 w-2.5 rounded-full", KIND_COLORS[k]?.cls ?? "bg-muted")} />
                          {KIND_COLORS[k]?.label ?? k}
                        </span>
                        <span className="text-muted">{formatBytes(v)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          ) : (
            <div className="mt-6 space-y-4">
              <Skeleton className="h-9 w-1/2" />
              <Skeleton className="h-3" />
              <Skeleton className="h-24" />
            </div>
          )}
        </section>

        <section className="card lg:col-span-3" aria-labelledby="recent-h">
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <h2 id="recent-h" className="text-base font-bold">
              Recent uploads
            </h2>
            <Link href="/dashboard/files" className="text-sm font-semibold text-brand hover:underline">
              View all
            </Link>
          </div>
          {!s ? (
            <div className="space-y-4 p-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : s.recent.length === 0 ? (
            <EmptyState
              icon={Upload}
              title="No uploads yet"
              description="Upload your first file and it will show up here."
              action={<Button onClick={() => upload.open()}>Upload files</Button>}
            />
          ) : (
            <ul className="divide-y divide-line">
              {s.recent.map((f) => (
                <li key={f.id} className="flex items-center gap-3.5 px-6 py-3">
                  <FileIcon ext={f.ext} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{f.name}</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted">
                      <Clock className="h-3 w-3" /> {timeAgo(f.created_at)}
                    </p>
                  </div>
                  <span className="text-sm text-muted">{formatBytes(f.size_bytes)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {s && s.trashedFiles > 0 && (
        <Link href="/dashboard/trash" className="card mt-6 flex items-center gap-3 p-4 text-sm transition hover:border-brand/40">
          <Trash2 className="h-4 w-4 text-muted" />
          <span>
            {s.trashedFiles} file{s.trashedFiles === 1 ? "" : "s"} in trash still count toward your storage.
          </span>
        </Link>
      )}
    </div>
  );
}

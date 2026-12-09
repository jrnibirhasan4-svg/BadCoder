"use client";
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Database, FileStack, Share2, TriangleAlert, Users, XCircle, Flag } from "lucide-react";
import { ErrorNotice, PageHeader, ProgressBar, Skeleton } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { emailOf, one } from "@/components/admin/helpers";
import { cn, formatBytes, formatDate, timeAgo } from "@/lib/utils";

interface Overview {
  totalUsers: number;
  totalFiles: number;
  storageUsedBytes: number;
  storageReservedBytes: number;
  activeShares: number;
  openReports: number;
  recentRegistrations: { id: string; email: string; created_at: string; status: string }[];
  recentActivity: { id: number; action: string; created_at: string; profiles: unknown }[];
  uploadStats: { day: string; uploads: number; bytes: number }[];
  topStorage: { used_bytes: number; profiles: unknown; storage_limits: unknown }[];
  integrations: Record<string, boolean>;
}

const INTEGRATION_LABELS: Record<string, string> = {
  supabase: "Supabase URL and anon key",
  serviceRole: "Supabase service role key",
  storage: "Supabase Storage",
  shareSecret: "Share cookie secret",
  cronSecret: "Cron secret",
  ownerEmail: "Owner email (OWNER_EMAIL)",
  siteUrl: "Public site URL",
};

export default function AdminOverview() {
  const [d, setD] = React.useState<Overview | null>(null);
  const [error, setError] = React.useState("");
  const load = React.useCallback(() => {
    api<Overview>("/api/admin/overview")
      .then((r) => {
        setD(r);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, []);
  React.useEffect(load, [load]);

  const cards = [
    { label: "Total users", value: d?.totalUsers, icon: Users, tone: "bg-brand/12 text-brand", href: "/admin/users" },
    { label: "Total files", value: d?.totalFiles, icon: FileStack, tone: "bg-violet/15 text-violet", href: "/admin/files" },
    { label: "Storage used (database)", value: d ? formatBytes(d.storageUsedBytes) : undefined, icon: Database, tone: "bg-cyan/15 text-cyan", href: "/admin/storage" },
    { label: "Active share links", value: d?.activeShares, icon: Share2, tone: "bg-success/12 text-success", href: "/admin/shares" },
    { label: "Open reports", value: d?.openReports, icon: Flag, tone: "bg-warning/15 text-warning", href: "/admin/shares" },
  ];
  const maxUploads = Math.max(1, ...(d?.uploadStats ?? []).map((s) => Number(s.uploads)));

  return (
    <div>
      <PageHeader title="Overview" description="Platform-wide numbers, straight from the database." />
      {error && <ErrorNotice message={error} onRetry={load} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="card p-5 transition hover:border-brand/40 hover:shadow-pop">
            <span className={cn("mb-4 grid h-10 w-10 place-items-center rounded-xl", c.tone)}>
              <c.icon className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <p className="text-[13px] font-medium text-muted">{c.label}</p>
            {c.value === undefined ? <Skeleton className="mt-2 h-7 w-20" /> : <p className="mt-1 font-display text-2xl font-extrabold">{typeof c.value === "number" ? c.value.toLocaleString() : c.value}</p>}
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-2" aria-labelledby="up-h">
          <h2 id="up-h" className="text-base font-bold">Uploads, last 14 days</h2>
          {!d ? (
            <Skeleton className="mt-5 h-40" />
          ) : (
            <div className="mt-6 flex h-40 items-end gap-1.5" role="img" aria-label="Uploads per day for the last 14 days">
              {d.uploadStats.map((s) => (
                <div key={s.day} className="group relative flex h-full flex-1 flex-col justify-end">
                  <div className="brand-gradient min-h-[3px] rounded-t-md opacity-90 transition group-hover:opacity-100" style={{ height: `${(Number(s.uploads) / maxUploads) * 100}%` }} />
                  <span className="pointer-events-none absolute -top-9 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-navy px-2 py-1 text-[11px] text-white group-hover:block">
                    {formatDate(s.day)}: {s.uploads} / {formatBytes(Number(s.bytes))}
                  </span>
                </div>
              ))}
            </div>
          )}
          {d && <p className="mt-3 text-xs text-muted">{d.uploadStats.reduce((t, s) => t + Number(s.uploads), 0)} uploads in this period.</p>}
        </section>

        <section className="card p-6" aria-labelledby="top-h">
          <h2 id="top-h" className="text-base font-bold">Largest accounts</h2>
          {!d ? (
            <Skeleton className="mt-5 h-40" />
          ) : d.topStorage.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No data yet.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {d.topStorage.map((t, i) => {
                const lim = Number(one(t.storage_limits as { limit_bytes: number } | { limit_bytes: number }[])?.limit_bytes ?? 0);
                return (
                  <li key={i}>
                    <div className="flex justify-between gap-3 text-[13px]">
                      <span className="truncate font-medium">{emailOf(t.profiles)}</span>
                      <span className="shrink-0 text-muted">{formatBytes(Number(t.used_bytes))}</span>
                    </div>
                    <ProgressBar value={lim ? (Number(t.used_bytes) / lim) * 100 : 0} className="mt-1.5 h-1.5" />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card lg:col-span-1" aria-labelledby="reg-h">
          <h2 id="reg-h" className="border-b border-line px-6 py-4 text-base font-bold">Recent registrations</h2>
          {!d ? (
            <div className="p-6"><Skeleton className="h-32" /></div>
          ) : (
            <ul className="divide-y divide-line">
              {d.recentRegistrations.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 px-6 py-3 text-sm">
                  <span className="truncate font-medium">{u.email}</span>
                  <span className="shrink-0 text-xs text-muted">{timeAgo(u.created_at)}</span>
                </li>
              ))}
              {d.recentRegistrations.length === 0 && <li className="px-6 py-6 text-sm text-muted">No registrations yet.</li>}
            </ul>
          )}
        </section>

        <section className="card lg:col-span-1" aria-labelledby="act-h">
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <h2 id="act-h" className="text-base font-bold">Recent activity</h2>
            <Link href="/admin/logs" className="text-[13px] font-semibold text-brand hover:underline">All logs</Link>
          </div>
          {!d ? (
            <div className="p-6"><Skeleton className="h-32" /></div>
          ) : (
            <ul className="divide-y divide-line">
              {d.recentActivity.map((a) => (
                <li key={a.id} className="px-6 py-3 text-sm">
                  <p className="font-mono text-[13px] font-medium">{a.action}</p>
                  <p className="text-xs text-muted">{emailOf(a.profiles)} &middot; {timeAgo(a.created_at)}</p>
                </li>
              ))}
              {d.recentActivity.length === 0 && <li className="px-6 py-6 text-sm text-muted">No activity yet.</li>}
            </ul>
          )}
        </section>

        <section className="card p-6" aria-labelledby="int-h">
          <h2 id="int-h" className="text-base font-bold">Integrations</h2>
          <p className="mt-1 text-[13px] text-muted">Whether each required secret is set on the server. Values are never shown.</p>
          {!d ? (
            <Skeleton className="mt-4 h-32" />
          ) : (
            <ul className="mt-4 space-y-2.5">
              {Object.entries(d.integrations).map(([k, v]) => (
                <li key={k} className="flex items-center justify-between gap-3 text-sm">
                  <span>{INTEGRATION_LABELS[k] ?? k}</span>
                  {v ? <CheckCircle2 className="h-4 w-4 text-success" aria-label="Configured" /> : <span className="flex items-center gap-1 text-danger"><XCircle className="h-4 w-4" aria-hidden /> Missing</span>}
                </li>
              ))}
            </ul>
          )}
          {d && Object.values(d.integrations).some((v) => !v) && (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-warning/12 p-3 text-xs text-warning">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> Some features will not work until the missing variables are set.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

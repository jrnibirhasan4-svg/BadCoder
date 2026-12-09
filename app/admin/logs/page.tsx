"use client";
import * as React from "react";
import { ScrollText, ShieldCheck, Users } from "lucide-react";
import { DataTable } from "@/components/admin/data-table";
import { PageHeader } from "@/components/ui/feedback";
import { emailOf } from "@/components/admin/helpers";
import { cn, formatDate } from "@/lib/utils";

interface AdminLog {
  id: number;
  action: string;
  target_user_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
  profiles: unknown;
}
interface UserLog {
  id: number;
  action: string;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  created_at: string;
  profiles: unknown;
}

const short = (o: Record<string, unknown> | null) => {
  if (!o) return "";
  const s = JSON.stringify(o);
  return s === "{}" ? "" : s;
};

export default function LogsPage() {
  const [tab, setTab] = React.useState<"admin" | "user">("admin");
  return (
    <div>
      <PageHeader title="Activity Logs" description="Admin actions are recorded permanently. User events cover sign-ins, uploads, shares and security rejections." />
      <div className="mb-4 inline-flex rounded-xl border border-line bg-surface p-1" role="tablist">
        {([["admin", "Admin actions", ShieldCheck], ["user", "User activity", Users]] as const).map(([v, l, I]) => (
          <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={cn("inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition", tab === v ? "bg-brand/12 text-brand" : "text-muted hover:text-fg")}>
            <I className="h-4 w-4" /> {l}
          </button>
        ))}
      </div>
      {tab === "admin" ? (
        <DataTable<AdminLog>
          resource="admin_logs"
          searchPlaceholder="Filter by action, e.g. user."
          empty={{ icon: ScrollText, title: "No admin actions recorded yet" }}
          columns={[
            { key: "a", header: "Action", render: (l) => <span className="font-mono text-[13px] font-semibold">{l.action}</span> },
            { key: "u", header: "Admin", hideOnMobile: true, render: (l) => <span className="text-muted">{emailOf(l.profiles)}</span> },
            { key: "d", header: "Details", hideOnMobile: true, render: (l) => <span className="block max-w-sm truncate font-mono text-xs text-muted" title={short(l.details)}>{short(l.details)}</span> },
            { key: "t", header: "When", render: (l) => <span className="whitespace-nowrap text-muted">{formatDate(l.created_at, true)}</span> },
          ]}
        />
      ) : (
        <DataTable<UserLog>
          resource="logs"
          searchPlaceholder="Filter by action, e.g. login"
          empty={{ icon: ScrollText, title: "No activity yet" }}
          columns={[
            { key: "a", header: "Event", render: (l) => <span className="font-mono text-[13px] font-semibold">{l.action}</span> },
            { key: "u", header: "User", hideOnMobile: true, render: (l) => <span className="text-muted">{emailOf(l.profiles)}</span> },
            { key: "m", header: "Details", hideOnMobile: true, render: (l) => <span className="block max-w-xs truncate font-mono text-xs text-muted" title={short(l.metadata)}>{short(l.metadata)}</span> },
            { key: "ip", header: "IP", hideOnMobile: true, render: (l) => <span className="font-mono text-xs text-muted">{l.ip ?? ""}</span> },
            { key: "t", header: "When", render: (l) => <span className="whitespace-nowrap text-muted">{formatDate(l.created_at, true)}</span> },
          ]}
        />
      )}
    </div>
  );
}

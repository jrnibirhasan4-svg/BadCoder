"use client";
import { Badge } from "@/components/ui/feedback";
import type { Column } from "@/components/admin/data-table";
import { one } from "@/components/admin/helpers";
import { formatBytes, formatDate, timeAgo } from "@/lib/utils";

export interface UserRow {
  id: string;
  email: string;
  role: string;
  status: "active" | "suspended";
  can_upload: boolean;
  blocked?: boolean;
  created_at: string;
  last_seen_at: string | null;
  storage_usage: { used_bytes: number } | { used_bytes: number }[] | null;
  storage_limits: { limit_bytes: number } | { limit_bytes: number }[] | null;
}

export const userColumns: Column<UserRow>[] = [
  {
    key: "email",
    header: "Email",
    render: (u) => (
      <div className="min-w-0">
        <p className="truncate font-semibold">{u.email}</p>
        {u.role === "super_admin" && <p className="text-xs text-brand">Super admin</p>}
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (u) => (
      <div className="flex flex-wrap gap-1.5">
        <Badge tone={u.status === "active" ? "success" : "danger"}>{u.status === "active" ? "Active" : "Suspended"}</Badge>
        {u.blocked && <Badge tone="danger">Blocked</Badge>}
        {!u.can_upload && <Badge tone="warning">Uploads off</Badge>}
      </div>
    ),
  },
  {
    key: "storage",
    header: "Storage",
    hideOnMobile: true,
    render: (u) => {
      const used = Number(one(u.storage_usage)?.used_bytes ?? 0);
      const lim = Number(one(u.storage_limits)?.limit_bytes ?? 0);
      return (
        <span className="text-muted">
          {formatBytes(used)} / {formatBytes(lim, 1)}
        </span>
      );
    },
  },
  { key: "created", header: "Registered", hideOnMobile: true, render: (u) => <span className="text-muted">{formatDate(u.created_at)}</span> },
  { key: "seen", header: "Last login", hideOnMobile: true, render: (u) => <span className="text-muted">{u.last_seen_at ? timeAgo(u.last_seen_at) : "Never"}</span> },
];


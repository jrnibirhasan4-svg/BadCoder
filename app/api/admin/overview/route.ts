import { route, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { configStatus } from "@/lib/env";

export const GET = route(async () => {
  const { svc } = await requireUser({ admin: true });
  const now = new Date().toISOString();

  const [users, files, shares, usage, regs, activity, stats, top, openReports] = await Promise.all([
    svc.from("profiles").select("id", { count: "exact", head: true }),
    svc.from("files").select("id", { count: "exact", head: true }).eq("status", "ready"),
    svc
      .from("shares")
      .select("id", { count: "exact", head: true })
      .is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${now}`),
    svc.from("storage_usage").select("used_bytes,reserved_bytes").limit(100000),
    svc.from("profiles").select("id,email,full_name,created_at,status").order("created_at", { ascending: false }).limit(6),
    svc
      .from("activity_logs")
      .select("id,action,target_type,created_at,profiles(email)")
      .order("created_at", { ascending: false })
      .limit(10),
    svc.rpc("admin_upload_stats", { p_days: 14 }),
    svc
      .from("storage_usage")
      .select("used_bytes,profiles(email,full_name),storage_limits(limit_bytes)")
      .order("used_bytes", { ascending: false })
      .limit(5),
    svc.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);

  const rows = usage.data ?? [];
  return ok({
    totalUsers: users.count ?? 0,
    totalFiles: files.count ?? 0,
    storageUsedBytes: rows.reduce((s, r) => s + Number(r.used_bytes), 0),
    storageReservedBytes: rows.reduce((s, r) => s + Number(r.reserved_bytes), 0),
    activeShares: shares.count ?? 0,
    openReports: openReports.count ?? 0,
    recentRegistrations: regs.data ?? [],
    recentActivity: activity.data ?? [],
    uploadStats: stats.data ?? [],
    topStorage: top.data ?? [],
    integrations: configStatus(),
  });
});

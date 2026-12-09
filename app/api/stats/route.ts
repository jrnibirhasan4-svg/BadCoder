import { route, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth";

/** Dashboard overview numbers. All values come from the database; quota math is server-side only. */
export const GET = route(async () => {
  const { user, db, svc } = await requireUser();

  const [usage, limit, trashed, recent, shares, texts, byKind] = await Promise.all([
    db.from("storage_usage").select("used_bytes,reserved_bytes,file_count").eq("user_id", user.id).maybeSingle(),
    db.from("storage_limits").select("limit_bytes").eq("user_id", user.id).maybeSingle(),
    db.from("files").select("id", { count: "exact", head: true }).eq("owner_id", user.id).not("deleted_at", "is", null),
    db
      .from("files")
      .select("id,name,ext,size_bytes,created_at")
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(6),
    svc
      .from("shares")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`),
    db.from("texts").select("id", { count: "exact", head: true }).eq("owner_id", user.id),
    db.from("files").select("ext,size_bytes").eq("owner_id", user.id).is("deleted_at", null).limit(5000),
  ]);

  const used = Number(usage.data?.used_bytes ?? 0);
  const reserved = Number(usage.data?.reserved_bytes ?? 0);
  const limitBytes = Number(limit.data?.limit_bytes ?? 0);

  return ok({
    totalFiles: usage.data?.file_count ?? 0,
    usedBytes: used,
    reservedBytes: reserved,
    limitBytes,
    availableBytes: Math.max(limitBytes - used - reserved, 0),
    trashedFiles: trashed.count ?? 0,
    activeShares: shares.count ?? 0,
    texts: texts.count ?? 0,
    recent: recent.data ?? [],
    byExt: byKind.data ?? [],
  });
});

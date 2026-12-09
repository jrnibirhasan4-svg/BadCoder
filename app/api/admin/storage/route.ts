import { z } from "zod";
import { route, readJson, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";
import { deleteObject, scanBucket } from "@/lib/storage";
import { getSettings } from "@/lib/settings";

/**
 * Storage overview. Two clearly separate sources of truth:
 *  - "database": what the quota system has accounted for (storage_usage, files)
 *  - "storage": what Supabase Storage actually holds (only when ?scan=1, because it lists the bucket)
 */
export const GET = route(async (req) => {
  const { user, svc } = await requireUser({ admin: true });
  const scan = req.nextUrl.searchParams.get("scan") === "1";

  const [usage, trashed, top, settings] = await Promise.all([
    svc.from("storage_usage").select("used_bytes,reserved_bytes,file_count").limit(100000),
    svc.from("files").select("size_bytes").not("deleted_at", "is", null).limit(100000),
    svc
      .from("storage_usage")
      .select("user_id,used_bytes,reserved_bytes,file_count,profiles(email,status),storage_limits(limit_bytes)")
      .order("used_bytes", { ascending: false })
      .limit(15),
    getSettings(),
  ]);
  const rows = usage.data ?? [];
  const db = {
    usedBytes: rows.reduce((s, r) => s + Number(r.used_bytes), 0),
    reservedBytes: rows.reduce((s, r) => s + Number(r.reserved_bytes), 0),
    fileCount: rows.reduce((s, r) => s + Number(r.file_count), 0),
    trashBytes: (trashed.data ?? []).reduce((s, r) => s + Number(r.size_bytes), 0),
    trashCount: trashed.data?.length ?? 0,
  };

  let storage: { bytes: number; objects: number; truncated: boolean; scannedAt: string } | null = null;
  if (scan) {
    const res = await scanBucket("", 100_000);
    storage = { ...res, scannedAt: new Date().toISOString() };
    await logAdmin(user.id, "storage.scan", { details: { objects: res.objects, bytes: res.bytes }, req });
  }
  return ok({ db, storage, top: top.data ?? [], uploadsEnabled: settings.uploads_enabled });
});

const purgeSchema = z.object({ olderThanDays: z.number().int().min(0).max(3650) });

/** Permanently delete trashed files older than N days (all users). Max 200 per call. */
export const POST = route(async (req) => {
  const { user, svc } = await requireUser({ admin: true });
  const { olderThanDays } = purgeSchema.parse(await readJson(req));
  const cutoff = new Date(Date.now() - olderThanDays * 864e5).toISOString();
  const { data: rows, error } = await svc
    .from("files")
    .select("id,owner_id,storage_key")
    .eq("status", "ready")
    .not("deleted_at", "is", null)
    .lt("deleted_at", cutoff)
    .limit(200);
  if (error) throw error;
  let deleted = 0;
  let failed = 0;
  for (const f of rows ?? []) {
    try {
      await deleteObject(f.storage_key);
      await svc.rpc("delete_file_row", { p_user: f.owner_id, p_file: f.id });
      deleted++;
    } catch (e) {
      failed++;
      console.error("[admin purge]", e);
    }
  }
  await logAdmin(user.id, "storage.purge_trash", { details: { olderThanDays, deleted, failed }, req });
  return ok({ deleted, failed, more: (rows?.length ?? 0) === 200 });
});

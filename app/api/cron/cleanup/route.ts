import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { serviceClient } from "@/lib/supabase/admin";
import { deleteObject } from "@/lib/storage";

/**
 * Daily housekeeping (see vercel.json):
 *  - abandoned uploads (pending > 24 h): free reserved quota and remove partial objects
 *  - purge trash older than 30 days
 *  - drop old rate-limit rows
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const a = Buffer.from(auth);
  const b = Buffer.from(expected);
  if (!secret || a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const svc = serviceClient();
  const result = { reapedUploads: 0, purgedTrash: 0 };

  const { data: stale } = await svc.rpc("reap_stale_uploads", { p_hours: 24 });
  for (const row of (stale ?? []) as { storage_key: string; upload_id: string | null }[]) {
    try {
      await deleteObject(row.storage_key);
    } catch {
      /* ignore */
    }
    result.reapedUploads++;
  }

  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: old } = await svc
    .from("files")
    .select("id,owner_id,storage_key")
    .lt("deleted_at", cutoff)
    .eq("status", "ready")
    .limit(500);
  for (const f of old ?? []) {
    try {
      await deleteObject(f.storage_key);
      await svc.rpc("delete_file_row", { p_user: f.owner_id, p_file: f.id });
      result.purgedTrash++;
    } catch (e) {
      console.error("[cron purge]", e);
    }
  }

  await svc.from("rate_limits").delete().lt("window_start", new Date(Date.now() - 864e5).toISOString());
  return NextResponse.json({ ok: true, ...result });
}

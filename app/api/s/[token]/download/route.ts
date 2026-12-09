import { NextResponse } from "next/server";
import { route, HttpError } from "@/lib/http";
import { serviceClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { hasAccess, loadShare } from "@/lib/share-access";
import { previewKind } from "@/lib/file-types";
import { presignGet } from "@/lib/storage";
import { getSettings } from "@/lib/settings";

/**
 * GET            -> download (only if the owner allowed downloads)
 * GET ?inline=1  -> inline view for previewable types
 * Responds with a 302 to a 60-second signed URL. The permanent storage location is never exposed.
 */
export const GET = route(async (req, ctx) => {
  const { token } = await ctx.params;
  await rateLimit(req, "share-dl", 120, 600);
  const share = await loadShare(token);
  if (share.resource_type !== "file" || !share.file_id) throw new HttpError(400, "Nothing to download.");
  if (!hasAccess(req, share)) throw new HttpError(401, "Password required.", "password_required");

  const inline = req.nextUrl.searchParams.get("inline") === "1";
  if (!inline && !(await getSettings()).downloads_enabled) throw new HttpError(403, "Downloads are currently disabled.", "download_disabled");
  if (!inline && !share.allow_download) throw new HttpError(403, "Downloads are disabled for this link.", "download_disabled");

  const svc = serviceClient();
  const { data: f } = await svc.from("files").select("name,ext,mime_type,storage_key").eq("id", share.file_id).maybeSingle();
  if (!f) throw new HttpError(404, "This link is unavailable.", "unavailable");
  if (inline && !previewKind(f.ext)) throw new HttpError(415, "Preview is not available for this file type.");

  if (!inline) await svc.from("shares").update({ download_count: share.download_count + 1 }).eq("id", share.id);

  const url = await presignGet(f.storage_key, { filename: f.name, contentType: f.mime_type, inline, expiresIn: 60 });
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
});

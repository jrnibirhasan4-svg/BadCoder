import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { sanitizeFileName, validateFileMeta } from "@/lib/file-types";
import { newStorageKey, presignPut } from "@/lib/storage";
import { formatBytes } from "@/lib/utils";

const schema = z.object({
  name: z.string().min(1).max(400),
  size: z.number().int().positive(),
  mime: z.string().max(200).default(""),
  folderId: z.string().nullable().optional(),
});

/**
 * Step 1 of an upload. Validates the file, atomically reserves quota in Postgres
 * (row-locked, so parallel uploads cannot exceed the limit) and returns presigned
 * a signed URL so the browser uploads directly to private Supabase Storage.
 */
export const POST = route(async (req) => {
  const { user, profile, svc } = await requireUser();
  await rateLimit(req, "upload-init", 300, 3600, { extraKey: user.id });
  const body = schema.parse(await readJson(req));
  const folderId = body.folderId ? needUuid(body.folderId, "folder") : null;

  const settings = await getSettings();
  if (!settings.uploads_enabled) throw new HttpError(403, "Uploads are temporarily disabled by the administrator.", "uploads_disabled");
  if (!settings.multiple_upload_enabled) {
    // One upload at a time: refuse if another upload from this user is still in flight.
    const { count } = await svc
      .from("files")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("status", "pending")
      .gt("created_at", new Date(Date.now() - 2 * 3600e3).toISOString());
    if (count) throw new HttpError(409, "Please wait for your current upload to finish.", "single_upload_only");
  }
  const name = sanitizeFileName(body.name);
  const v = validateFileMeta(name, body.mime, body.size, {
    maxBytes: settings.max_upload_bytes,
    allowedExtensions: settings.allowed_extensions,
    blockedExtensions: settings.blocked_extensions,
  });
  if (!v.ok) throw new HttpError(400, v.error, "invalid_file");

  const key = newStorageKey(user.id, v.ext);
  const { data, error } = await svc.rpc("begin_upload", {
    p_user: user.id,
    p_folder: folderId,
    p_name: name,
    p_size: body.size,
    p_mime: v.mime,
    p_ext: v.ext,
    p_key: key,
  });
  if (error) throw error;

  switch (data.status) {
    case "ok":
      break;
    case "quota_exceeded":
      throw new HttpError(
        413,
        `Not enough storage. You have ${formatBytes(data.available)} available and this file is ${formatBytes(body.size)}.`,
        "quota_exceeded",
      );
    case "upload_disabled":
      throw new HttpError(403, "Uploads are disabled for your account.", "upload_disabled");
    case "invalid_folder":
      throw new HttpError(404, "Destination folder not found.", "invalid_folder");
    default:
      throw new HttpError(403, "Upload not permitted.", data.status);
  }

  const fileId: string = data.file_id;
  try {
    const url = await presignPut(key, v.mime, body.size);
    return ok({ fileId, name: data.name, mode: "single", url, contentType: v.mime });
  } catch (e) {
    await svc.rpc("abort_upload", { p_user: user.id, p_file: fileId }); // free the reservation
    throw e;
  }
});

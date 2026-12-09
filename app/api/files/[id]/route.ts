import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { extOf, sanitizeFileName } from "@/lib/file-types";
import { deleteObject } from "@/lib/storage";
import { logActivity } from "@/lib/activity";

const patchSchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    folderId: z.string().nullable().optional(),
    favorite: z.boolean().optional(),
    trashed: z.boolean().optional(),
  })
  .strict();

export const PATCH = route(async (req, ctx) => {
  const { user, db } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const body = patchSchema.parse(await readJson(req));

  const { data: file } = await db.from("files").select("id,name,ext").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!file) throw new HttpError(404, "File not found.", "not_found");

  const update: Record<string, unknown> = {};
  if (body.name !== undefined) {
    let name = sanitizeFileName(body.name);
    if (!name) throw new HttpError(400, "Enter a file name.");
    if (extOf(name) !== file.ext) name = `${name}.${file.ext}`; // extension is fixed after validation
    update.name = name;
  }
  if (body.folderId !== undefined) update.folder_id = body.folderId === null ? null : needUuid(body.folderId, "folder");
  if (body.favorite !== undefined) update.is_favorite = body.favorite;
  if (body.trashed !== undefined) update.deleted_at = body.trashed ? new Date().toISOString() : null;
  if (!Object.keys(update).length) return ok();

  let { error } = await db.from("files").update(update).eq("id", id).eq("owner_id", user.id);
  if (error?.code === "23505" && body.trashed === false) {
    // Restoring into a folder that now has a file with the same name: keep both.
    const dot = file.name.lastIndexOf(".");
    update.name = `${file.name.slice(0, dot)} (restored)${file.name.slice(dot)}`;
    ({ error } = await db.from("files").update(update).eq("id", id).eq("owner_id", user.id));
  }
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "A file with that name already exists in this folder.", "duplicate");
    if (error.message.includes("Invalid folder")) throw new HttpError(404, "Destination folder not found.");
    throw error;
  }
  return ok();
});

/** Permanent delete. Only files already in the trash can be deleted for good. */
export const DELETE = route(async (req, ctx) => {
  const { user, db, svc } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const { data: file } = await db
    .from("files")
    .select("id,name,storage_key,deleted_at")
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!file) throw new HttpError(404, "File not found.", "not_found");
  if (!file.deleted_at) throw new HttpError(409, "Move the file to the trash first.", "not_in_trash");

  // Storage first: if Supabase Storage fails we keep the row so nothing is orphaned or mis-accounted.
  try {
    await deleteObject(file.storage_key);
  } catch (e) {
    console.error("[delete object]", e);
    throw new HttpError(502, "Could not delete the file from storage. Please try again.");
  }
  const { error } = await svc.rpc("delete_file_row", { p_user: user.id, p_file: id });
  if (error) throw error;
  await logActivity(user.id, "file.delete", { targetType: "file", targetId: id, metadata: { name: file.name }, req });
  return ok();
});

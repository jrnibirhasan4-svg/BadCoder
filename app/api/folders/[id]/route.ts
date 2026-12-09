import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";

/** GET -> folder + breadcrumb path (root first). */
export const GET = route(async (_req, ctx) => {
  const { user, db } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const path: { id: string; name: string }[] = [];
  let cur: string | null = id;
  for (let i = 0; cur && i < 14; i++) {
    const { data }: { data: { id: string; name: string; parent_id: string | null } | null } = await db
      .from("folders")
      .select("id,name,parent_id")
      .eq("id", cur)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (!data) break;
    path.unshift({ id: data.id, name: data.name });
    cur = data.parent_id;
  }
  if (!path.length) throw new HttpError(404, "Folder not found.", "not_found");
  return ok({ folder: path[path.length - 1], path });
});

const patchSchema = z
  .object({ name: z.string().trim().min(1).max(120).optional(), parentId: z.string().nullable().optional() })
  .strict();

export const PATCH = route(async (req, ctx) => {
  const { user, db } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const body = patchSchema.parse(await readJson(req));
  const update: Record<string, unknown> = {};
  if (body.name !== undefined) {
    if (/[\\/]/.test(body.name)) throw new HttpError(400, "Folder names cannot contain slashes.");
    update.name = body.name;
  }
  if (body.parentId !== undefined) update.parent_id = body.parentId === null ? null : needUuid(body.parentId, "folder");
  if (!Object.keys(update).length) return ok();

  const { error } = await db.from("folders").update(update).eq("id", id).eq("owner_id", user.id);
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "A folder with that name already exists here.", "duplicate");
    if (/itself|subfolder|Invalid parent|nested/.test(error.message)) throw new HttpError(400, error.message);
    throw error;
  }
  return ok();
});

/**
 * Deleting a folder deletes its subfolders and sends every file inside to the trash
 * (nothing is silently destroyed, and storage accounting stays correct).
 */
export const DELETE = route(async (_req, ctx) => {
  const { user, db } = await requireUser();
  const id = needUuid((await ctx.params).id);

  const { data: root } = await db.from("folders").select("id").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!root) throw new HttpError(404, "Folder not found.", "not_found");

  const all = [id];
  let frontier = [id];
  for (let depth = 0; frontier.length && depth < 14; depth++) {
    const { data } = await db.from("folders").select("id").eq("owner_id", user.id).in("parent_id", frontier);
    frontier = (data ?? []).map((r) => r.id);
    all.push(...frontier);
  }

  const { error: e1 } = await db
    .from("files")
    .update({ deleted_at: new Date().toISOString() })
    .eq("owner_id", user.id)
    .in("folder_id", all)
    .is("deleted_at", null);
  if (e1) throw e1;
  const { error: e2 } = await db.from("folders").delete().eq("id", id).eq("owner_id", user.id);
  if (e2) throw e2;
  return ok();
});

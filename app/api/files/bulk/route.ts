import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { deleteObject } from "@/lib/storage";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  action: z.enum(["trash", "restore", "move", "favorite", "unfavorite", "delete", "empty_trash"]),
  ids: z.array(z.string()).max(200).default([]),
  folderId: z.string().nullable().optional(),
});

export const POST = route(async (req) => {
  const { user, db, svc } = await requireUser();
  const body = schema.parse(await readJson(req));
  const ids = body.ids.map((i) => needUuid(i));
  if (!ids.length && body.action !== "empty_trash") throw new HttpError(400, "Nothing selected.");

  const upd = async (patch: Record<string, unknown>) => {
    const { error } = await db.from("files").update(patch).eq("owner_id", user.id).in("id", ids);
    if (error) {
      if (error.code === "23505") throw new HttpError(409, "A file with the same name already exists in the destination.", "duplicate");
      if (error.message.includes("Invalid folder")) throw new HttpError(404, "Destination folder not found.");
      throw error;
    }
  };

  switch (body.action) {
    case "trash":
      await upd({ deleted_at: new Date().toISOString() });
      break;
    case "restore":
      await upd({ deleted_at: null });
      break;
    case "favorite":
      await upd({ is_favorite: true });
      break;
    case "unfavorite":
      await upd({ is_favorite: false });
      break;
    case "move":
      await upd({ folder_id: body.folderId ? needUuid(body.folderId, "folder") : null });
      break;
    case "delete":
    case "empty_trash": {
      let q = db.from("files").select("id,storage_key").eq("owner_id", user.id).not("deleted_at", "is", null);
      if (body.action === "delete") q = q.in("id", ids);
      const { data: rows, error } = await q.limit(500);
      if (error) throw error;
      let deleted = 0;
      for (const f of rows ?? []) {
        try {
          await deleteObject(f.storage_key);
          await svc.rpc("delete_file_row", { p_user: user.id, p_file: f.id });
          deleted++;
        } catch (e) {
          console.error("[bulk delete]", e);
        }
      }
      await logActivity(user.id, "file.delete_bulk", { metadata: { count: deleted }, req });
      return ok({ ok: true, deleted, failed: (rows?.length ?? 0) - deleted });
    }
  }
  return ok();
});

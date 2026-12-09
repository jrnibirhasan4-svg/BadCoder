import { route, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { deleteObject } from "@/lib/storage";
import { logAdmin } from "@/lib/activity";

/** Secure deletion: remove the object from Supabase Storage, then the row, and release the owner's quota. */
export const DELETE = route(async (req, ctx) => {
  const { user, svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const { data: file } = await svc
    .from("files")
    .select("id,owner_id,name,storage_key,status,upload_id")
    .eq("id", id)
    .maybeSingle();
  if (!file) throw new HttpError(404, "File not found.");

  try {
    await deleteObject(file.storage_key);
  } catch (e) {
    console.error("[admin delete object]", e);
    throw new HttpError(502, "Could not delete the file from storage. Nothing was changed.");
  }
  const { error } =
    file.status === "ready"
      ? await svc.rpc("delete_file_row", { p_user: file.owner_id, p_file: id })
      : await svc.rpc("abort_upload", { p_user: file.owner_id, p_file: id });
  if (error) throw error;

  await logAdmin(user.id, "file.delete", { targetUserId: file.owner_id, details: { fileId: id, name: file.name }, req });
  return ok();
});

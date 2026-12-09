import { z } from "zod";
import { route, readJson, ok, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { deleteObject } from "@/lib/storage";

const schema = z.object({ fileId: z.string() });

/** Called when the user cancels or an upload fails: frees the reserved quota. */
export const POST = route(async (req) => {
  const { user, svc } = await requireUser();
  const fileId = needUuid(schema.parse(await readJson(req)).fileId, "file");

  const { data: file } = await svc
    .from("files")
    .select("id,storage_key,upload_id")
    .eq("id", fileId)
    .eq("owner_id", user.id)
    .eq("status", "pending")
    .maybeSingle();
  if (!file) return ok();

  try {
    await deleteObject(file.storage_key);
  } catch {
    /* object may not exist yet */
  }
  await svc.rpc("abort_upload", { p_user: user.id, p_file: file.id });
  return ok();
});

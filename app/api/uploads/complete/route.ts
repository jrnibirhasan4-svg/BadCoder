import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { deleteObject, headObject, readHead } from "@/lib/storage";
import { verifySignature } from "@/lib/file-types";
import { logActivity } from "@/lib/activity";

const schema = z.object({ fileId: z.string() });

/**
 * Step 2. Never trusts the browser: after the upload we ask Supabase Storage for the real object size
 * and read its first bytes to verify the file signature BEFORE the file becomes visible
 * and before quota is converted from "reserved" to "used".
 */
export const POST = route(async (req) => {
  const { user, svc } = await requireUser();
  const fileId = needUuid(schema.parse(await readJson(req)).fileId, "file");

  const { data: file } = await svc
    .from("files")
    .select("*")
    .eq("id", fileId)
    .eq("owner_id", user.id)
    .eq("status", "pending")
    .maybeSingle();
  if (!file) throw new HttpError(404, "Upload not found or already completed.", "not_found");

  const reject = async (status: number, message: string, code: string) => {
    try {
      await deleteObject(file.storage_key);
    } catch {
      /* best effort */
    }
    await svc.rpc("abort_upload", { p_user: user.id, p_file: file.id });
    await logActivity(user.id, "file.upload_rejected", { targetType: "file", targetId: file.id, metadata: { code, name: file.name }, req });
    throw new HttpError(status, message, code);
  };

  const head = await headObject(file.storage_key);
  if (!head) {
    await svc.rpc("abort_upload", { p_user: user.id, p_file: file.id });
    throw new HttpError(400, "We could not find the uploaded file. Please try again.", "missing_object");
  }
  if (head.size !== Number(file.size_bytes)) {
    await reject(400, "Uploaded size did not match the declared size.", "size_mismatch");
  }

  const bytes = await readHead(file.storage_key, 4096);
  const sig = verifySignature(file.ext, bytes);
  if (!sig.ok) await reject(422, sig.reason ?? "File content is not valid.", "bad_signature");

  const { error } = await svc.rpc("finalize_upload", { p_user: user.id, p_file: file.id, p_size: Number(file.size_bytes) });
  if (error) throw error;

  await logActivity(user.id, "file.upload", {
    targetType: "file",
    targetId: file.id,
    metadata: { name: file.name, size: file.size_bytes },
    req,
  });
  return ok({ ok: true, file: { id: file.id, name: file.name, size_bytes: file.size_bytes } });
});

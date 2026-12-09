import { route, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { previewKind } from "@/lib/file-types";
import { presignGet, readHead } from "@/lib/storage";
import { rateLimit } from "@/lib/rate-limit";

/** GET ?mode=preview|download  ->  short-lived signed URL (2 min). Storage keys never leave the server. */
export const GET = route(async (req, ctx) => {
  const { user, db } = await requireUser();
  await rateLimit(req, "file-url", 600, 3600, { extraKey: user.id });
  const id = needUuid((await ctx.params).id);
  const mode = req.nextUrl.searchParams.get("mode") === "download" ? "download" : "preview";

  const { data: file } = await db
    .from("files")
    .select("id,name,ext,mime_type,size_bytes,storage_key")
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!file) throw new HttpError(404, "File not found.", "not_found");

  const pk = previewKind(file.ext);
  if (mode === "download") {
    const url = await presignGet(file.storage_key, { filename: file.name, contentType: file.mime_type, inline: false });
    return ok({ url, name: file.name });
  }
  if (!pk) throw new HttpError(415, "Preview is not available for this file type.", "no_preview");

  if (pk === "text") {
    const bytes = await readHead(file.storage_key, 256 * 1024);
    return ok({
      kind: "text",
      name: file.name,
      text: new TextDecoder("utf-8", { fatal: false }).decode(bytes),
      truncated: Number(file.size_bytes) > bytes.length,
    });
  }
  const url = await presignGet(file.storage_key, { filename: file.name, contentType: file.mime_type, inline: true });
  return ok({ kind: pk, name: file.name, url, size: file.size_bytes });
});

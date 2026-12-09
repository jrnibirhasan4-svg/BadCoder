import { NextResponse } from "next/server";
import { route, HttpError } from "@/lib/http";
import { serviceClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { hasAccess, loadShare } from "@/lib/share-access";
import { previewKind } from "@/lib/file-types";

const noStore = { headers: { "Cache-Control": "no-store" } };

/** Public share metadata. Private links reveal nothing until the password is verified. */
export const GET = route(async (req, ctx) => {
  const { token } = await ctx.params;
  await rateLimit(req, "share-view", 120, 600);
  const share = await loadShare(token);

  if (!hasAccess(req, share)) {
    return NextResponse.json({ requiresPassword: true, mode: share.mode }, noStore);
  }

  const svc = serviceClient();
  await svc.from("shares").update({ view_count: share.view_count + 1 }).eq("id", share.id);

  if (share.resource_type === "file") {
    const { data: f } = await svc.from("files").select("name,ext,size_bytes,created_at").eq("id", share.file_id).maybeSingle();
    if (!f) throw new HttpError(404, "This link is unavailable.", "unavailable");
    return NextResponse.json(
      {
        requiresPassword: false,
        mode: share.mode,
        type: "file",
        allowDownload: share.allow_download,
        expiresAt: share.expires_at,
        file: { name: f.name, ext: f.ext, size: f.size_bytes, createdAt: f.created_at, preview: previewKind(f.ext) },
      },
      noStore,
    );
  }

  const { data: t } = await svc.from("texts").select("title,content,updated_at").eq("id", share.text_id).maybeSingle();
  if (!t) throw new HttpError(404, "This link is unavailable.", "unavailable");
  return NextResponse.json(
    {
      requiresPassword: false,
      mode: share.mode,
      type: "text",
      allowDownload: share.allow_download,
      expiresAt: share.expires_at,
      text: { title: t.title, content: t.content, updatedAt: t.updated_at },
    },
    noStore,
  );
});

import { z } from "zod";
import bcrypt from "bcryptjs";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { newShareSlug, newShareToken } from "@/lib/share-access";
import { logActivity } from "@/lib/activity";

export const GET = route(async () => {
  const { user, svc } = await requireUser();
  const { data, error } = await svc
    .from("shares")
    .select(
      "id,token,slug,resource_type,file_id,text_id,mode,allow_download,expires_at,revoked_at,view_count,download_count,created_at,files(name,ext,size_bytes),texts(title)",
    )
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return ok({ shares: data });
});

const schema = z
  .object({
    resourceType: z.enum(["file", "text"]),
    resourceId: z.string(),
    mode: z.enum(["public", "private"]),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9_-]{2,31}$/, "Use 3–32 characters: lowercase letters, numbers, _ or -").optional(),
    password: z.string().max(128).optional(),
    allowDownload: z.boolean().default(true),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .strict();

export const POST = route(async (req) => {
  const { user, db, svc } = await requireUser();
  await rateLimit(req, "share-create", 120, 3600, { extraKey: user.id });
  const body = schema.parse(await readJson(req));
  const resourceId = needUuid(body.resourceId, "resource");
  const settings = await getSettings();

  // Ownership check through RLS-bound client.
  if (body.resourceType === "file") {
    const { data } = await db
      .from("files")
      .select("id")
      .eq("id", resourceId)
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!data) throw new HttpError(404, "File not found.", "not_found");
  } else {
    const { data } = await db.from("texts").select("id").eq("id", resourceId).eq("owner_id", user.id).maybeSingle();
    if (!data) throw new HttpError(404, "Text not found.", "not_found");
  }

  if (body.mode === "public" && !settings.public_sharing_enabled) {
    throw new HttpError(403, "Public sharing is disabled by the administrator.", "sharing_disabled");
  }
  if (body.mode === "private" && !settings.private_sharing_enabled) {
    throw new HttpError(403, "Private (password-protected) sharing is disabled by the administrator.", "sharing_disabled");
  }
  if (settings.share_require_expiry && !body.expiresAt) {
    throw new HttpError(400, "Links must have an expiration date.", "expiry_required");
  }
  if (body.expiresAt && settings.share_max_expiry_days > 0) {
    const maxMs = settings.share_max_expiry_days * 864e5;
    if (new Date(body.expiresAt).getTime() - Date.now() > maxMs + 60e3) {
      throw new HttpError(400, `Links can last at most ${settings.share_max_expiry_days} days.`, "expiry_too_long");
    }
  }
  if (!settings.downloads_enabled) body.allowDownload = false;

  let passwordHash: string | null = null;
  if (body.mode === "private") {
    const min = settings.security.share_password_min_length;
    if (!body.password || body.password.length < min) {
      throw new HttpError(400, `Private links need a password of at least ${min} characters.`, "weak_password");
    }
    passwordHash = await bcrypt.hash(body.password, 12);
  }
  if (body.expiresAt && new Date(body.expiresAt).getTime() <= Date.now()) {
    throw new HttpError(400, "Expiration must be in the future.");
  }

  const { data: share, error } = await svc
    .from("shares")
    .insert({
      token: newShareToken(),
      slug: body.slug || newShareSlug(),
      owner_id: user.id,
      resource_type: body.resourceType,
      file_id: body.resourceType === "file" ? resourceId : null,
      text_id: body.resourceType === "text" ? resourceId : null,
      mode: body.mode,
      password_hash: passwordHash,
      allow_download: body.allowDownload,
      expires_at: body.expiresAt ?? null,
    })
    .select("id,token,slug,mode,expires_at,allow_download")
    .single();
  if (error?.code === "23505") throw new HttpError(409, "That short link name is already in use. Choose another one.", "slug_taken");
  if (error) throw error;

  await logActivity(user.id, "share.create", {
    targetType: body.resourceType,
    targetId: resourceId,
    metadata: { mode: body.mode, shareId: share.id },
    req,
  });
  return ok({ share }, { status: 201 });
});

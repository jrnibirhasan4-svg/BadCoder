import { z } from "zod";
import bcrypt from "bcryptjs";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";

const patchSchema = z
  .object({
    allowDownload: z.boolean().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    password: z.string().max(128).optional(), // only valid for private links
  })
  .strict();

export const PATCH = route(async (req, ctx) => {
  const { user, svc } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const body = patchSchema.parse(await readJson(req));

  const { data: share } = await svc.from("shares").select("id,mode,revoked_at").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!share) throw new HttpError(404, "Link not found.", "not_found");
  if (share.revoked_at) throw new HttpError(409, "This link has been revoked.", "revoked");

  const update: Record<string, unknown> = {};
  if (body.allowDownload !== undefined) update.allow_download = body.allowDownload;
  if (body.expiresAt !== undefined) {
    if (body.expiresAt && new Date(body.expiresAt).getTime() <= Date.now()) throw new HttpError(400, "Expiration must be in the future.");
    update.expires_at = body.expiresAt;
  }
  if (body.password !== undefined) {
    if (share.mode !== "private") throw new HttpError(400, "Only private links have a password.");
    const min = (await getSettings()).security.share_password_min_length;
    if (body.password.length < min) throw new HttpError(400, `Password must be at least ${min} characters.`);
    update.password_hash = await bcrypt.hash(body.password, 12); // invalidates existing access cookies
  }
  if (!Object.keys(update).length) return ok();
  const { error } = await svc.from("shares").update(update).eq("id", id).eq("owner_id", user.id);
  if (error) throw error;
  return ok();
});

/** Revoke (the row is kept for audit; the token stops working immediately). */
export const DELETE = route(async (req, ctx) => {
  const { user, svc } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const { data, error } = await svc
    .from("shares")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .eq("owner_id", user.id)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Link not found.", "not_found");
  await logActivity(user.id, "share.revoke", { targetType: "share", targetId: id, req });
  return ok();
});

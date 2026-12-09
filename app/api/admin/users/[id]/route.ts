import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser, isSuperAdmin } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";
import { isEmailBlocked, revokeSessions } from "@/lib/blocklist";

const MAX_LIMIT = 10 * 1024 ** 4; // 10 TB sanity ceiling

export const GET = route(async (_req, ctx) => {
  const { svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const [profile, usage, limit, files, shares, texts, recent, recentTexts] = await Promise.all([
    svc.from("profiles").select("*").eq("id", id).maybeSingle(),
    svc.from("storage_usage").select("*").eq("user_id", id).maybeSingle(),
    svc.from("storage_limits").select("limit_bytes").eq("user_id", id).maybeSingle(),
    svc.from("files").select("id", { count: "exact", head: true }).eq("owner_id", id).is("deleted_at", null),
    svc.from("shares").select("id", { count: "exact", head: true }).eq("owner_id", id).is("revoked_at", null),
    svc.from("texts").select("id", { count: "exact", head: true }).eq("owner_id", id),
    svc.from("files").select("id,name,size_bytes,created_at,deleted_at").eq("owner_id", id).order("created_at", { ascending: false }).limit(10),
    svc.from("texts").select("id,title,updated_at").eq("owner_id", id).order("updated_at", { ascending: false }).limit(10),
  ]);
  if (!profile.data) throw new HttpError(404, "User not found.");
  return ok({
    profile: profile.data,
    blocked: await isEmailBlocked(profile.data.email),
    isOwner: isSuperAdmin(profile.data),
    usage: usage.data,
    limitBytes: Number(limit.data?.limit_bytes ?? 0),
    fileCount: files.count ?? 0,
    activeShares: shares.count ?? 0,
    texts: texts.count ?? 0,
    recentFiles: recent.data ?? [],
    recentTexts: recentTexts.data ?? [],
  });
});

// Note: there is intentionally NO "role" field. Roles cannot be changed through the app.
const patchSchema = z
  .object({
    status: z.enum(["active", "suspended"]).optional(),
    canUpload: z.boolean().optional(),
    limitBytes: z.number().int().min(0).max(MAX_LIMIT).optional(),
  })
  .strict();

export const PATCH = route(async (req, ctx) => {
  const { user, svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const body = patchSchema.parse(await readJson(req));

  const { data: target } = await svc.from("profiles").select("id,email,role,status").eq("id", id).maybeSingle();
  if (!target) throw new HttpError(404, "User not found.");
  if (body.status === "suspended" && (id === user.id || isSuperAdmin(target))) {
    throw new HttpError(400, "The owner account cannot be suspended.", "protected_account");
  }

  const profilePatch: Record<string, unknown> = {};
  if (body.status !== undefined) profilePatch.status = body.status;
  if (body.canUpload !== undefined) profilePatch.can_upload = body.canUpload;
  if (Object.keys(profilePatch).length) {
    const { error } = await svc.from("profiles").update(profilePatch).eq("id", id);
    if (error) throw error;
  }
  if (body.limitBytes !== undefined) {
    const { error } = await svc
      .from("storage_limits")
      .upsert({ user_id: id, limit_bytes: body.limitBytes, updated_by: user.id, updated_at: new Date().toISOString() });
    if (error) throw error;
  }
  if (body.status === "suspended") await revokeSessions(id); // takes effect immediately

  const action =
    body.status === "suspended" ? "user.suspend" : body.status === "active" ? "user.activate" : body.limitBytes !== undefined ? "user.storage_limit" : "user.update";
  await logAdmin(user.id, action, { targetUserId: id, details: { email: target.email, ...body }, req });
  return ok();
});

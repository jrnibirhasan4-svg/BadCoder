import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser, isSuperAdmin } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";
import { revokeSessions } from "@/lib/blocklist";
import { normalizeEmail } from "@/lib/email";
import { deleteObject } from "@/lib/storage";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("revoke_sessions") }),
  z.object({ action: z.literal("block_email"), reason: z.string().trim().max(500).optional() }),
  // Typing the account's email is the secure confirmation for the irreversible delete.
  z.object({ action: z.literal("delete"), confirmEmail: z.string().trim().max(254) }),
]);

export const POST = route(async (req, ctx) => {
  const { user, svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const body = schema.parse(await readJson(req));

  const { data: target } = await svc.from("profiles").select("id,email,role").eq("id", id).maybeSingle();
  if (!target) throw new HttpError(404, "User not found.");
  if (id === user.id || isSuperAdmin(target)) {
    throw new HttpError(400, "This action is not allowed on the owner account.", "protected_account");
  }

  if (body.action === "revoke_sessions") {
    await revokeSessions(id);
    await logAdmin(user.id, "user.revoke_sessions", { targetUserId: id, details: { email: target.email }, req });
    return ok();
  }

  if (body.action === "block_email") {
    const email = normalizeEmail(target.email);
    const { error } = await svc
      .from("email_blocklist")
      .upsert({ email, reason: body.reason || null, blocked_by: user.id }, { onConflict: "email", ignoreDuplicates: true });
    if (error) throw error;
    await svc.rpc("revoke_sessions_for_email", { p_email: email });
    await logAdmin(user.id, "blocklist.add", { targetUserId: id, details: { email, reason: body.reason ?? null }, req });
    return ok();
  }

  // delete account + all data
  if (body.confirmEmail.toLowerCase() !== target.email.toLowerCase()) {
    throw new HttpError(400, "The email you typed does not match this account.", "confirm_mismatch");
  }
  await revokeSessions(id);
  const { data: files, error } = await svc.from("files").select("id,storage_key,status,upload_id").eq("owner_id", id);
  if (error) throw error;

  // Storage first. If anything fails we stop BEFORE deleting the account so nothing is orphaned.
  let failed = 0;
  for (const f of files ?? []) {
    try {
      await deleteObject(f.storage_key);
    } catch (e) {
      failed++;
      console.error("[delete account object]", e);
    }
  }
  if (failed) {
    throw new HttpError(502, `${failed} file(s) could not be removed from storage. The account was not deleted. Try again.`, "storage_error");
  }
  const { error: delErr } = await svc.auth.admin.deleteUser(id); // cascades profile, files, texts, shares, folders, quota rows
  if (delErr) throw new HttpError(500, "Could not delete the account.");

  await logAdmin(user.id, "user.delete", { targetUserId: id, details: { email: target.email, files: files?.length ?? 0 }, req });
  return ok({ ok: true, deletedFiles: files?.length ?? 0 });
});

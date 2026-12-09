import { z } from "zod";
import { route, readJson, ok, HttpError } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";
import { EMAIL_RE, normalizeEmail } from "@/lib/email";
import { ownerEmail } from "@/lib/env";

const schema = z.object({
  email: z.string().trim().toLowerCase().max(254).regex(EMAIL_RE, "Enter a valid email address"),
  reason: z.string().trim().max(500).optional(),
});

/** Add an address to the blocklist. Existing sessions for that mailbox are revoked immediately. */
export const POST = route(async (req) => {
  const { user, svc } = await requireUser({ admin: true });
  const body = schema.parse(await readJson(req));
  const email = normalizeEmail(body.email);
  if (email === normalizeEmail(ownerEmail()) || email === normalizeEmail(user.email ?? "")) {
    throw new HttpError(400, "You cannot block the owner account.", "protected_account");
  }

  const { data: existing } = await svc.from("email_blocklist").select("id").eq("email", email).maybeSingle();
  if (existing) throw new HttpError(409, "That email is already blocked.", "duplicate");

  const { data, error } = await svc
    .from("email_blocklist")
    .insert({ email, reason: body.reason || null, blocked_by: user.id })
    .select("id,email,reason,created_at")
    .single();
  if (error) throw error;

  const { data: revoked } = await svc.rpc("revoke_sessions_for_email", { p_email: email });
  await logAdmin(user.id, "blocklist.add", { details: { email, reason: body.reason ?? null, sessionsRevokedFor: revoked ?? 0 }, req });
  return ok({ entry: data, accountsAffected: revoked ?? 0 }, { status: 201 });
});

import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { normalizeEmail } from "@/lib/email";

export const MSG_REGISTER_BLOCKED = "This email address is not allowed to register.";
export const MSG_ACCESS_RESTRICTED = "Your account access has been restricted.";

/** Server-side check. Case-insensitive and normalised (see lib/email.ts). */
export async function isEmailBlocked(email: string): Promise<boolean> {
  const { data, error } = await serviceClient()
    .from("email_blocklist")
    .select("id")
    .eq("email", normalizeEmail(email))
    .maybeSingle();
  if (error) {
    // Fail closed: if we cannot verify, do not grant access.
    console.error("[blocklist]", error.message);
    return true;
  }
  return !!data;
}

/** Kill every session of a user (Postgres function deletes auth.sessions + refresh tokens). */
export async function revokeSessions(userId: string) {
  const { error } = await serviceClient().rpc("revoke_user_sessions", { p_user: userId });
  if (error) console.error("[revoke sessions]", error.message);
  return !error;
}

import { z } from "zod";
import { route, readJson, ok, HttpError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { isEmailBlocked, MSG_REGISTER_BLOCKED } from "@/lib/blocklist";
import { EMAIL_RE } from "@/lib/email";

// There is deliberately no "role" field. The database trigger also forces role = 'user'.
const schema = z
  .object({
    email: z.string().trim().toLowerCase().max(254).regex(EMAIL_RE, "Enter a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters").max(128),
    confirmPassword: z.string(),
  })
  .strict();

/**
 * Instant registration: no verification email, no OTP. The account is created already
 * confirmed (service role, server-side only) and the user is signed in straight away.
 * Password hashing is done by Supabase Auth (bcrypt).
 */
export const POST = route(async (req) => {
  await rateLimit(req, "register", 10, 3600, { failClosed: true });
  const body = schema.parse(await readJson(req));
  if (body.password !== body.confirmPassword) throw new HttpError(400, "Passwords do not match.", "password_mismatch");

  if (await isEmailBlocked(body.email)) {
    await logActivity(null, "auth.register_blocked", { metadata: { email: body.email }, req });
    throw new HttpError(403, MSG_REGISTER_BLOCKED, "email_blocked");
  }

  const settings = await getSettings();
  if (!settings.registration_enabled) throw new HttpError(403, "Registration is currently closed.", "registration_closed");
  if (body.password.length < settings.security.min_password_length) {
    throw new HttpError(400, `Password must be at least ${settings.security.min_password_length} characters.`, "weak_password");
  }
  if (!/[A-Za-z]/.test(body.password) || !/[0-9]/.test(body.password)) {
    throw new HttpError(400, "Password must include at least one letter and one number.", "weak_password");
  }

  const svc = serviceClient();
  const { data, error } = await svc.auth.admin.createUser({
    email: body.email,
    password: body.password,
    email_confirm: true, // no verification step
  });
  if (error || !data.user) {
    const msg = error?.message ?? "";
    if (/already|registered|exists/i.test(msg)) throw new HttpError(409, "An account with this email already exists. Try signing in.", "email_taken");
    if (/not allowed to register/i.test(msg)) throw new HttpError(403, MSG_REGISTER_BLOCKED, "email_blocked");
    if (/disabled/i.test(msg)) throw new HttpError(403, "Registration is currently closed.", "registration_closed");
    console.error("[register]", msg);
    throw new HttpError(500, "We could not create your account. Please try again.");
  }

  // Sign in immediately so the session cookie is set.
  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: body.email, password: body.password });
  if (signInError) {
    console.error("[register signin]", signInError.message);
    return ok({ ok: true, signedIn: false });
  }
  await svc.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", data.user.id);
  await logActivity(data.user.id, "auth.register", { req });
  return ok({ ok: true, signedIn: true }, { status: 201 });
});

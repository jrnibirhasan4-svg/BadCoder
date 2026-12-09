import { z } from "zod";
import { route, readJson, ok, HttpError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { isEmailBlocked, revokeSessions, MSG_ACCESS_RESTRICTED } from "@/lib/blocklist";
import { isSuperAdmin } from "@/lib/auth";
import { normalizeEmail } from "@/lib/email";

const schema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254), password: z.string().min(1, "Enter your password").max(128) });

export const POST = route(async (req) => {
  const body = schema.parse(await readJson(req));
  const settings = await getSettings();
  await rateLimit(req, "login", settings.security.login_rate_limit_per_15m, 900, { failClosed: true });
  await rateLimit(req, "login-email", 10, 900, { extraKey: normalizeEmail(body.email), failClosed: true });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: body.email, password: body.password });
  if (error || !data.user) {
    await logActivity(null, "auth.login_failed", { metadata: { email: body.email }, req });
    throw new HttpError(401, "Incorrect email or password.", "invalid_credentials");
  }

  const svc = serviceClient();
  const { data: profile } = await svc.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  if (!profile || profile.status !== "active" || (await isEmailBlocked(profile.email))) {
    await revokeSessions(data.user.id);
    await supabase.auth.signOut();
    await logActivity(data.user.id, "auth.login_denied", { req });
    throw new HttpError(403, MSG_ACCESS_RESTRICTED, "restricted");
  }
  if (!isSuperAdmin(profile) && settings.maintenance_mode) {
    await supabase.auth.signOut();
    throw new HttpError(503, "BAD CODER is under maintenance. Please try again soon.", "maintenance");
  }
  await svc.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", data.user.id);
  await logActivity(data.user.id, "auth.login", { req });
  return ok({ ok: true, role: isSuperAdmin(profile) ? "super_admin" : "user" });
});

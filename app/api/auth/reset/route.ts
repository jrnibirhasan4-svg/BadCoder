import { z } from "zod";
import { route, readJson, ok, HttpError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";

const schema = z.object({ password: z.string().min(8).max(128), confirmPassword: z.string() });

/** Requires the recovery session established by /auth/callback. */
export const POST = route(async (req) => {
  await rateLimit(req, "reset", 10, 3600, { failClosed: true });
  const body = schema.parse(await readJson(req));
  if (body.password !== body.confirmPassword) throw new HttpError(400, "Passwords do not match");
  const settings = await getSettings();
  if (body.password.length < settings.security.min_password_length) {
    throw new HttpError(400, `Password must be at least ${settings.security.min_password_length} characters`);
  }
  if (!/[A-Za-z]/.test(body.password) || !/[0-9]/.test(body.password)) {
    throw new HttpError(400, "Password must include at least one letter and one number");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new HttpError(401, "This reset link has expired. Request a new one.", "link_expired");

  const { error } = await supabase.auth.updateUser({ password: body.password });
  if (error) throw new HttpError(400, error.message);
  await logActivity(user.id, "auth.password_reset", { req });
  await supabase.auth.signOut({ scope: "others" });
  return ok();
});

import { z } from "zod";
import { route, readJson, ok, HttpError } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";

const schema = z.object({ password: z.string().min(8).max(128), confirmPassword: z.string() });

/** Change password while signed in. Hashing is done by Supabase Auth. */
export const POST = route(async (req) => {
  const { user, svc } = await requireUser();
  await rateLimit(req, "pw-change", 10, 3600, { extraKey: user.id, failClosed: true });
  const body = schema.parse(await readJson(req));
  if (body.password !== body.confirmPassword) throw new HttpError(400, "Passwords do not match.");
  const min = (await getSettings()).security.min_password_length;
  if (body.password.length < min) throw new HttpError(400, `Password must be at least ${min} characters.`);
  if (!/[A-Za-z]/.test(body.password) || !/[0-9]/.test(body.password)) {
    throw new HttpError(400, "Password must include at least one letter and one number.");
  }
  const { error } = await svc.auth.admin.updateUserById(user.id, { password: body.password });
  if (error) throw new HttpError(400, error.message);
  await logActivity(user.id, "auth.password_change", { req });
  return ok();
});

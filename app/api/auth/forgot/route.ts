import { z } from "zod";
import { route, readJson, ok } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/env";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export const POST = route(async (req) => {
  await rateLimit(req, "forgot", 5, 3600, { failClosed: true });
  const { email } = schema.parse(await readJson(req));
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
  });
  if (error) console.error("[forgot]", error.message);
  // Always the same answer: never reveal whether the email is registered.
  return ok({ ok: true, message: "If an account exists for that email, a reset link is on its way." });
});

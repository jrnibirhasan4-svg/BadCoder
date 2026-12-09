import { z } from "zod";
import { route, readJson, ok, clientIp } from "@/lib/http";
import { serviceClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { loadShare } from "@/lib/share-access";

const schema = z.object({
  reason: z.enum(["Malware or harmful content", "Copyright infringement", "Illegal content", "Spam or abuse", "Other"]),
  details: z.string().trim().max(2000).optional(),
});

export const POST = route(async (req, ctx) => {
  const { token } = await ctx.params;
  await rateLimit(req, "share-report", 5, 3600, { failClosed: true });
  const body = schema.parse(await readJson(req));
  const share = await loadShare(token);
  const { error } = await serviceClient().from("reports").insert({
    share_id: share.id,
    reason: body.reason,
    details: body.details || null,
    reporter_ip: clientIp(req),
  });
  if (error) throw error;
  return ok({ ok: true, message: "Thanks. Our team will review this link." });
});

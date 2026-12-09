import { z } from "zod";
import { route, readJson, ok, clientIp } from "@/lib/http";
import { serviceClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(120),
  email: z.string().trim().email("Enter a valid email").max(254),
  message: z.string().trim().min(10, "Message is too short").max(4000),
});

export const POST = route(async (req) => {
  await rateLimit(req, "contact", 5, 3600, { failClosed: true });
  const body = schema.parse(await readJson(req));
  const { error } = await serviceClient().from("contact_messages").insert({ ...body, ip: clientIp(req) });
  if (error) throw error;
  return ok();
});

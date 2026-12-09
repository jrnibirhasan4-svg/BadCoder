import { z } from "zod";
import { route, readJson, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";

const schema = z.object({ confirm: z.literal("REVOKE ALL") });

/** Emergency switch: revoke every active share link on the platform. */
export const POST = route(async (req) => {
  const { user, svc } = await requireUser({ admin: true });
  schema.parse(await readJson(req));
  const { data, error } = await svc
    .from("shares")
    .update({ revoked_at: new Date().toISOString() })
    .is("revoked_at", null)
    .select("id");
  if (error) throw error;
  await logAdmin(user.id, "share.revoke_all", { details: { count: data?.length ?? 0 }, req });
  return ok({ revoked: data?.length ?? 0 });
});

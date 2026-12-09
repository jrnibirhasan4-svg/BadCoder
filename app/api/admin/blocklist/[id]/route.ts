import { route, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";

/** Unblock. The account (if any) can sign in again; revoked sessions are not restored. */
export const DELETE = route(async (req, ctx) => {
  const { user, svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const { data, error } = await svc.from("email_blocklist").delete().eq("id", id).select("email").maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Entry not found.");
  await logAdmin(user.id, "blocklist.remove", { details: { email: data.email }, req });
  return ok();
});

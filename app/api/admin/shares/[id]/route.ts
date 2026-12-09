import { route, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";

export const DELETE = route(async (req, ctx) => {
  const { user, svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const { data, error } = await svc
    .from("shares")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .is("revoked_at", null)
    .select("id,owner_id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Link not found or already revoked.");
  await logAdmin(user.id, "share.revoke", { targetUserId: data.owner_id, details: { shareId: id }, req });
  return ok();
});

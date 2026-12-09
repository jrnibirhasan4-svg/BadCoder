import { route, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";

/** Viewing a user's private text is an audited action. */
export const GET = route(async (req, ctx) => {
  const { user, svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const { data } = await svc
    .from("texts")
    .select("id,title,content,owner_id,created_at,updated_at,profiles(email)")
    .eq("id", id)
    .maybeSingle();
  if (!data) throw new HttpError(404, "Text not found.");
  await logAdmin(user.id, "text.view", { targetUserId: data.owner_id, details: { textId: id, title: data.title }, req });
  return ok({ text: data });
});

export const DELETE = route(async (req, ctx) => {
  const { user, svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const { data, error } = await svc.from("texts").delete().eq("id", id).select("owner_id,title").maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Text not found.");
  await logAdmin(user.id, "text.delete", { targetUserId: data.owner_id, details: { textId: id, title: data.title }, req });
  return ok();
});

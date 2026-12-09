import { z } from "zod";
import { route, readJson, ok, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { logAdmin } from "@/lib/activity";

const schema = z.object({ status: z.enum(["open", "reviewed", "dismissed"]) });

export const PATCH = route(async (req, ctx) => {
  const { user, svc } = await requireUser({ admin: true });
  const id = needUuid((await ctx.params).id);
  const { status } = schema.parse(await readJson(req));
  const { error } = await svc
    .from("reports")
    .update({ status, resolved_by: status === "open" ? null : user.id })
    .eq("id", id);
  if (error) throw error;
  await logAdmin(user.id, "report.update", { details: { reportId: id, status }, req });
  return ok();
});

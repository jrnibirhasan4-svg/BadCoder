import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";

export const GET = route(async (_req, ctx) => {
  const { user, db } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const { data } = await db
    .from("texts")
    .select("id,title,content,created_at,updated_at")
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!data) throw new HttpError(404, "Text not found.", "not_found");
  return ok({ text: data });
});

const patchSchema = z
  .object({ title: z.string().trim().min(1).max(200).optional(), content: z.string().max(1_000_000).optional() })
  .strict();

export const PATCH = route(async (req, ctx) => {
  const { user, db } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const body = patchSchema.parse(await readJson(req));
  if (body.title === undefined && body.content === undefined) return ok();
  const { data, error } = await db
    .from("texts")
    .update(body)
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("updated_at")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Text not found.", "not_found");
  return ok({ ok: true, updated_at: data.updated_at });
});

export const DELETE = route(async (_req, ctx) => {
  const { user, db } = await requireUser();
  const id = needUuid((await ctx.params).id);
  const { error } = await db.from("texts").delete().eq("id", id).eq("owner_id", user.id);
  if (error) throw error;
  return ok();
});

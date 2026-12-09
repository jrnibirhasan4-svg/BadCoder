import { z } from "zod";
import { route, readJson, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { likePattern } from "@/lib/query";

export const GET = route(async (req) => {
  const { user, db } = await requireUser();
  const search = (req.nextUrl.searchParams.get("q") ?? "").trim();
  let q = db.from("texts").select("id,title,content,created_at,updated_at").eq("owner_id", user.id);
  if (search) {
    const p = likePattern(search);
    q = q.or(`title.ilike.${p},content.ilike.${p}`);
  }
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(100);
  if (error) throw error;
  return ok({
    texts: (data ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      created_at: t.created_at,
      updated_at: t.updated_at,
      length: t.content.length,
      preview: t.content.slice(0, 180),
    })),
  });
});

const schema = z.object({
  title: z.string().trim().min(1).max(200).default("Untitled"),
  content: z.string().max(1_000_000).default(""),
});

export const POST = route(async (req) => {
  const { user, db } = await requireUser();
  const body = schema.parse(await readJson(req));
  const { data, error } = await db
    .from("texts")
    .insert({ owner_id: user.id, title: body.title, content: body.content })
    .select("id,title,content,created_at,updated_at")
    .single();
  if (error) throw error;
  return ok({ text: data }, { status: 201 });
});

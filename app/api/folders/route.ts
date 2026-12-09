import { z } from "zod";
import { route, readJson, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";

export const GET = route(async (req) => {
  const { user, db } = await requireUser();
  const parent = req.nextUrl.searchParams.get("parent") ?? "root";
  let q = db.from("folders").select("id,name,parent_id,created_at,updated_at").eq("owner_id", user.id);
  if (parent === "root") q = q.is("parent_id", null);
  else if (parent !== "all") q = q.eq("parent_id", needUuid(parent, "folder"));
  const { data, error } = await q.order("name").limit(1000);
  if (error) throw error;
  return ok({ folders: data });
});

const schema = z.object({
  name: z.string().trim().min(1, "Enter a folder name").max(120),
  parentId: z.string().nullable().optional(),
});

export const POST = route(async (req) => {
  const { user, db } = await requireUser();
  const body = schema.parse(await readJson(req));
  if (/[\\/]/.test(body.name)) throw new HttpError(400, "Folder names cannot contain slashes.");
  const { data, error } = await db
    .from("folders")
    .insert({ owner_id: user.id, name: body.name, parent_id: body.parentId ? needUuid(body.parentId, "folder") : null })
    .select("id,name,parent_id")
    .single();
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "A folder with that name already exists here.", "duplicate");
    if (/Invalid parent|nested/.test(error.message)) throw new HttpError(400, error.message);
    throw error;
  }
  return ok({ folder: data }, { status: 201 });
});

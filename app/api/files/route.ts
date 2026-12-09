import { route, ok, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { FILE_TYPES } from "@/lib/file-types";
import { likePattern } from "@/lib/query";

const COLS = "id,name,ext,mime_type,size_bytes,folder_id,is_favorite,deleted_at,created_at,updated_at";

export const GET = route(async (req) => {
  const { user, db } = await requireUser();
  const sp = req.nextUrl.searchParams;

  let q = db.from("files").select(COLS, { count: "exact" }).eq("owner_id", user.id);

  q = sp.get("trashed") === "1" ? q.not("deleted_at", "is", null) : q.is("deleted_at", null);

  const folder = sp.get("folder");
  if (folder === "root") q = q.is("folder_id", null);
  else if (folder && folder !== "all") q = q.eq("folder_id", needUuid(folder, "folder"));

  const kind = sp.get("kind");
  if (kind) {
    const exts = Object.entries(FILE_TYPES).filter(([, d]) => d.kind === kind).map(([e]) => e);
    if (exts.length) q = q.in("ext", exts);
  }
  if (sp.get("favorites") === "1") q = q.eq("is_favorite", true);
  const search = (sp.get("q") ?? "").trim();
  if (search) q = q.ilike("name", likePattern(search));

  const sortKey = ({ name: "name", size: "size_bytes", updated: "updated_at", created: "created_at" } as Record<string, string>)[
    sp.get("sort") ?? ""
  ] ?? "created_at";
  q = q.order(sortKey, { ascending: sp.get("dir") === "asc" }).limit(Math.min(parseInt(sp.get("limit") ?? "300", 10) || 300, 500));

  const { data, error, count } = await q;
  if (error) throw error;
  return ok({ files: data, total: count ?? data?.length ?? 0 });
});

import { route, ok, HttpError, needUuid } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { likePattern, pageParams } from "@/lib/query";
import { normalizeEmail } from "@/lib/email";
import { serviceClient } from "@/lib/supabase/admin";

/**
 * Read-only listing endpoint for the admin tables. Authorisation is enforced by
 * requireUser({ admin: true }) (super admin only). Text bodies and share tokens are never returned.
 */
const USER_COLS =
  "id,email,full_name,role,status,can_upload,created_at,last_seen_at,storage_usage(used_bytes,reserved_bytes,file_count),storage_limits(limit_bytes)";

/** Flags each profile row whose normalised email is on the blocklist. */
async function withBlockedFlag<T extends { email: string }>(rows: T[]) {
  if (!rows.length) return rows as (T & { blocked: boolean })[];
  const { data } = await serviceClient()
    .from("email_blocklist")
    .select("email")
    .in("email", [...new Set(rows.map((r) => normalizeEmail(r.email)))]);
  const set = new Set((data ?? []).map((d) => d.email));
  return rows.map((r) => ({ ...r, blocked: set.has(normalizeEmail(r.email)) }));
}

export const GET = route(async (req, ctx) => {
  const { svc } = await requireUser({ admin: true });
  const { resource } = await ctx.params;
  const { limit, offset, q, sp } = pageParams(req, 25, 100);
  const range: [number, number] = [offset, offset + limit - 1];
  const p = q ? likePattern(q) : null;
  const owner = sp.get("owner") ? needUuid(sp.get("owner"), "owner") : null;

  switch (resource) {
    case "users": {
      let query = svc.from("profiles").select(USER_COLS, { count: "exact" });
      if (p) query = query.or(`email.ilike.${p},full_name.ilike.${p}`);
      const status = sp.get("status");
      if (status === "active" || status === "suspended") query = query.eq("status", status);
      const { data, count, error } = await query.order("created_at", { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: await withBlockedFlag(data ?? []), total: count ?? 0 });
    }
    case "restricted": {
      // Accounts with any restriction: suspended, or upload disabled.
      let query = svc.from("profiles").select(USER_COLS, { count: "exact" }).or("status.eq.suspended,can_upload.eq.false");
      if (p) query = query.ilike("email", p);
      const { data, count, error } = await query.order("updated_at", { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: await withBlockedFlag(data ?? []), total: count ?? 0 });
    }
    case "blocklist": {
      let query = svc.from("email_blocklist").select("id,email,reason,created_at,blocked_by,profiles(email)", { count: "exact" });
      if (p) query = query.ilike("email", p);
      const { data, count, error } = await query.order("created_at", { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    case "files":
    case "trash": {
      let query = svc
        .from("files")
        .select("id,name,ext,mime_type,size_bytes,status,deleted_at,created_at,owner_id,profiles(email)", { count: "exact" });
      if (resource === "trash") query = query.not("deleted_at", "is", null);
      if (owner) query = query.eq("owner_id", owner);
      if (p) query = query.ilike("name", p);
      const order = resource === "trash" ? "deleted_at" : "created_at";
      const { data, count, error } = await query.order(order, { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    case "folders": {
      let query = svc.from("folders").select("id,name,parent_id,created_at,owner_id,profiles(email)", { count: "exact" });
      if (owner) query = query.eq("owner_id", owner);
      if (p) query = query.ilike("name", p);
      const { data, count, error } = await query.order("created_at", { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    case "texts": {
      let query = svc.from("texts").select("id,title,created_at,updated_at,owner_id,profiles(email)", { count: "exact" });
      if (owner) query = query.eq("owner_id", owner);
      if (p) query = query.ilike("title", p);
      const { data, count, error } = await query.order("updated_at", { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    case "shares": {
      let query = svc
        .from("shares")
        .select(
          "id,resource_type,mode,allow_download,expires_at,revoked_at,view_count,download_count,created_at,owner_id,profiles(email),files(name),texts(title)",
          { count: "exact" },
        );
      if (owner) query = query.eq("owner_id", owner);
      if (sp.get("active") === "1") query = query.is("revoked_at", null);
      const { data, count, error } = await query.order("created_at", { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    case "logs": {
      let query = svc
        .from("activity_logs")
        .select("id,action,target_type,target_id,metadata,ip,created_at,profiles(email)", { count: "exact" });
      const action = sp.get("action");
      if (action) query = query.like("action", `${action.replace(/[^a-z_.]/g, "")}%`);
      if (p) query = query.ilike("action", p);
      const { data, count, error } = await query.order("created_at", { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    case "admin_logs": {
      let query = svc
        .from("admin_activity_logs")
        .select("id,admin_id,action,target_user_id,details,created_at,profiles(email)", { count: "exact" });
      if (p) query = query.ilike("action", p);
      const { data, count, error } = await query.order("created_at", { ascending: false }).range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    case "reports": {
      const { data, count, error } = await svc
        .from("reports")
        .select("id,share_id,reason,details,status,created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    case "messages": {
      const { data, count, error } = await svc
        .from("contact_messages")
        .select("id,name,email,message,status,created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(...range);
      if (error) throw error;
      return ok({ rows: data, total: count ?? 0 });
    }
    default:
      throw new HttpError(404, "Unknown resource");
  }
});

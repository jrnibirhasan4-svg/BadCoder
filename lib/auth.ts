import "server-only";
import { createClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { getSettings } from "@/lib/settings";
import { isEmailBlocked, revokeSessions, MSG_ACCESS_RESTRICTED } from "@/lib/blocklist";
import { ownerEmail } from "@/lib/env";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: "user" | "admin" | "super_admin";
  status: "active" | "suspended";
  can_upload: boolean;
  created_at: string;
  last_seen_at: string | null;
}

/**
 * Super-admin authority needs BOTH:
 *  - role = 'super_admin' in the database (only settable via SQL by the project owner), and
 *  - the account email equals the server-side OWNER_EMAIL.
 * No API route can grant or change roles, so there is no escalation path.
 */
export function isSuperAdmin(p: Pick<Profile, "role" | "email">): boolean {
  const owner = ownerEmail();
  return p.role === "super_admin" && !!owner && p.email.trim().toLowerCase() === owner;
}

/**
 * Authoritative identity check used by every API route.
 *  - session verified with Supabase (not just decoded)
 *  - account exists and is active (suspension takes effect on the very next request)
 *  - email is not on the blocklist (blocked accounts also get their sessions revoked)
 *  - admin routes require super-admin authority
 *  - maintenance mode blocks everyone except the super admin
 * `db` is session-bound (RLS applies). `svc` bypasses RLS: filter by owner yourself.
 */
export async function requireUser(opts: { admin?: boolean } = {}) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) throw new HttpError(401, "Please sign in to continue.", "unauthenticated");

  const svc = serviceClient();
  const { data: profile } = await svc.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile) throw new HttpError(401, "Account not found.", "unauthenticated");

  if (await isEmailBlocked(profile.email)) {
    await revokeSessions(profile.id);
    throw new HttpError(403, MSG_ACCESS_RESTRICTED, "blocked");
  }
  if (profile.status !== "active") {
    await revokeSessions(profile.id);
    throw new HttpError(403, MSG_ACCESS_RESTRICTED, "suspended");
  }

  const superAdmin = isSuperAdmin(profile);
  if (opts.admin && !superAdmin) throw new HttpError(403, "Administrator access required.", "forbidden");

  if (!superAdmin) {
    const s = await getSettings();
    if (s.maintenance_mode) throw new HttpError(503, "BAD CODER is under maintenance. Please try again soon.", "maintenance");
  }
  return { user, profile: profile as Profile, db, svc };
}

/** For Server Components / layouts: returns null instead of throwing. */
export async function getSessionProfile(): Promise<(Profile & { isSuperAdmin: boolean; restricted: boolean }) | null> {
  try {
    const db = await createClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return null;
    const { data } = await serviceClient().from("profiles").select("*").eq("id", user.id).maybeSingle();
    if (!data) return null;
    const p = data as Profile;
    const restricted = p.status !== "active" || (await isEmailBlocked(p.email));
    return { ...p, isSuperAdmin: isSuperAdmin(p), restricted };
  } catch {
    return null;
  }
}

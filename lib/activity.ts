import "server-only";
import type { NextRequest } from "next/server";
import { serviceClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/http";

/** Every important super-admin action goes to admin_activity_logs. Never throws. */
export async function logAdmin(
  adminId: string,
  action: string,
  opts: { targetUserId?: string | null; details?: Record<string, unknown>; req?: NextRequest } = {},
) {
  try {
    await serviceClient().from("admin_activity_logs").insert({
      admin_id: adminId,
      action,
      target_user_id: opts.targetUserId ?? null,
      details: { ...(opts.details ?? {}), ...(opts.req ? { ip: clientIp(opts.req) } : {}) },
    });
  } catch (e) {
    console.error("[admin-activity]", e);
  }
}

/** Append-only audit trail. Logging must never break the request. */
export async function logActivity(
  actorId: string | null,
  action: string,
  opts: { targetType?: string; targetId?: string; metadata?: Record<string, unknown>; req?: NextRequest } = {},
) {
  try {
    await serviceClient().from("activity_logs").insert({
      actor_id: actorId,
      action,
      target_type: opts.targetType ?? null,
      target_id: opts.targetId ?? null,
      metadata: opts.metadata ?? {},
      ip: opts.req ? clientIp(opts.req) : null,
    });
  } catch (e) {
    console.error("[activity]", e);
  }
}

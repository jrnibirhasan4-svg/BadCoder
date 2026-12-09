import { route, ok } from "@/lib/http";
import { requireUser, isSuperAdmin } from "@/lib/auth";

export const GET = route(async () => {
  const { profile } = await requireUser();
  return ok({ email: profile.email, createdAt: profile.created_at, isSuperAdmin: isSuperAdmin(profile) });
});

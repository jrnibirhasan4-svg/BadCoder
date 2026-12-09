import "server-only";
import { createClient as createSupabase, type SupabaseClient } from "@supabase/supabase-js";
import { serviceEnv } from "@/lib/env";

let cached: SupabaseClient | null = null;

/**
 * Service-role client. BYPASSES RLS. Use only inside server code, and only after
 * the caller has been authenticated and authorised (see lib/auth.ts).
 */
export function serviceClient(): SupabaseClient {
  if (cached) return cached;
  const env = serviceEnv();
  cached = createSupabase(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

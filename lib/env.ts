import "server-only";

/**
 * Central place for server-side configuration. Missing values produce a clear
 * error naming the variable, instead of failing somewhere deep inside an SDK.
 * Nothing here is ever imported by client components.
 */
export class ConfigError extends Error {
  constructor(public missing: string[]) {
    super(`Missing configuration: ${missing.join(", ")}. See .env.example.`);
  }
}

function need(names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const missing: string[] = [];
  for (const n of names) {
    const v = process.env[n];
    if (!v) missing.push(n);
    else out[n] = v;
  }
  if (missing.length) throw new ConfigError(missing);
  return out;
}

export const supabaseEnv = () => need(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]);
export const serviceEnv = () => need(["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);

export function shareSecret(): string {
  const { SHARE_COOKIE_SECRET } = need(["SHARE_COOKIE_SECRET"]);
  if (SHARE_COOKIE_SECRET.length < 32) throw new ConfigError(["SHARE_COOKIE_SECRET (min 32 chars)"]);
  return SHARE_COOKIE_SECRET;
}

/** The single account allowed to hold super-admin powers. Required for any /admin access. */
export const ownerEmail = () => (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

/** Report which integrations are configured, without revealing values. */
export function configStatus() {
  const has = (...n: string[]) => n.every((k) => !!process.env[k]);
  return {
    supabase: has("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    serviceRole: has("SUPABASE_SERVICE_ROLE_KEY"),
    storage: has("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"),
    shareSecret: (process.env.SHARE_COOKIE_SECRET || "").length >= 32,
    cronSecret: has("CRON_SECRET"),
    ownerEmail: has("OWNER_EMAIL"),
    siteUrl: has("NEXT_PUBLIC_SITE_URL"),
  };
}

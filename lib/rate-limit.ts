import "server-only";
import type { NextRequest } from "next/server";
import { serviceClient } from "@/lib/supabase/admin";
import { HttpError, clientIp } from "@/lib/http";

/**
 * Fixed-window rate limiter backed by Postgres (public.rate_limit_hit), so the
 * limit is shared across all serverless instances.
 * Fails CLOSED for sensitive buckets (auth, share passwords) and OPEN otherwise.
 */
export async function rateLimit(
  req: NextRequest,
  bucket: string,
  max: number,
  windowSeconds: number,
  opts: { extraKey?: string; failClosed?: boolean } = {},
) {
  const key = `${bucket}:${clientIp(req)}${opts.extraKey ? `:${opts.extraKey}` : ""}`;
  const { data, error } = await serviceClient().rpc("rate_limit_hit", {
    p_key: key,
    p_window_seconds: windowSeconds,
    p_max: max,
  });
  if (error) {
    console.error("[rate-limit]", error.message);
    if (opts.failClosed) throw new HttpError(503, "Service temporarily unavailable", "rate_limit_unavailable");
    return;
  }
  if (data === false) {
    throw new HttpError(429, "Too many requests. Please wait a moment and try again.", "rate_limited");
  }
}

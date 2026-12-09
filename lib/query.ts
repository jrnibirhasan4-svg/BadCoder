import "server-only";
import type { NextRequest } from "next/server";

/** Make user text safe for PostgREST ilike filters (also inside .or()). */
export function likePattern(q: string): string {
  const cleaned = q.replace(/[%_\\,()*]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  return `%${cleaned}%`;
}

export function pageParams(req: NextRequest, defaultLimit = 50, max = 200) {
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(Math.max(parseInt(sp.get("limit") ?? "", 10) || defaultLimit, 1), max);
  const offset = Math.max(parseInt(sp.get("offset") ?? "", 10) || 0, 0);
  return { limit, offset, q: (sp.get("q") ?? "").trim(), sp };
}

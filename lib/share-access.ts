import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { serviceClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { shareSecret } from "@/lib/env";
import { isEmailBlocked } from "@/lib/blocklist";

/** 256-bit cryptographically secure token, URL-safe (43 chars). */
export const newShareToken = () => randomBytes(32).toString("base64url");
/** Short public-facing identifier; the secret token remains the authorization key. */
export const newShareSlug = () => randomBytes(5).toString("hex");

export const SHARE_COOKIE_TTL = 60 * 60; // 1 hour

export const shareCookieName = (token: string) => `bcs_${token.slice(0, 12)}`;

function sign(token: string, exp: number, pwHash: string) {
  return createHmac("sha256", shareSecret()).update(`${token}|${exp}|${pwHash.slice(-20)}`).digest("base64url");
}

/** Cookie is bound to the token AND the current password hash, so changing the password revokes it. */
export function makeAccessCookie(token: string, pwHash: string) {
  const exp = Math.floor(Date.now() / 1000) + SHARE_COOKIE_TTL;
  return `${exp}.${sign(token, exp, pwHash)}`;
}

function verifyAccessCookie(value: string | undefined, token: string, pwHash: string): boolean {
  if (!value) return false;
  const [expStr, mac] = value.split(".");
  const exp = Number(expStr);
  if (!exp || !mac || exp < Date.now() / 1000) return false;
  const expected = sign(token, exp, pwHash);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface ShareRow {
  id: string;
  token: string;
  slug: string | null;
  owner_id: string;
  resource_type: "file" | "text";
  file_id: string | null;
  text_id: string | null;
  mode: "public" | "private";
  password_hash: string | null;
  allow_download: boolean;
  expires_at: string | null;
  revoked_at: string | null;
  view_count: number;
  download_count: number;
}

/** Same generic error for unknown / revoked / expired / trashed so tokens can't be probed. */
const UNAVAILABLE = () => new HttpError(404, "This link is unavailable. It may have expired or been revoked.", "unavailable");

export async function loadShare(token: string): Promise<ShareRow> {
  const isToken = /^[A-Za-z0-9_-]{32,64}$/.test(token);
  const isSlug = /^[a-z0-9][a-z0-9_-]{2,31}$/.test(token);
  if (!isToken && !isSlug) throw UNAVAILABLE();
  const svc = serviceClient();
  let { data: share } = await svc.from("shares").select("*").eq("token", token).maybeSingle();
  if (!share && isSlug) {
    const result = await svc.from("shares").select("*").eq("slug", token).maybeSingle();
    share = result.data;
  }
  if (!share || share.revoked_at) throw UNAVAILABLE();
  if (share.expires_at && new Date(share.expires_at).getTime() <= Date.now()) throw UNAVAILABLE();

  const { data: owner } = await svc.from("profiles").select("status,email").eq("id", share.owner_id).maybeSingle();
  if (!owner || owner.status !== "active" || (await isEmailBlocked(owner.email))) throw UNAVAILABLE();

  if (share.resource_type === "file") {
    const { data: f } = await svc.from("files").select("id,deleted_at,status").eq("id", share.file_id).maybeSingle();
    if (!f || f.deleted_at || f.status !== "ready") throw UNAVAILABLE();
  } else {
    const { data: t } = await svc.from("texts").select("id").eq("id", share.text_id).maybeSingle();
    if (!t) throw UNAVAILABLE();
  }
  return share as ShareRow;
}

export function hasAccess(req: NextRequest, share: ShareRow): boolean {
  if (share.mode === "public") return true;
  return verifyAccessCookie(req.cookies.get(shareCookieName(share.token))?.value, share.token, share.password_hash ?? "");
}

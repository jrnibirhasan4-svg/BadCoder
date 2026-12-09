import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { route, readJson, HttpError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { loadShare, makeAccessCookie, shareCookieName, SHARE_COOKIE_TTL } from "@/lib/share-access";

const schema = z.object({ password: z.string().min(1).max(128) });

/** Verifies the share password and sets a short-lived, signed, httpOnly access cookie. */
export const POST = route(async (req, ctx) => {
  const { token } = await ctx.params;
  // Brute-force protection: 8 attempts / 15 min per IP+link, and 40 per IP overall.
  await rateLimit(req, "share-pw", 8, 900, { extraKey: token.slice(0, 16), failClosed: true });
  await rateLimit(req, "share-pw-ip", 40, 900, { failClosed: true });

  const { password } = schema.parse(await readJson(req));
  const share = await loadShare(token);
  if (share.mode !== "private" || !share.password_hash) return NextResponse.json({ ok: true });

  const match = await bcrypt.compare(password, share.password_hash);
  if (!match) throw new HttpError(401, "Incorrect password.", "wrong_password");

  const res = NextResponse.json({ ok: true });
  res.cookies.set(shareCookieName(share.token), makeAccessCookie(share.token, share.password_hash), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SHARE_COOKIE_TTL,
  });
  return res;
});

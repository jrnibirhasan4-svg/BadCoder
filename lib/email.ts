/**
 * Canonical form used for blocklist matching (mirrors public.normalize_email in SQL).
 *  - trimmed, lower-case
 *  - Gmail / Googlemail: dots and "+tag" are ignored, domain becomes gmail.com
 *    so blocking j.doe+x@gmail.com also blocks johndoe@gmail.com (the same mailbox).
 */
export function normalizeEmail(input: string): string {
  const e = (input ?? "").trim().toLowerCase();
  const at = e.indexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.split("+")[0].replace(/\./g, "");
    domain = "gmail.com";
  }
  return `${local}@${domain}`;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

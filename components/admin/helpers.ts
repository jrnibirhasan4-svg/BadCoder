/** PostgREST embeds can arrive as an object or a one-item array depending on the relationship. */
export function one<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}
export const emailOf = (p: unknown) => one(p as { email: string } | { email: string }[] | null)?.email ?? "-";

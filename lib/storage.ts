import "server-only";
import { serviceClient } from "@/lib/supabase/admin";

const BUCKET = "badcoder-files";

/** Object keys are generated on the server and never derived from the file name. */
export function newStorageKey(userId: string, ext: string) {
  return `u/${userId}/${crypto.randomUUID()}.${ext}`;
}

/** Create a short-lived upload URL for direct browser-to-Supabase uploads. */
export async function presignPut(key: string, _contentType: string, _size: number, _expiresIn = 3600) {
  const { data, error } = await serviceClient().storage.from(BUCKET).createSignedUploadUrl(key);
  if (error || !data?.signedUrl) throw error ?? new Error("Could not create a signed upload URL");
  return data.signedUrl;
}

export async function headObject(key: string) {
  const { data, error } = await serviceClient().storage.from(BUCKET).createSignedUrl(key, 120);
  if (error || !data?.signedUrl) return null;
  const response = await fetch(data.signedUrl, { method: "HEAD", cache: "no-store" });
  if (!response.ok) return null;
  return {
    size: Number(response.headers.get("content-length") ?? 0),
    contentType: response.headers.get("content-type") ?? undefined,
  };
}

export async function readHead(key: string, bytes = 4096): Promise<Uint8Array> {
  const { data, error } = await serviceClient().storage.from(BUCKET).createSignedUrl(key, 120);
  if (error || !data?.signedUrl) throw error ?? new Error("Could not create a signed download URL");
  const response = await fetch(data.signedUrl, {
    headers: { Range: `bytes=0-${bytes - 1}` },
    cache: "no-store",
  });
  if (!response.ok && response.status !== 206) throw new Error("Could not read uploaded file");
  return new Uint8Array(await response.arrayBuffer());
}

/** Recursively scan the private bucket, capped to avoid long-running admin requests. */
export async function scanBucket(prefix = "", maxObjects = 100_000) {
  const storage = serviceClient().storage.from(BUCKET);
  const folders = [prefix];
  let bytes = 0;
  let objects = 0;
  let truncated = false;

  while (folders.length) {
    const folder = folders.shift()!;
    let offset = 0;
    for (;;) {
      const { data, error } = await storage.list(folder, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw error;
      const rows = data ?? [];
      for (const item of rows) {
        if (!item.id) {
          folders.push(`${folder}${item.name}/`);
          continue;
        }
        bytes += Number((item.metadata as Record<string, unknown> | null)?.size ?? 0);
        objects++;
        if (objects >= maxObjects) {
          truncated = folders.length > 0 || rows.length === 1000;
          return { bytes, objects, truncated };
        }
      }
      if (rows.length < 1000) break;
      offset += rows.length;
    }
  }
  return { bytes, objects, truncated };
}

export async function deleteObject(key: string) {
  const { error } = await serviceClient().storage.from(BUCKET).remove([key]);
  if (error) throw error;
}

/** Short-lived signed URLs; the bucket is private and permanent object URLs are never exposed. */
export async function presignGet(
  key: string,
  opts: { filename: string; contentType: string; inline: boolean; expiresIn?: number },
) {
  const safe = opts.filename.replace(/["\\\\\\r\\n]/g, "_");
  const { data, error } = await serviceClient().storage.from(BUCKET).createSignedUrl(
    key,
    opts.expiresIn ?? 120,
    opts.inline ? {} : { download: safe },
  );
  if (error || !data?.signedUrl) throw error ?? new Error("Could not create a signed download URL");
  return data.signedUrl;
}

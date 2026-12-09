/**
 * Browser upload engine.
 *   1. POST /api/uploads/init      -> server validates + reserves quota, returns presigned URL(s)
 *   2. PUT bytes directly to a short-lived signed Supabase Storage URL
 *   3. POST /api/uploads/complete  -> server verifies size + file signature, then finalises quota
 * Cancelling calls /api/uploads/abort, which frees the reserved quota and removes partial data.
 */
export type UploadPhase = "preparing" | "uploading" | "finishing";

export interface UploadHandle {
  promise: Promise<{ name: string }>;
  cancel: () => void;
}

class Cancelled extends Error {
  constructor() {
    super("Upload cancelled");
    this.name = "Cancelled";
  }
}
export const isCancelled = (e: unknown) => e instanceof Cancelled;

interface InitSingle { fileId: string; name: string; mode: "single"; url: string; contentType: string }

async function post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Upload failed");
  return data as T;
}

function putBlob(
  url: string,
  blob: Blob,
  headers: Record<string, string>,
  onProgress: (loaded: number) => void,
  registerAbort: (fn: () => void) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    registerAbort(() => xhr.abort());
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage rejected the upload (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.onabort = () => reject(new Cancelled());
    xhr.send(blob);
  });
}

export function uploadFile(
  file: File,
  folderId: string | null,
  onProgress: (percent: number, phase: UploadPhase) => void,
): UploadHandle {
  const ctrl = new AbortController();
  const aborters = new Set<() => void>();
  let cancelled = false;
  let fileId: string | null = null;

  const cancel = () => {
    cancelled = true;
    ctrl.abort();
    aborters.forEach((a) => a());
  };
  const register = (fn: () => void) => aborters.add(fn);
  const check = () => {
    if (cancelled) throw new Cancelled();
  };

  const run = async () => {
    onProgress(0, "preparing");
    let init: InitSingle;
    try {
      init = await post<InitSingle>(
        "/api/uploads/init",
        { name: file.name, size: file.size, mime: file.type, folderId },
        ctrl.signal,
      );
    } catch (e) {
      if (cancelled) throw new Cancelled();
      throw e;
    }
    fileId = init.fileId;
    check();

    await putBlob(init.url, file, { "Content-Type": init.contentType }, (l) => {
      onProgress((l / file.size) * 100, "uploading");
    }, register);
    check();
    onProgress(100, "finishing");
    await post("/api/uploads/complete", { fileId });
    return { name: init.name };
  };

  const promise = run().catch(async (e) => {
    if (fileId) {
      // Free the reserved quota and remove partial data. Fire-and-forget.
      fetch("/api/uploads/abort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId }),
        keepalive: true,
      }).catch(() => {});
    }
    throw cancelled && !(e instanceof Cancelled) ? new Cancelled() : e;
  });

  return { promise, cancel };
}

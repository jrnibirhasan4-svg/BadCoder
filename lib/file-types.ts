/**
 * File type policy. Shared by client (fast feedback) and server (authoritative).
 * The server never trusts the client MIME type: it stores the canonical MIME for
 * the extension and verifies magic bytes after upload.
 */
export const MAX_FILE_BYTES_HARD = 200 * 1024 * 1024; // 200 MB

export type FileKind = "image" | "document" | "audio" | "archive";

interface TypeDef {
  kind: FileKind;
  mime: string; // canonical
  accepts: string[]; // MIME values browsers commonly report
  previewable: "image" | "pdf" | "audio" | "text" | null;
}

export const FILE_TYPES: Record<string, TypeDef> = {
  pdf: { kind: "document", mime: "application/pdf", accepts: ["application/pdf"], previewable: "pdf" },
  doc: { kind: "document", mime: "application/msword", accepts: ["application/msword"], previewable: null },
  docx: {
    kind: "document",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    accepts: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    previewable: null,
  },
  txt: { kind: "document", mime: "text/plain", accepts: ["text/plain"], previewable: "text" },
  jpg: { kind: "image", mime: "image/jpeg", accepts: ["image/jpeg", "image/pjpeg"], previewable: "image" },
  jpeg: { kind: "image", mime: "image/jpeg", accepts: ["image/jpeg", "image/pjpeg"], previewable: "image" },
  png: { kind: "image", mime: "image/png", accepts: ["image/png"], previewable: "image" },
  webp: { kind: "image", mime: "image/webp", accepts: ["image/webp"], previewable: "image" },
  zip: {
    kind: "archive",
    mime: "application/zip",
    accepts: ["application/zip", "application/x-zip-compressed", "application/x-zip", "multipart/x-zip"],
    previewable: null,
  },
  rar: {
    kind: "archive",
    mime: "application/vnd.rar",
    accepts: ["application/vnd.rar", "application/x-rar-compressed", "application/x-rar", "application/rar"],
    previewable: null,
  },
  mp3: { kind: "audio", mime: "audio/mpeg", accepts: ["audio/mpeg", "audio/mp3", "audio/x-mpeg"], previewable: "audio" },
  wav: { kind: "audio", mime: "audio/wav", accepts: ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"], previewable: "audio" },
  ppt: { kind: "document", mime: "application/vnd.ms-powerpoint", accepts: ["application/vnd.ms-powerpoint"], previewable: null },
  pptx: {
    kind: "document",
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    accepts: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    previewable: null,
  },
  xls: { kind: "document", mime: "application/vnd.ms-excel", accepts: ["application/vnd.ms-excel"], previewable: null },
  xlsx: {
    kind: "document",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    accepts: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    previewable: null,
  },
};

export const ALLOWED_EXTENSIONS_HARD = Object.keys(FILE_TYPES) as readonly string[];

/** Video is explicitly disabled, regardless of any setting. */
export const BLOCKED_VIDEO_EXTENSIONS = [
  "mp4", "m4v", "mov", "avi", "mkv", "webm", "wmv", "flv", "mpg", "mpeg", "3gp", "ogv", "ts", "m2ts",
];

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

/** Strip path parts and control characters; keep it a plain file name. */
export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return cleaned.slice(0, 200);
}

export type ValidationResult = { ok: true; ext: string; mime: string } | { ok: false; error: string };

/** Pre-upload validation by name, declared MIME and size (client and server). */
export function validateFileMeta(
  name: string,
  declaredMime: string,
  size: number,
  opts: { maxBytes: number; allowedExtensions: readonly string[]; blockedExtensions?: readonly string[] },
): ValidationResult {
  const ext = extOf(name);
  if (!name || !ext) return { ok: false, error: "File must have a valid extension." };
  if (opts.blockedExtensions?.includes(ext)) return { ok: false, error: `.${ext} files are blocked by the administrator.` };
  if (BLOCKED_VIDEO_EXTENSIONS.includes(ext) || declaredMime.toLowerCase().startsWith("video/")) {
    return { ok: false, error: "Video uploads are not allowed." };
  }
  const def = FILE_TYPES[ext];
  if (!def || !opts.allowedExtensions.includes(ext)) {
    return { ok: false, error: `.${ext} files are not allowed.` };
  }
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "File is empty." };
  if (size > Math.min(opts.maxBytes, MAX_FILE_BYTES_HARD)) {
    return { ok: false, error: `File is larger than the ${Math.round(Math.min(opts.maxBytes, MAX_FILE_BYTES_HARD) / 1048576)} MB limit.` };
  }
  const m = declaredMime.toLowerCase().split(";")[0].trim();
  if (m && m !== "application/octet-stream" && !def.accepts.includes(m)) {
    return { ok: false, error: `File content type (${m}) does not match .${ext}.` };
  }
  return { ok: true, ext, mime: def.mime };
}

// ---------------------------------------------------------------------
// Magic-byte validation (server, run on the first bytes of the stored object)
// ---------------------------------------------------------------------
const startsWith = (b: Uint8Array, sig: number[], off = 0) => sig.every((v, i) => b[off + i] === v);
const ascii = (b: Uint8Array, s: string, off = 0) => [...s].every((c, i) => b[off + i] === c.charCodeAt(0));

const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const ZIP_EMPTY = [0x50, 0x4b, 0x05, 0x06];

function looksLikeVideo(b: Uint8Array): boolean {
  if (b.length >= 12 && ascii(b, "ftyp", 4)) return true; // MP4 / MOV / 3GP
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return true; // Matroska / WebM
  if (b.length >= 12 && ascii(b, "RIFF") && ascii(b, "AVI ", 8)) return true;
  if (startsWith(b, [0x00, 0x00, 0x01, 0xba]) || startsWith(b, [0x00, 0x00, 0x01, 0xb3])) return true; // MPEG
  if (ascii(b, "FLV")) return true;
  return false;
}

export function verifySignature(ext: string, head: Uint8Array): { ok: boolean; reason?: string } {
  if (head.length < 4) return { ok: false, reason: "File is too small to identify." };
  if (looksLikeVideo(head)) return { ok: false, reason: "Video content is not allowed." };

  let ok = false;
  switch (ext) {
    case "pdf":
      // %PDF may appear within the first 1024 bytes
      ok = [...head.slice(0, 1024)].some((_, i) => ascii(head, "%PDF-", i));
      break;
    case "doc":
    case "ppt":
    case "xls":
      ok = startsWith(head, OLE);
      break;
    case "docx":
    case "pptx":
    case "xlsx":
    case "zip":
      ok = startsWith(head, ZIP) || startsWith(head, ZIP_EMPTY);
      break;
    case "jpg":
    case "jpeg":
      ok = startsWith(head, [0xff, 0xd8, 0xff]);
      break;
    case "png":
      ok = startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      break;
    case "webp":
      ok = head.length >= 12 && ascii(head, "RIFF") && ascii(head, "WEBP", 8);
      break;
    case "rar":
      ok = ascii(head, "Rar!") && head[4] === 0x1a && head[5] === 0x07;
      break;
    case "mp3":
      ok = ascii(head, "ID3") || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
      break;
    case "wav":
      ok = head.length >= 12 && ascii(head, "RIFF") && ascii(head, "WAVE", 8);
      break;
    case "txt":
      // No signature: reject binary content (NUL bytes) and common executable headers.
      ok = !head.includes(0x00) && !ascii(head, "MZ") && !startsWith(head, [0x7f, 0x45, 0x4c, 0x46]);
      break;
    default:
      ok = false;
  }
  return ok ? { ok } : { ok, reason: `File content does not look like a valid .${ext} file.` };
}

export function kindOfExt(ext: string): FileKind | null {
  return FILE_TYPES[ext]?.kind ?? null;
}
export function previewKind(ext: string) {
  return FILE_TYPES[ext]?.previewable ?? null;
}

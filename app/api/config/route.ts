import { route, ok } from "@/lib/http";
import { getSettings } from "@/lib/settings";

/** Non-sensitive limits the browser uses for instant validation. The server re-validates everything. */
export const GET = route(async () => {
  const s = await getSettings();
  return ok(
    {
      maxUploadBytes: s.max_upload_bytes,
      allowedExtensions: s.allowed_extensions,
      blockedExtensions: s.blocked_extensions,
      uploadsEnabled: s.uploads_enabled,
      multipleUpload: s.multiple_upload_enabled,
      publicSharing: s.public_sharing_enabled,
      privateSharing: s.private_sharing_enabled,
      downloadsEnabled: s.downloads_enabled,
      requireExpiry: s.share_require_expiry,
      maxExpiryDays: s.share_max_expiry_days,
      siteName: s.site_name,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

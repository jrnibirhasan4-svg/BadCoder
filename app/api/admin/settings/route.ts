import { z } from "zod";
import { route, readJson, ok, HttpError } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { ALLOWED_EXTENSIONS_HARD, MAX_FILE_BYTES_HARD } from "@/lib/file-types";
import { logAdmin } from "@/lib/activity";

export const GET = route(async () => {
  await requireUser({ admin: true });
  return ok({ settings: await getSettings(), hardLimits: { maxBytes: MAX_FILE_BYTES_HARD, extensions: ALLOWED_EXTENSIONS_HARD } });
});

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour like #2F5BFF");
const ext = z.enum(ALLOWED_EXTENSIONS_HARD as unknown as [string, ...string[]]);
// Logos/favicons are stored as small data URLs so no public bucket is needed.
const image = z
  .string()
  .max(350_000, "Image is too large (max about 250 KB)")
  .refine((v) => v === "" || /^data:image\/(png|jpeg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/.test(v), "Unsupported image");

const schema = z
  .object({
    site_name: z.string().trim().min(1).max(60),
    site_tagline: z.string().trim().max(160),
    site_description: z.string().trim().max(300),
    site_logo: image,
    site_favicon: image,
    color_primary: hex,
    color_secondary: hex,
    default_theme: z.enum(["system", "light", "dark"]),
    hero_title: z.string().trim().min(1).max(140),
    hero_subtitle: z.string().trim().max(320),
    footer_text: z.string().trim().max(400),
    support_email: z.union([z.literal(""), z.string().email().max(254)]),
    contact_phone: z.string().trim().max(40),
    contact_address: z.string().trim().max(200),
    maintenance_mode: z.boolean(),
    registration_enabled: z.boolean(),
    max_upload_bytes: z.number().int().min(1024 * 1024).max(MAX_FILE_BYTES_HARD),
    allowed_extensions: z.array(ext).min(1, "Allow at least one file type"),
    blocked_extensions: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9]{1,10}$/)).max(50),
    default_storage_bytes: z.number().int().min(0).max(10 * 1024 ** 4),
    uploads_enabled: z.boolean(),
    multiple_upload_enabled: z.boolean(),
    public_sharing_enabled: z.boolean(),
    private_sharing_enabled: z.boolean(),
    downloads_enabled: z.boolean(),
    share_require_expiry: z.boolean(),
    share_max_expiry_days: z.number().int().min(0).max(3650),
    security: z.object({
      min_password_length: z.number().int().min(8).max(64),
      share_password_min_length: z.number().int().min(4).max(64),
      login_rate_limit_per_15m: z.number().int().min(3).max(100),
    }),
  })
  .partial()
  .strict();

export const PUT = route(async (req) => {
  const { user, svc } = await requireUser({ admin: true });
  const body = schema.parse(await readJson(req));
  if (body.site_logo !== undefined && body.site_logo.startsWith("data:image/svg") && body.site_logo.length > 100_000) {
    throw new HttpError(400, "SVG logo is too large.");
  }
  const now = new Date().toISOString();
  const rows = Object.entries(body).map(([key, value]) => ({ key, value, updated_at: now, updated_by: user.id }));
  if (rows.length) {
    const { error } = await svc.from("system_settings").upsert(rows);
    if (error) throw error;
    await logAdmin(user.id, "settings.update", { details: { keys: Object.keys(body), ...(body.maintenance_mode !== undefined ? { maintenance_mode: body.maintenance_mode } : {}), ...(body.uploads_enabled !== undefined ? { uploads_enabled: body.uploads_enabled } : {}), ...(body.registration_enabled !== undefined ? { registration_enabled: body.registration_enabled } : {}) }, req });
  }
  return ok({ settings: await getSettings() });
});

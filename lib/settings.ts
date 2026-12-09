import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { ALLOWED_EXTENSIONS_HARD, BLOCKED_VIDEO_EXTENSIONS, MAX_FILE_BYTES_HARD } from "@/lib/file-types";

export interface Settings {
  // website
  site_name: string;
  site_tagline: string;
  site_description: string;
  site_logo: string; // data URL or ""
  site_favicon: string; // data URL or ""
  color_primary: string; // #RRGGBB
  color_secondary: string;
  default_theme: "system" | "light" | "dark";
  hero_title: string;
  hero_subtitle: string;
  footer_text: string;
  support_email: string;
  contact_phone: string;
  contact_address: string;
  maintenance_mode: boolean;
  registration_enabled: boolean;
  // uploads
  max_upload_bytes: number;
  allowed_extensions: string[];
  blocked_extensions: string[];
  default_storage_bytes: number;
  uploads_enabled: boolean;
  multiple_upload_enabled: boolean;
  // sharing
  public_sharing_enabled: boolean;
  private_sharing_enabled: boolean;
  downloads_enabled: boolean;
  share_require_expiry: boolean;
  share_max_expiry_days: number; // 0 = unlimited
  // security
  security: { min_password_length: number; share_password_min_length: number; login_rate_limit_per_15m: number };
}

export const DEFAULT_SETTINGS: Settings = {
  site_name: "BAD CODER",
  site_tagline: "Your Digital World, All in One Place.",
  site_description: "Store your files, organize your content, and share everything securely.",
  site_logo: "",
  site_favicon: "",
  color_primary: "#2F5BFF",
  color_secondary: "#7C4DFF",
  default_theme: "system",
  hero_title: "Your Digital World, All in One Place.",
  hero_subtitle: "Store your files, organize your content, and share everything securely with BAD CODER.",
  footer_text: "",
  support_email: "",
  contact_phone: "",
  contact_address: "",
  maintenance_mode: false,
  registration_enabled: true,
  max_upload_bytes: MAX_FILE_BYTES_HARD,
  allowed_extensions: [...ALLOWED_EXTENSIONS_HARD],
  blocked_extensions: [],
  default_storage_bytes: 1024 ** 3,
  uploads_enabled: true,
  multiple_upload_enabled: true,
  public_sharing_enabled: true,
  private_sharing_enabled: true,
  downloads_enabled: true,
  share_require_expiry: false,
  share_max_expiry_days: 0,
  security: { min_password_length: 8, share_password_min_length: 6, login_rate_limit_per_15m: 10 },
};

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Reads settings and CLAMPS them against hard limits in code, so a bad database value can
 * never allow videos, files over 200 MB, or unknown extensions.
 */
export async function getSettings(): Promise<Settings> {
  try {
    const { data, error } = await serviceClient().from("system_settings").select("key,value");
    if (error || !data) return DEFAULT_SETTINGS;
    const m: Record<string, unknown> = Object.fromEntries(data.map((r) => [r.key, r.value]));
    const s: Settings = { ...DEFAULT_SETTINGS, ...(m as Partial<Settings>) };
    s.max_upload_bytes = Math.min(Number(s.max_upload_bytes) || DEFAULT_SETTINGS.max_upload_bytes, MAX_FILE_BYTES_HARD);
    const norm = (a: unknown) => (Array.isArray(a) ? a : []).map((e) => String(e).toLowerCase().replace(/^\./, ""));
    s.blocked_extensions = norm(s.blocked_extensions);
    const blocked = new Set([...s.blocked_extensions, ...BLOCKED_VIDEO_EXTENSIONS]);
    s.allowed_extensions = norm(s.allowed_extensions).filter((e) => ALLOWED_EXTENSIONS_HARD.includes(e) && !blocked.has(e));
    if (!HEX.test(s.color_primary)) s.color_primary = DEFAULT_SETTINGS.color_primary;
    if (!HEX.test(s.color_secondary)) s.color_secondary = DEFAULT_SETTINGS.color_secondary;
    if (!["system", "light", "dark"].includes(s.default_theme)) s.default_theme = "system";
    s.security = { ...DEFAULT_SETTINGS.security, ...(m.security as object | undefined) };
    return s;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Fields safe to show to anyone (landing page, metadata, theme). */
export function publicBranding(s: Settings) {
  return {
    name: s.site_name,
    tagline: s.site_tagline,
    description: s.site_description,
    logo: s.site_logo,
    favicon: s.site_favicon,
    primary: s.color_primary,
    secondary: s.color_secondary,
    theme: s.default_theme,
  };
}

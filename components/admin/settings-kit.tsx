"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { ErrorNotice, Skeleton } from "@/components/ui/feedback";
import { Switch } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";

/** Mirrors the server Settings shape (only what the admin forms touch). */
export interface AdminSettings {
  site_name: string;
  site_tagline: string;
  site_description: string;
  site_logo: string;
  site_favicon: string;
  color_primary: string;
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
  max_upload_bytes: number;
  allowed_extensions: string[];
  blocked_extensions: string[];
  default_storage_bytes: number;
  uploads_enabled: boolean;
  multiple_upload_enabled: boolean;
  public_sharing_enabled: boolean;
  private_sharing_enabled: boolean;
  downloads_enabled: boolean;
  share_require_expiry: boolean;
  share_max_expiry_days: number;
  security: { min_password_length: number; share_password_min_length: number; login_rate_limit_per_15m: number };
}

export function useAdminSettings() {
  const toast = useToast();
  const [settings, setSettings] = React.useState<AdminSettings | null>(null);
  const [extensions, setExtensions] = React.useState<string[]>([]);
  const [error, setError] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(() => {
    api<{ settings: AdminSettings; hardLimits: { extensions: string[] } }>("/api/admin/settings")
      .then((r) => {
        setSettings(r.settings);
        setExtensions(r.hardLimits.extensions);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, []);
  React.useEffect(load, [load]);

  /** Sends ONLY the given keys; the server validates every one of them again. */
  const save = React.useCallback(
    async (patch: Partial<AdminSettings>, message = "Settings saved") => {
      setSaving(true);
      try {
        const r = await api<{ settings: AdminSettings }>("/api/admin/settings", { method: "PUT", body: patch });
        setSettings(r.settings);
        toast.success(message);
        return true;
      } catch (e) {
        toast.error("Could not save", (e as Error).message);
        return false;
      } finally {
        setSaving(false);
      }
    },
    [toast],
  );

  return { settings, setSettings, extensions, error, saving, save, reload: load };
}

export function SettingsLoading({ error, onRetry }: { error: string; onRetry: () => void }) {
  if (error) return <ErrorNotice message={error} onRetry={onRetry} />;
  return (
    <div className="card space-y-4 p-6">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-11" />
      ))}
    </div>
  );
}

export function SettingsCard({
  title,
  description,
  children,
  onSave,
  saving,
  dirty = true,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  onSave?: () => void;
  saving?: boolean;
  dirty?: boolean;
}) {
  return (
    <section className="card mb-6 overflow-hidden">
      <div className="border-b border-line px-6 py-4">
        <h2 className="text-base font-bold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      <div className="space-y-5 p-6">{children}</div>
      {onSave && (
        <div className="flex justify-end border-t border-line bg-surface-2/40 px-6 py-3.5">
          <Button onClick={onSave} loading={saving} disabled={!dirty}>
            Save changes
          </Button>
        </div>
      )}
    </section>
  );
}

export function ToggleRow({
  title,
  description,
  checked,
  onChange,
  danger,
}: {
  title: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div>
        <p className={`text-sm font-semibold ${danger && checked ? "text-danger" : ""}`}>{title}</p>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

"use client";
import * as React from "react";
import { CircleCheck, CircleX } from "lucide-react";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { useConfirm } from "@/components/ui/modal";
import { SettingsCard, SettingsLoading, ToggleRow, useAdminSettings } from "@/components/admin/settings-kit";
import { api } from "@/lib/client";

type Integrations = Record<"supabase" | "serviceRole" | "storage" | "shareSecret" | "cronSecret" | "ownerEmail" | "siteUrl", boolean>;

const INTEGRATIONS: [keyof Integrations, string, string][] = [
  ["supabase", "Supabase connection", "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY"],
  ["serviceRole", "Supabase service role", "SUPABASE_SERVICE_ROLE_KEY (server only)"],
  ["storage", "Supabase Storage", "Private bucket: badcoder-files"],
  ["ownerEmail", "Owner email", "OWNER_EMAIL"],
  ["shareSecret", "Share cookie secret", "SHARE_COOKIE_SECRET, at least 32 characters"],
  ["cronSecret", "Cleanup cron secret", "CRON_SECRET"],
  ["siteUrl", "Site URL", "NEXT_PUBLIC_SITE_URL (used in password reset and share links)"],
];

const CHECKLIST = [
  "Authentication > Providers > Email: turn OFF “Confirm email”.",
  "Authentication > Sign In / Providers: turn OFF “Allow new users to sign up”. Registration goes through this app's server so the blocklist always applies.",
  "Authentication > URL Configuration: set Site URL and add <your-site>/auth/callback as a redirect URL.",
  "Authentication > SMTP: configure a sender so password reset emails are delivered.",
  "SQL Editor: run migrations 0001 then 0002, then promote the owner account.",
];

export default function SystemPage() {
  const { settings, error, saving, save, reload } = useAdminSettings();
  const confirm = useConfirm();
  const [integ, setInteg] = React.useState<Integrations | null>(null);

  React.useEffect(() => {
    api<{ integrations: Integrations }>("/api/admin/overview").then((r) => setInteg(r.integrations)).catch(() => {});
  }, []);

  if (!settings) return (<div><PageHeader title="System Settings" /><SettingsLoading error={error} onRetry={reload} /></div>);

  async function toggleMaintenance(v: boolean) {
    if (v && !(await confirm({ title: "Turn on maintenance mode?", description: "Everyone except you is signed out of normal use and sees a maintenance message until you turn it off.", confirmLabel: "Enable", destructive: true }))) return;
    save({ maintenance_mode: v });
  }
  async function toggleUploads(v: boolean) {
    if (!v && !(await confirm({ title: "Disable uploads for everyone?", description: "No user can upload new files until you turn this back on.", confirmLabel: "Disable uploads", destructive: true }))) return;
    save({ uploads_enabled: v });
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="System Settings" description="Platform-wide switches and the configuration this deployment needs." />

      <SettingsCard title="Platform switches" description="Saved immediately and recorded in the admin log.">
        <ToggleRow title="Maintenance mode" description="Blocks sign-in and API use for everyone except the Super Admin." checked={settings.maintenance_mode} onChange={toggleMaintenance} danger />
        <ToggleRow title="New registrations" description="When off, nobody can create an account. Existing users are unaffected." checked={settings.registration_enabled} onChange={(v) => save({ registration_enabled: v })} />
        <ToggleRow title="Uploads (global)" description="Also available under Upload Settings." checked={settings.uploads_enabled} onChange={toggleUploads} />
      </SettingsCard>

      <SettingsCard title="Integration status" description="Read from server environment variables. Values are never shown.">
        <ul className="divide-y divide-line">
          {INTEGRATIONS.map(([k, name, vars]) => {
            const okay = integ?.[k];
            return (
              <li key={k} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <div>
                  <p className="text-sm font-semibold">{name}</p>
                  <p className="text-xs text-muted">{vars}</p>
                </div>
                {integ ? (
                  <Badge tone={okay ? "success" : "danger"}>
                    {okay ? <CircleCheck className="mr-1 h-3.5 w-3.5" /> : <CircleX className="mr-1 h-3.5 w-3.5" />}
                    {okay ? "Configured" : "Missing"}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted">Checking</span>
                )}
              </li>
            );
          })}
        </ul>
      </SettingsCard>

      <SettingsCard title="Supabase dashboard checklist" description="These cannot be changed from the app. Confirm each in your Supabase project.">
        <ol className="list-decimal space-y-2.5 pl-5 text-sm text-muted marker:font-semibold marker:text-fg">
          {CHECKLIST.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
      </SettingsCard>
    </div>
  );
}

"use client";
import * as React from "react";
import { PageHeader } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/field";
import { SettingsCard, SettingsLoading, ToggleRow, useAdminSettings, type AdminSettings } from "@/components/admin/settings-kit";
import { formatBytes } from "@/lib/utils";
import { cn } from "@/lib/utils";

const MB = 1024 * 1024;
const GB = 1024 * MB;

export default function UploadSettingsPage() {
  const { settings, extensions, error, saving, save, reload } = useAdminSettings();
  const [maxMb, setMaxMb] = React.useState("");
  const [defGb, setDefGb] = React.useState("");
  const [allowed, setAllowed] = React.useState<string[]>([]);
  const [blocked, setBlocked] = React.useState("");
  const [days, setDays] = React.useState("");

  React.useEffect(() => {
    if (!settings) return;
    setMaxMb(String(Math.round(settings.max_upload_bytes / MB)));
    setDefGb(String(+(settings.default_storage_bytes / GB).toFixed(2)));
    setAllowed(settings.allowed_extensions);
    setBlocked(settings.blocked_extensions.join(", "));
    setDays(String(settings.share_max_expiry_days));
  }, [settings]);

  if (!settings) return (<div><PageHeader title="Upload Settings" /><SettingsLoading error={error} onRetry={reload} /></div>);

  const toggle = (k: keyof AdminSettings, v: boolean) => save({ [k]: v } as Partial<AdminSettings>);
  const toggleExt = (e: string) => setAllowed((a) => (a.includes(e) ? a.filter((x) => x !== e) : [...a, e]));
  const blockedList = blocked.split(/[\s,]+/).map((s) => s.replace(/^\./, "").toLowerCase()).filter(Boolean);

  const limitsDirty =
    Number(maxMb) * MB !== settings.max_upload_bytes ||
    Math.round(Number(defGb) * GB) !== settings.default_storage_bytes ||
    allowed.slice().sort().join() !== settings.allowed_extensions.slice().sort().join() ||
    blockedList.join() !== settings.blocked_extensions.join();

  return (
    <div className="max-w-3xl">
      <PageHeader title="Upload and Sharing Settings" description="Applied on the server to every upload and link. Video files are always blocked and 200 MB is the platform ceiling." />

      <SettingsCard title="Switches" description="Take effect immediately.">
        <ToggleRow title="Uploads enabled" description="Turn off to stop all new uploads. Existing files stay available." checked={settings.uploads_enabled} onChange={(v) => toggle("uploads_enabled", v)} danger={false} />
        <ToggleRow title="Multiple file upload" description="When off, users can upload one file at a time." checked={settings.multiple_upload_enabled} onChange={(v) => toggle("multiple_upload_enabled", v)} />
      </SettingsCard>

      <SettingsCard
        title="Limits and file types"
        onSave={() => save({ max_upload_bytes: Math.round(Number(maxMb) * MB), default_storage_bytes: Math.round(Number(defGb) * GB), allowed_extensions: allowed, blocked_extensions: blockedList }, "Upload limits saved")}
        saving={saving}
        dirty={limitsDirty}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="max" hint="Between 1 and 200 MB.">Maximum file size (MB)</Label>
            <Input id="max" type="number" min={1} max={200} value={maxMb} onChange={(e) => setMaxMb(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="def" hint="For new accounts. Change existing users from Users.">Default storage per user (GB)</Label>
            <Input id="def" type="number" min={0} step="0.5" value={defGb} onChange={(e) => setDefGb(e.target.value)} />
            <p className="mt-1 text-xs text-muted">{formatBytes(Math.round(Number(defGb || 0) * GB))}</p>
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <Label>Allowed file types</Label>
            <div className="flex gap-3 text-xs font-semibold text-brand">
              <button type="button" onClick={() => setAllowed(extensions)}>All</button>
              <button type="button" onClick={() => setAllowed([])}>None</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {extensions.map((e) => (
              <button key={e} type="button" aria-pressed={allowed.includes(e)} onClick={() => toggleExt(e)} className={cn("rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition", allowed.includes(e) ? "border-brand bg-brand/12 text-brand" : "border-line text-muted hover:text-fg")}>
                .{e}
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label htmlFor="blk" hint="Comma separated. Blocked types are refused even if listed above.">Extra blocked types</Label>
          <Input id="blk" value={blocked} onChange={(e) => setBlocked(e.target.value)} placeholder="e.g. exe, bat" />
        </div>
      </SettingsCard>

      <SettingsCard title="Sharing" description="Rules for share links. Existing links are unaffected unless you revoke them from Share Links.">
        <ToggleRow title="Public sharing" description="Anyone with the link can open it." checked={settings.public_sharing_enabled} onChange={(v) => toggle("public_sharing_enabled", v)} />
        <ToggleRow title="Private (password) sharing" description="Link plus password." checked={settings.private_sharing_enabled} onChange={(v) => toggle("private_sharing_enabled", v)} />
        <ToggleRow title="Allow downloads from shared links" description="When off, shared links are view-only and downloads return not found." checked={settings.downloads_enabled} onChange={(v) => toggle("downloads_enabled", v)} />
        <ToggleRow title="Require an expiry date" description="Users cannot create links that never expire." checked={settings.share_require_expiry} onChange={(v) => toggle("share_require_expiry", v)} />
      </SettingsCard>

      <SettingsCard
        title="Link expiration"
        onSave={() => save({ share_max_expiry_days: Math.max(0, Math.round(Number(days) || 0)) }, "Expiry limit saved")}
        saving={saving}
        dirty={String(settings.share_max_expiry_days) !== days}
      >
        <div className="max-w-xs">
          <Label htmlFor="days" hint="0 means no maximum.">Longest allowed expiry (days)</Label>
          <Input id="days" type="number" min={0} max={3650} value={days} onChange={(e) => setDays(e.target.value)} />
        </div>
      </SettingsCard>
    </div>
  );
}

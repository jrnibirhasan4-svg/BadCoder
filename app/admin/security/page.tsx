"use client";
import * as React from "react";
import { Check, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/field";
import { SettingsCard, SettingsLoading, useAdminSettings } from "@/components/admin/settings-kit";

export default function SecuritySettingsPage() {
  const { settings, error, saving, save, reload } = useAdminSettings();
  const [pw, setPw] = React.useState("");
  const [sp, setSp] = React.useState("");
  const [rl, setRl] = React.useState("");

  React.useEffect(() => {
    if (!settings) return;
    setPw(String(settings.security.min_password_length));
    setSp(String(settings.security.share_password_min_length));
    setRl(String(settings.security.login_rate_limit_per_15m));
  }, [settings]);

  if (!settings) return (<div><PageHeader title="Security Settings" /><SettingsLoading error={error} onRetry={reload} /></div>);
  const s = settings.security;
  const dirty = Number(pw) !== s.min_password_length || Number(sp) !== s.share_password_min_length || Number(rl) !== s.login_rate_limit_per_15m;

  const fixed = [
    "Passwords are hashed by Supabase Auth. They are never stored or logged by this app.",
    "Super Admin is bound to the OWNER_EMAIL server variable and the database role. No page or API can grant it.",
    "Every admin API re-checks the role on the server for each request.",
    "Blocked and suspended accounts are rejected on every API call and their sessions are revoked.",
    "Share tokens are 256 bits of random data. Private links use bcrypt passwords and signed cookies.",
    "Signed download URLs last 60 to 120 seconds. Row Level Security is on for every table.",
  ];

  return (
    <div className="max-w-3xl">
      <PageHeader title="Security Settings" description="Authentication is instant, but password security and rate limiting stay on." />
      <SettingsCard
        title="Passwords and rate limits"
        onSave={() => save({ security: { min_password_length: Number(pw), share_password_min_length: Number(sp), login_rate_limit_per_15m: Number(rl) } }, "Security settings saved")}
        saving={saving}
        dirty={dirty}
      >
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <Label htmlFor="pw" hint="8 to 64. Applies to new passwords.">Account password minimum</Label>
            <Input id="pw" type="number" min={8} max={64} value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="sp" hint="4 to 64.">Share password minimum</Label>
            <Input id="sp" type="number" min={4} max={64} value={sp} onChange={(e) => setSp(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="rl" hint="Per IP, 3 to 100.">Login attempts per 15 min</Label>
            <Input id="rl" type="number" min={3} max={100} value={rl} onChange={(e) => setRl(e.target.value)} />
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title="Super Admin ownership" description="Set in your hosting environment so it cannot be changed from the website.">
        <div className="flex items-start gap-3 text-sm">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p className="text-muted">Only the account whose email equals <span className="font-mono text-fg">OWNER_EMAIL</span> and whose database role is <span className="font-mono text-fg">super_admin</span> can open this area. To move ownership, change the variable, redeploy and update the role in SQL. See the README.</p>
        </div>
      </SettingsCard>

      <SettingsCard title="Always enforced" description="These are built in and are not switches.">
        <ul className="space-y-2.5">
          {fixed.map((f) => (
            <li key={f} className="flex items-start gap-2.5 text-sm text-muted">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {f}
            </li>
          ))}
        </ul>
      </SettingsCard>
    </div>
  );
}

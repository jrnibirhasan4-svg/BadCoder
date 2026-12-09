"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, PasswordInput } from "@/components/ui/field";
import { ErrorNotice, PageHeader, ProgressBar } from "@/components/ui/feedback";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";
import { formatBytes } from "@/lib/utils";

interface Stats {
  usedBytes: number;
  limitBytes: number;
  totalFiles: number;
}

export default function SettingsPage() {
  const toast = useToast();
  const [email, setEmail] = React.useState("");
  const [s, setS] = React.useState<Stats | null>(null);
  const [pw, setPw] = React.useState({ password: "", confirmPassword: "" });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    api<Stats>("/api/stats").then(setS).catch(() => {});
    api<{ email: string }>("/api/auth/me")
      .then((m) => setEmail(m.email))
      .catch(() => {});
  }, []);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (pw.password !== pw.confirmPassword) return setError("Passwords do not match.");
    setBusy(true);
    try {
      await api("/api/auth/password", { method: "POST", body: pw });
      toast.success("Password updated");
      setPw({ password: "", confirmPassword: "" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" description="Your account, storage and appearance." />

      <section className="card mb-6 p-6">
        <h2 className="text-base font-bold">Account</h2>
        <dl className="mt-4 text-sm">
          <dt className="text-muted">Email</dt>
          <dd className="mt-0.5 font-semibold">{email || "-"}</dd>
        </dl>
      </section>

      <section className="card mb-6 p-6">
        <h2 className="text-base font-bold">Storage</h2>
        {s ? (
          <>
            <p className="mt-3 text-sm text-muted">
              {formatBytes(s.usedBytes)} used of {formatBytes(s.limitBytes, 0)} across {s.totalFiles} files. Only an administrator can change your limit.
            </p>
            <ProgressBar value={s.limitBytes ? (s.usedBytes / s.limitBytes) * 100 : 0} className="mt-3" />
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">Loading</p>
        )}
      </section>

      <section className="card mb-6 flex items-center justify-between p-6">
        <div>
          <h2 className="text-base font-bold">Appearance</h2>
          <p className="mt-1 text-sm text-muted">Switch between light and dark mode.</p>
        </div>
        <ThemeToggle className="border border-line" />
      </section>

      <section className="card p-6">
        <h2 className="text-base font-bold">Change password</h2>
        <form onSubmit={changePassword} className="mt-4 space-y-4" noValidate>
          {error && <ErrorNotice message={error} />}
          <Field label="New password" id="np">
            <PasswordInput id="np" autoComplete="new-password" value={pw.password} onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} />
          </Field>
          <Field label="Confirm new password" id="cp">
            <PasswordInput id="cp" autoComplete="new-password" value={pw.confirmPassword} onChange={(e) => setPw((p) => ({ ...p, confirmPassword: e.target.value }))} />
          </Field>
          <Button type="submit" loading={busy}>
            Update password
          </Button>
        </form>
      </section>
    </div>
  );
}

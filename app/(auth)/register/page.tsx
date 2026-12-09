"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Field, Input, PasswordInput } from "@/components/ui/field";
import { ErrorNotice } from "@/components/ui/feedback";
import { api } from "@/lib/client";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = React.useState({ email: "", password: "", confirmPassword: "" });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const mismatch = form.confirmPassword.length > 0 && form.password !== form.confirmPassword;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mismatch) return;
    setLoading(true);
    setError("");
    try {
      const r = await api<{ signedIn: boolean }>("/api/auth/register", { method: "POST", body: form });
      router.replace(r.signedIn ? "/dashboard" : "/login");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="No verification step. You go straight to your dashboard.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <ErrorNotice message={error} />}
        <Field label="Gmail / Email address" id="email">
          <Input id="email" type="email" autoComplete="email" inputMode="email" required value={form.email} onChange={set("email")} placeholder="you@gmail.com" />
        </Field>
        <Field label="Password" id="password" hint="8+ characters, letters and numbers">
          <PasswordInput id="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set("password")} />
        </Field>
        <Field label="Confirm password" id="confirm" error={mismatch ? "Passwords do not match" : undefined}>
          <PasswordInput id="confirm" autoComplete="new-password" required value={form.confirmPassword} onChange={set("confirmPassword")} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={loading} disabled={mismatch}>
          Create account
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

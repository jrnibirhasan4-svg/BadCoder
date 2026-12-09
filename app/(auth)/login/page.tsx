"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Field, Input, PasswordInput } from "@/components/ui/field";
import { ErrorNotice } from "@/components/ui/feedback";
import { api } from "@/lib/client";

function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const initialError =
    sp.get("error") === "restricted"
      ? "Your account access has been restricted."
      : sp.get("error") === "link_invalid"
        ? "That link is invalid or has expired. Please request a new one."
        : "";
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(initialError);

  const next = sp.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const r = await api<{ role: string }>("/api/auth/login", { method: "POST", body: { email, password } });
      router.replace(safeNext ?? (r.role === "super_admin" ? "/admin" : "/dashboard"));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to access your files.">
      <form onSubmit={submit} className="space-y-5" noValidate>
        {error && <ErrorNotice message={error} />}
        <Field label="Email" id="email">
          <Input id="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" />
        </Field>
        <Field label="Password" id="password">
          <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm font-semibold text-brand hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Sign in
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        New to BAD CODER?{" "}
        <Link href="/register" className="font-semibold text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense>
      <LoginForm />
    </React.Suspense>
  );
}

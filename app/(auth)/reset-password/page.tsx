"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Field, PasswordInput } from "@/components/ui/field";
import { ErrorNotice } from "@/components/ui/feedback";
import { api, ApiError } from "@/lib/client";
import { useToast } from "@/components/ui/toast";

export default function ResetPasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirm] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [expired, setExpired] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) return setError("Passwords do not match");
    setLoading(true);
    setError("");
    try {
      await api("/api/auth/reset", { method: "POST", body: { password, confirmPassword } });
      toast.success("Password updated", "You can now sign in with your new password.");
      router.replace("/login");
    } catch (err) {
      const e2 = err as ApiError;
      setExpired(e2.code === "link_expired");
      setError(e2.message);
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Use at least 8 characters, with letters and numbers.">
      <form onSubmit={submit} className="space-y-5" noValidate>
        {error && <ErrorNotice message={error} />}
        {expired && (
          <Link href="/forgot-password" className="text-sm font-semibold text-brand hover:underline">
            Request a new link
          </Link>
        )}
        <Field label="New password" id="password">
          <PasswordInput id="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Confirm new password" id="confirm">
          <PasswordInput id="confirm" autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Update password
        </Button>
      </form>
    </AuthShell>
  );
}

"use client";
import * as React from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { ErrorNotice } from "@/components/ui/feedback";
import { api } from "@/lib/client";

export function ContactForm() {
  const [form, setForm] = React.useState({ name: "", email: "", message: "" });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [sent, setSent] = React.useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api("/api/contact", { method: "POST", body: form });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div role="status" className="card p-8 text-center">
        <p className="text-lg font-bold">Message received</p>
        <p className="mt-2 text-sm text-muted">Thanks for reaching out. We will reply to {form.email}.</p>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="card space-y-4 p-6 sm:p-8" noValidate>
      {error && <ErrorNotice message={error} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" id="c-name">
          <Input id="c-name" required value={form.name} onChange={set("name")} autoComplete="name" />
        </Field>
        <Field label="Email" id="c-email">
          <Input id="c-email" type="email" required value={form.email} onChange={set("email")} autoComplete="email" />
        </Field>
      </div>
      <Field label="Message" id="c-msg">
        <Textarea id="c-msg" rows={5} required value={form.message} onChange={set("message")} />
      </Field>
      <Button type="submit" loading={loading}>
        <Send className="h-4 w-4" /> Send message
      </Button>
    </form>
  );
}

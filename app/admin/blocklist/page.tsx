"use client";
import * as React from "react";
import { Ban, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { DataTable } from "@/components/admin/data-table";
import { emailOf } from "@/components/admin/helpers";
import { api } from "@/lib/client";
import { formatDate } from "@/lib/utils";

interface Row {
  id: string;
  email: string;
  reason: string | null;
  created_at: string;
  profiles: unknown;
}

export default function BlocklistPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [email, setEmail] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [tick, setTick] = React.useState(0);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const ok = await confirm({
      title: `Block ${email}?`,
      description: "This address will not be able to register or sign in. Any existing account for it is signed out immediately.",
      confirmLabel: "Block email",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await api<{ accountsAffected: number }>("/api/admin/blocklist", { method: "POST", body: { email, reason: reason || undefined } });
      toast.success("Email blocked", r.accountsAffected ? `${r.accountsAffected} existing account(s) signed out.` : undefined);
      setEmail("");
      setReason("");
      setTick((t) => t + 1);
    } catch (err) {
      toast.error("Could not block", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function unblock(r: Row) {
    if (!(await confirm({ title: `Unblock ${r.email}?`, description: "The address can register and sign in again. Sessions that were revoked are not restored.", confirmLabel: "Unblock" }))) return;
    try {
      await api(`/api/admin/blocklist/${r.id}`, { method: "DELETE" });
      toast.success("Email unblocked");
      setTick((t) => t + 1);
    } catch (err) {
      toast.error("Could not unblock", (err as Error).message);
    }
  }

  return (
    <div>
      <PageHeader title="Email Blocklist" description="Blocked addresses cannot register or sign in. Matching ignores case, and for Gmail also dots and +tags." />
      <form onSubmit={add} className="card mb-6 grid gap-4 p-5 sm:grid-cols-[1.2fr_1.2fr_auto] sm:items-end">
        <Field label="Email address" id="b-email">
          <Input id="b-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="person@gmail.com" className="h-10" />
        </Field>
        <Field label="Reason" id="b-reason" hint="optional">
          <Input id="b-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="h-10" />
        </Field>
        <Button type="submit" loading={busy} className="h-10">
          <Ban className="h-4 w-4" /> Block email
        </Button>
      </form>

      <DataTable<Row>
        resource="blocklist"
        refreshKey={tick}
        searchPlaceholder="Search blocked emails"
        empty={{ icon: ShieldCheck, title: "Blocklist is empty", description: "Addresses you block appear here." }}
        columns={[
          { key: "email", header: "Email", render: (r) => <span className="font-semibold">{r.email}</span> },
          { key: "reason", header: "Reason", hideOnMobile: true, render: (r) => <span className="text-muted">{r.reason || "-"}</span> },
          { key: "by", header: "Blocked by", hideOnMobile: true, render: (r) => <span className="text-muted">{emailOf(r.profiles)}</span> },
          { key: "at", header: "Date", hideOnMobile: true, render: (r) => <span className="text-muted">{formatDate(r.created_at, true)}</span> },
          {
            key: "act",
            header: "",
            className: "text-right",
            render: (r) => (
              <Button size="sm" variant="outline" onClick={() => unblock(r)}>
                Unblock
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}

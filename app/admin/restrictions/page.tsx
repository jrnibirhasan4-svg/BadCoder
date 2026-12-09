"use client";
import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/feedback";
import { DataTable } from "@/components/admin/data-table";
import { UserDrawer } from "@/components/admin/user-drawer";
import { userColumns, type UserRow } from "@/components/admin/user-columns";

export default function RestrictionsPage() {
  const [open, setOpen] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);
  return (
    <div>
      <PageHeader title="Account Restrictions" description="Accounts that are suspended or have uploads turned off. Select one to lift or change the restriction." />
      <DataTable<UserRow>
        resource="restricted"
        refreshKey={tick}
        searchPlaceholder="Search restricted accounts"
        columns={userColumns}
        onRowClick={(u) => setOpen(u.id)}
        empty={{ icon: ShieldCheck, title: "No restricted accounts", description: "Suspended accounts and accounts with uploads disabled appear here." }}
      />
      <UserDrawer userId={open} onClose={() => setOpen(null)} onChanged={() => setTick((t) => t + 1)} />
    </div>
  );
}

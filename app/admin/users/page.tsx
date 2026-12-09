"use client";
import * as React from "react";
import { Users } from "lucide-react";
import { PageHeader, Badge } from "@/components/ui/feedback";
import { Select } from "@/components/ui/field";
import { DataTable } from "@/components/admin/data-table";
import { UserDrawer } from "@/components/admin/user-drawer";
import { userColumns, type UserRow } from "@/components/admin/user-columns";

export default function AdminUsersPage() {
  const [status, setStatus] = React.useState("");
  const [open, setOpen] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);

  return (
    <div>
      <PageHeader title="Users" description="Every registered email address. Select a row to manage the account." />
      <DataTable<UserRow>
        resource="users"
        query={status ? `status=${status}` : ""}
        refreshKey={tick}
        searchPlaceholder="Search by Gmail or email"
        columns={userColumns}
        onRowClick={(u) => setOpen(u.id)}
        empty={{ icon: Users, title: "No users found", description: "Try a different search." }}
        toolbar={
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status" className="h-10 w-auto">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </Select>
        }
      />
      <UserDrawer userId={open} onClose={() => setOpen(null)} onChanged={() => setTick((t) => t + 1)} />
    </div>
  );
}

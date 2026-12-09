"use client";
import * as React from "react";
import { Type } from "lucide-react";
import { PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { DataTable } from "@/components/admin/data-table";
import { TextViewer } from "@/components/admin/text-viewer";
import { emailOf } from "@/components/admin/helpers";
import { api } from "@/lib/client";
import { formatDate } from "@/lib/utils";

interface Row {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  profiles: unknown;
}

export default function AdminTextsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [view, setView] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);

  async function remove(r: Row) {
    if (!(await confirm({ title: `Delete "${r.title}"?`, description: `Removes this text and its share links from ${emailOf(r.profiles)}'s account. This cannot be undone.`, confirmLabel: "Delete text", destructive: true }))) return;
    try {
      await api(`/api/admin/texts/${r.id}`, { method: "DELETE" });
      toast.success("Text deleted");
      setTick((t) => t + 1);
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  }

  return (
    <div>
      <PageHeader title="Text Management" description="Titles are listed here. Opening a text shows its content and is recorded in the admin log." />
      <DataTable<Row>
        resource="texts"
        refreshKey={tick}
        searchPlaceholder="Search titles"
        empty={{ icon: Type, title: "No texts found" }}
        columns={[
          { key: "title", header: "Title", render: (r) => <span className="font-semibold">{r.title}</span> },
          { key: "owner", header: "Owner", hideOnMobile: true, render: (r) => <span className="text-muted">{emailOf(r.profiles)}</span> },
          { key: "upd", header: "Updated", hideOnMobile: true, render: (r) => <span className="text-muted">{formatDate(r.updated_at, true)}</span> },
          {
            key: "act",
            header: "",
            className: "text-right",
            render: (r) => (
              <div className="flex justify-end gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setView(r.id)}>View</Button>
                <Button size="sm" variant="ghost" className="text-danger hover:bg-danger/10" onClick={() => remove(r)}>Delete</Button>
              </div>
            ),
          },
        ]}
      />
      <TextViewer id={view} onClose={() => setView(null)} />
    </div>
  );
}

"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { FileStack, Folder, X } from "lucide-react";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { DataTable } from "@/components/admin/data-table";
import { FileIcon } from "@/components/dashboard/file-icon";
import { emailOf } from "@/components/admin/helpers";
import { api } from "@/lib/client";
import { cn, formatBytes, formatDate } from "@/lib/utils";

interface FileRow {
  id: string;
  name: string;
  ext: string;
  mime_type: string;
  size_bytes: number;
  status: string;
  deleted_at: string | null;
  created_at: string;
  owner_id: string;
  profiles: unknown;
}
interface FolderRow {
  id: string;
  name: string;
  created_at: string;
  profiles: unknown;
}

function FilesInner() {
  const sp = useSearchParams();
  const owner = sp.get("owner");
  const toast = useToast();
  const confirm = useConfirm();
  const [tab, setTab] = React.useState<"files" | "folders">("files");
  const [tick, setTick] = React.useState(0);
  const [meta, setMeta] = React.useState<FileRow | null>(null);

  async function remove(f: FileRow) {
    const ok = await confirm({
      title: `Delete "${f.name}"?`,
      description: `Permanently removes the file from Supabase Storage and frees ${formatBytes(f.size_bytes)} for ${emailOf(f.profiles)}. This cannot be undone.`,
      confirmLabel: "Delete file",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/admin/files/${f.id}`, { method: "DELETE" });
      toast.success("File deleted");
      setTick((t) => t + 1);
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  }

  return (
    <div>
      <PageHeader title="All Files" description="Every file and folder on the platform. Metadata only; file contents are never opened here." />
      {owner && (
        <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-brand/10 px-3.5 py-1.5 text-[13px] font-semibold text-brand">
          Filtered to one user
          <a href="/admin/files" aria-label="Clear filter"><X className="h-3.5 w-3.5" /></a>
        </div>
      )}
      <div className="mb-4 inline-flex rounded-xl border border-line bg-surface p-1" role="tablist">
        {(["files", "folders"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("rounded-lg px-4 py-1.5 text-sm font-semibold capitalize transition", tab === t ? "bg-brand/12 text-brand" : "text-muted hover:text-fg")}>
            {t}
          </button>
        ))}
      </div>

      {tab === "files" ? (
        <DataTable<FileRow>
          resource="files"
          query={owner ? `owner=${owner}` : ""}
          refreshKey={tick}
          searchPlaceholder="Search file names"
          empty={{ icon: FileStack, title: "No files found" }}
          columns={[
            {
              key: "name",
              header: "File",
              render: (f) => (
                <button onClick={() => setMeta(f)} className="flex min-w-0 items-center gap-3 text-left">
                  <FileIcon ext={f.ext} className="h-9 w-9" iconClass="h-[18px] w-[18px]" />
                  <span className="truncate font-semibold hover:text-brand">{f.name}</span>
                </button>
              ),
            },
            { key: "owner", header: "Owner", hideOnMobile: true, render: (f) => <span className="text-muted">{emailOf(f.profiles)}</span> },
            { key: "size", header: "Size", render: (f) => <span className="text-muted">{formatBytes(f.size_bytes)}</span> },
            { key: "status", header: "State", hideOnMobile: true, render: (f) => (f.deleted_at ? <Badge tone="warning">In trash</Badge> : f.status === "pending" ? <Badge>Uploading</Badge> : <Badge tone="success">Stored</Badge>) },
            { key: "date", header: "Added", hideOnMobile: true, render: (f) => <span className="text-muted">{formatDate(f.created_at)}</span> },
            { key: "act", header: "", className: "text-right", render: (f) => <Button size="sm" variant="ghost" className="text-danger hover:bg-danger/10" onClick={() => remove(f)}>Delete</Button> },
          ]}
        />
      ) : (
        <DataTable<FolderRow>
          resource="folders"
          query={owner ? `owner=${owner}` : ""}
          searchPlaceholder="Search folder names"
          empty={{ icon: Folder, title: "No folders found" }}
          columns={[
            { key: "name", header: "Folder", render: (f) => <span className="font-semibold">{f.name}</span> },
            { key: "owner", header: "Owner", render: (f) => <span className="text-muted">{emailOf(f.profiles)}</span> },
            { key: "date", header: "Created", render: (f) => <span className="text-muted">{formatDate(f.created_at)}</span> },
          ]}
        />
      )}

      {meta && (
        <div role="dialog" aria-label="File metadata" className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-lg animate-fade-up rounded-2xl border border-line bg-surface p-5 shadow-pop">
          <div className="mb-3 flex items-start justify-between gap-3">
            <h3 className="break-all text-sm font-bold">{meta.name}</h3>
            <button onClick={() => setMeta(null)} aria-label="Close" className="rounded p-1 text-muted hover:text-fg"><X className="h-4 w-4" /></button>
          </div>
          <dl className="grid grid-cols-[110px_1fr] gap-y-1.5 text-[13px]">
            <dt className="text-muted">Owner</dt><dd>{emailOf(meta.profiles)}</dd>
            <dt className="text-muted">Type</dt><dd className="break-all">{meta.mime_type} (.{meta.ext})</dd>
            <dt className="text-muted">Size</dt><dd>{formatBytes(meta.size_bytes, 2)} ({meta.size_bytes.toLocaleString()} bytes)</dd>
            <dt className="text-muted">Uploaded</dt><dd>{formatDate(meta.created_at, true)}</dd>
            <dt className="text-muted">File id</dt><dd className="break-all font-mono text-xs">{meta.id}</dd>
          </dl>
        </div>
      )}
    </div>
  );
}

export default function AdminFilesPage() {
  return (
    <React.Suspense>
      <FilesInner />
    </React.Suspense>
  );
}

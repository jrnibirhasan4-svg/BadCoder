"use client";
import * as React from "react";
import Link from "next/link";
import { FolderClosed, FolderInput, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorNotice, PageHeader, Skeleton } from "@/components/ui/feedback";
import { Menu } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { MoveDialog, PromptDialog } from "@/components/dashboard/dialogs";
import { buildFolderOptions, FILES_CHANGED, notifyFilesChanged, type FolderRow } from "@/components/dashboard/folders";
import { api } from "@/lib/client";
import { formatDate } from "@/lib/utils";

type Dlg = { t: "new" } | { t: "rename"; f: FolderRow } | { t: "move"; f: FolderRow } | null;

export default function FoldersPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [folders, setFolders] = React.useState<FolderRow[] | null>(null);
  const [error, setError] = React.useState("");
  const [dlg, setDlg] = React.useState<Dlg>(null);

  const load = React.useCallback(() => {
    api<{ folders: FolderRow[] }>("/api/folders?parent=all")
      .then((r) => {
        setFolders(r.folders);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, []);
  React.useEffect(() => {
    load();
    window.addEventListener(FILES_CHANGED, load);
    return () => window.removeEventListener(FILES_CHANGED, load);
  }, [load]);

  const options = folders ? buildFolderOptions(folders) : [];

  async function remove(f: FolderRow) {
    const ok = await confirm({
      title: `Delete "${f.name}"?`,
      description: "Subfolders are deleted and every file inside is moved to the trash.",
      confirmLabel: "Delete folder",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/folders/${f.id}`, { method: "DELETE" });
      toast.success("Folder deleted");
      notifyFilesChanged();
    } catch (e) {
      toast.error("Could not delete folder", (e as Error).message);
    }
  }

  return (
    <div>
      <PageHeader
        title="My Folders"
        description="Every folder in your account, including nested ones."
        actions={
          <Button onClick={() => setDlg({ t: "new" })}>
            <FolderPlus className="h-4 w-4" /> New folder
          </Button>
        }
      />
      {error && <ErrorNotice message={error} onRetry={load} />}
      {!folders ? (
        <div className="card space-y-3 p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : folders.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={FolderClosed}
            title="No folders yet"
            description="Folders keep related files together."
            action={<Button onClick={() => setDlg({ t: "new" })}>Create a folder</Button>}
          />
        </div>
      ) : (
        <ul className="card divide-y divide-line">
          {options.map((o) => {
            const f = folders.find((x) => x.id === o.id)!;
            return (
              <li key={f.id} className="flex items-center gap-3.5 px-4 py-3 transition hover:bg-surface-2/60">
                <Link href={`/dashboard/files?folder=${f.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warning/15 text-warning">
                    <FolderClosed className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{f.name}</span>
                    <span className="block truncate text-xs text-muted">{o.label}</span>
                  </span>
                </Link>
                <span className="hidden text-sm text-muted sm:block">{formatDate(f.created_at)}</span>
                <Menu
                  items={[
                    { label: "Rename", icon: Pencil, onClick: () => setDlg({ t: "rename", f }) },
                    { label: "Move", icon: FolderInput, onClick: () => setDlg({ t: "move", f }) },
                    { label: "Delete", icon: Trash2, danger: true, divider: true, onClick: () => remove(f) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}

      <PromptDialog
        open={dlg?.t === "new"}
        onClose={() => setDlg(null)}
        title="New folder"
        label="Folder name"
        confirmLabel="Create"
        onSubmit={async (v) => {
          await api("/api/folders", { method: "POST", body: { name: v, parentId: null } });
          toast.success("Folder created");
          notifyFilesChanged();
        }}
      />
      <PromptDialog
        open={dlg?.t === "rename"}
        onClose={() => setDlg(null)}
        title="Rename folder"
        label="Folder name"
        initial={dlg?.t === "rename" ? dlg.f.name : ""}
        onSubmit={async (v) => {
          if (dlg?.t !== "rename") return;
          await api(`/api/folders/${dlg.f.id}`, { method: "PATCH", body: { name: v } });
          notifyFilesChanged();
        }}
      />
      <MoveDialog
        open={dlg?.t === "move"}
        onClose={() => setDlg(null)}
        title="Move folder"
        excludeFolderId={dlg?.t === "move" ? dlg.f.id : undefined}
        currentFolderId={dlg?.t === "move" ? dlg.f.parent_id : null}
        onSubmit={async (dest) => {
          if (dlg?.t !== "move") return;
          await api(`/api/folders/${dlg.f.id}`, { method: "PATCH", body: { parentId: dest } });
          toast.success("Moved");
          notifyFilesChanged();
        }}
      />
    </div>
  );
}

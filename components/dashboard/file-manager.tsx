"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronRight,
  Download,
  Eye,
  FolderClosed,
  FolderInput,
  FolderPlus,
  Home,
  LayoutGrid,
  List,
  Pencil,
  RotateCcw,
  Search,
  Share2,
  Star,
  Trash2,
  Upload,
  X,
  FolderOpen,
  Image as ImageIcon,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { EmptyState, ErrorNotice, PageHeader, Skeleton } from "@/components/ui/feedback";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { FileIcon } from "@/components/dashboard/file-icon";
import { PreviewModal } from "@/components/dashboard/preview-modal";
import { ShareDialog } from "@/components/dashboard/share-dialog";
import { MoveDialog, PromptDialog } from "@/components/dashboard/dialogs";
import { useUpload } from "@/components/dashboard/upload-modal";
import { downloadFile } from "@/components/dashboard/download";
import { FILES_CHANGED, notifyFilesChanged, type FolderRow } from "@/components/dashboard/folders";
import { api } from "@/lib/client";
import { cn, formatBytes, formatDate } from "@/lib/utils";

export interface FileRow {
  id: string;
  name: string;
  ext: string;
  size_bytes: number;
  folder_id: string | null;
  is_favorite: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type Scope = "files" | "kind" | "favorites" | "trash";

interface Props {
  title: string;
  description?: string;
  scope: Scope;
  kind?: "image" | "document";
}

type Dialog =
  | { t: "rename-file"; f: FileRow }
  | { t: "move-files"; ids: string[]; current: string | null }
  | { t: "share"; f: FileRow }
  | { t: "new-folder" }
  | { t: "rename-folder"; f: FolderRow }
  | { t: "move-folder"; f: FolderRow }
  | null;

const KIND_FILTERS = [
  { v: "", l: "All types" },
  { v: "document", l: "Documents" },
  { v: "image", l: "Images" },
  { v: "audio", l: "Audio" },
  { v: "archive", l: "Archives" },
];

export function FileManager({ title, description, scope, kind }: Props) {
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const upload = useUpload();

  const folderId = scope === "files" ? sp.get("folder") : null;

  const [files, setFiles] = React.useState<FileRow[]>([]);
  const [folders, setFolders] = React.useState<FolderRow[]>([]);
  const [path, setPath] = React.useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [view, setView] = React.useState<"grid" | "list">("list");
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [sort, setSort] = React.useState("created");
  const [dir, setDir] = React.useState<"asc" | "desc">("desc");
  const [typeFilter, setTypeFilter] = React.useState("");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [preview, setPreview] = React.useState<FileRow | null>(null);
  const [dialog, setDialog] = React.useState<Dialog>(null);
  const [dragging, setDragging] = React.useState(false);

  // remembered view mode (best effort)
  React.useEffect(() => {
    try {
      const v = localStorage.getItem("bc-view");
      if (v === "grid" || v === "list") setView(v);
    } catch {}
  }, []);
  const changeView = (v: "grid" | "list") => {
    setView(v);
    try {
      localStorage.setItem("bc-view", v);
    } catch {}
  };

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const searching = !!debounced || !!typeFilter;
  const showFolders = scope === "files" && !searching;

  // tell the upload modal which folder is open
  React.useEffect(() => {
    upload.setCurrentFolder(scope === "files" ? folderId : null);
  }, [upload, scope, folderId]);

  const load = React.useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      const qs = new URLSearchParams({ sort, dir });
      if (debounced) qs.set("q", debounced);
      if (scope === "files") qs.set("folder", searching ? "all" : folderId ?? "root");
      else qs.set("folder", "all");
      if (scope === "kind" && kind) qs.set("kind", kind);
      if (scope === "files" && typeFilter) qs.set("kind", typeFilter);
      if (scope === "favorites") qs.set("favorites", "1");
      if (scope === "trash") qs.set("trashed", "1");
      try {
        const [f, fo, p] = await Promise.all([
          api<{ files: FileRow[] }>(`/api/files?${qs}`),
          showFolders ? api<{ folders: FolderRow[] }>(`/api/folders?parent=${folderId ?? "root"}`) : Promise.resolve({ folders: [] }),
          showFolders && folderId ? api<{ path: { id: string; name: string }[] }>(`/api/folders/${folderId}`) : Promise.resolve({ path: [] }),
        ]);
        setFiles(f.files);
        setFolders(fo.folders);
        setPath(p.path);
        setSelected(new Set());
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [scope, kind, folderId, debounced, typeFilter, sort, dir, searching, showFolders],
  );

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    const on = () => load(true);
    window.addEventListener(FILES_CHANGED, on);
    return () => window.removeEventListener(FILES_CHANGED, on);
  }, [load]);

  // ---------- actions ----------
  const run = async (fn: () => Promise<unknown>, success?: string) => {
    try {
      await fn();
      if (success) toast.success(success);
      notifyFilesChanged();
    } catch (e) {
      toast.error("Action failed", (e as Error).message);
    }
  };
  const patchFile = (id: string, body: Record<string, unknown>) => api(`/api/files/${id}`, { method: "PATCH", body });
  const bulk = (action: string, ids: string[], extra: Record<string, unknown> = {}) =>
    api<{ deleted?: number; failed?: number }>("/api/files/bulk", { method: "POST", body: { action, ids, ...extra } });

  const trash = (ids: string[]) => run(() => bulk("trash", ids), ids.length > 1 ? `${ids.length} files moved to trash` : "Moved to trash");
  const restore = (ids: string[]) => run(() => bulk("restore", ids), "Restored");
  const removeForever = async (ids: string[]) => {
    const ok = await confirm({
      title: ids.length > 1 ? `Delete ${ids.length} files permanently?` : "Delete permanently?",
      description: "The files are removed from storage and cannot be recovered.",
      confirmLabel: "Delete permanently",
      destructive: true,
    });
    if (ok) await run(() => bulk("delete", ids), "Deleted permanently");
  };
  const emptyTrash = async () => {
    const ok = await confirm({
      title: "Empty trash?",
      description: `All ${files.length} files in the trash will be permanently deleted.`,
      confirmLabel: "Empty trash",
      destructive: true,
    });
    if (ok) await run(() => bulk("empty_trash", []), "Trash emptied");
  };
  const deleteFolder = async (f: FolderRow) => {
    const ok = await confirm({
      title: `Delete "${f.name}"?`,
      description: "Subfolders are deleted and every file inside is moved to the trash.",
      confirmLabel: "Delete folder",
      destructive: true,
    });
    if (ok) await run(() => api(`/api/folders/${f.id}`, { method: "DELETE" }), "Folder deleted");
  };

  const openFolder = (id: string | null) => router.push(id ? `/dashboard/files?folder=${id}` : "/dashboard/files");

  const fileMenu = (f: FileRow): MenuItem[] =>
    scope === "trash"
      ? [
          { label: "Restore", icon: RotateCcw, onClick: () => restore([f.id]) },
          { label: "Delete permanently", icon: Trash2, danger: true, divider: true, onClick: () => removeForever([f.id]) },
        ]
      : [
          { label: "Preview", icon: Eye, onClick: () => setPreview(f) },
          { label: "Download", icon: Download, onClick: () => run(() => downloadFile(f.id)) },
          { label: "Share", icon: Share2, onClick: () => setDialog({ t: "share", f }) },
          { label: "Rename", icon: Pencil, divider: true, onClick: () => setDialog({ t: "rename-file", f }) },
          { label: "Move", icon: FolderInput, onClick: () => setDialog({ t: "move-files", ids: [f.id], current: f.folder_id }) },
          {
            label: f.is_favorite ? "Remove favorite" : "Add to favorites",
            icon: Star,
            onClick: () => run(() => patchFile(f.id, { favorite: !f.is_favorite })),
          },
          { label: "Move to trash", icon: Trash2, danger: true, divider: true, onClick: () => trash([f.id]) },
        ];

  const folderMenu = (f: FolderRow): MenuItem[] => [
    { label: "Open", icon: FolderOpen, onClick: () => openFolder(f.id) },
    { label: "Rename", icon: Pencil, onClick: () => setDialog({ t: "rename-folder", f }) },
    { label: "Move", icon: FolderInput, onClick: () => setDialog({ t: "move-folder", f }) },
    { label: "Delete", icon: Trash2, danger: true, divider: true, onClick: () => deleteFolder(f) },
  ];

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allSelected = files.length > 0 && selected.size === files.length;
  const selIds = [...selected];

  const emptyCopy = {
    files: { icon: FolderOpen, title: searching ? "No matching files" : "This folder is empty", text: searching ? "Try a different search or filter." : "Upload files or create a folder to get started." },
    kind: { icon: kind === "image" ? ImageIcon : FileText, title: searching ? "No matching files" : `No ${kind === "image" ? "images" : "documents"} yet`, text: searching ? "Try a different search." : "Files you upload appear here automatically." },
    favorites: { icon: Star, title: "No favorites yet", text: "Star a file to keep it close at hand." },
    trash: { icon: Trash2, title: "Trash is empty", text: "Deleted files stay here until you remove them permanently." },
  }[scope];

  const isEmpty = !loading && !error && files.length === 0 && folders.length === 0;

  return (
    <div
      onDragOver={(e) => {
        if (scope === "trash" || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        setDragging(false);
        if (scope === "trash" || !e.dataTransfer.files.length) return;
        e.preventDefault();
        upload.open(Array.from(e.dataTransfer.files));
      }}
      className="relative min-h-[60vh]"
    >
      <PageHeader
        title={title}
        description={description}
        actions={
          scope === "trash" ? (
            <Button variant="outline" onClick={emptyTrash} disabled={!files.length}>
              <Trash2 className="h-4 w-4" /> Empty trash
            </Button>
          ) : (
            <>
              {scope === "files" && (
                <Button variant="outline" onClick={() => setDialog({ t: "new-folder" })}>
                  <FolderPlus className="h-4 w-4" /> New folder
                </Button>
              )}
              <Button onClick={() => upload.open()}>
                <Upload className="h-4 w-4" /> Upload
              </Button>
            </>
          )
        }
      />

      {scope === "files" && (
        <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm">
          <button onClick={() => openFolder(null)} className={cn("flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium hover:bg-surface-2", !folderId ? "text-fg" : "text-muted")}>
            <Home className="h-4 w-4" /> My Files
          </button>
          {path.map((p, i) => (
            <React.Fragment key={p.id}>
              <ChevronRight className="h-4 w-4 text-muted/60" />
              <button onClick={() => openFolder(p.id)} className={cn("rounded-lg px-2 py-1 font-medium hover:bg-surface-2", i === path.length - 1 ? "text-fg" : "text-muted")}>
                {p.name}
              </button>
            </React.Fragment>
          ))}
        </nav>
      )}

      {/* toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search files" aria-label="Search files" className="h-10 pl-10 pr-9" />
          {search && (
            <button onClick={() => setSearch("")} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {scope === "files" && (
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by type" className="h-10 w-auto">
            {KIND_FILTERS.map((k) => (
              <option key={k.v} value={k.v}>
                {k.l}
              </option>
            ))}
          </Select>
        )}
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by" className="h-10 w-auto">
          <option value="created">Date added</option>
          <option value="updated">Last modified</option>
          <option value="name">Name</option>
          <option value="size">Size</option>
        </Select>
        <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setDir((d) => (d === "asc" ? "desc" : "asc"))} aria-label={dir === "asc" ? "Ascending" : "Descending"}>
          {dir === "asc" ? <ArrowUpAZ className="h-4 w-4" /> : <ArrowDownAZ className="h-4 w-4" />}
        </Button>
        <div className="ml-auto flex rounded-xl border border-line bg-surface p-1" role="group" aria-label="View">
          {(
            [
              ["list", List, "List view"],
              ["grid", LayoutGrid, "Grid view"],
            ] as const
          ).map(([v, I, l]) => (
            <button
              key={v}
              onClick={() => changeView(v)}
              aria-label={l}
              aria-pressed={view === v}
              className={cn("grid h-8 w-8 place-items-center rounded-lg transition", view === v ? "bg-brand/12 text-brand" : "text-muted hover:text-fg")}
            >
              <I className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>

      {/* bulk bar */}
      {selected.size > 0 && (
        <div className="sticky top-16 z-20 mb-4 flex animate-fade-in flex-wrap items-center gap-2 rounded-xl border border-brand/30 bg-surface px-4 py-2.5 shadow-pop">
          <span className="mr-2 text-sm font-semibold">{selected.size} selected</span>
          {scope === "trash" ? (
            <>
              <Button size="sm" variant="outline" onClick={() => restore(selIds)}>
                <RotateCcw className="h-4 w-4" /> Restore
              </Button>
              <Button size="sm" variant="danger" onClick={() => removeForever(selIds)}>
                <Trash2 className="h-4 w-4" /> Delete permanently
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={() => setDialog({ t: "move-files", ids: selIds, current: null })}>
                <FolderInput className="h-4 w-4" /> Move
              </Button>
              <Button size="sm" variant="outline" onClick={() => run(() => bulk("favorite", selIds), "Added to favorites")}>
                <Star className="h-4 w-4" /> Favorite
              </Button>
              <Button size="sm" variant="outline" onClick={() => trash(selIds)}>
                <Trash2 className="h-4 w-4" /> Trash
              </Button>
            </>
          )}
          <button onClick={() => setSelected(new Set())} className="ml-auto text-sm font-medium text-muted hover:text-fg">
            Clear
          </button>
        </div>
      )}

      {error && <ErrorNotice message={error} onRetry={() => load()} />}

      {loading ? (
        <div className="card divide-y divide-line">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3.5">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/3" />
                <Skeleton className="h-3 w-1/5" />
              </div>
            </div>
          ))}
        </div>
      ) : isEmpty ? (
        <div className="card">
          <EmptyState
            icon={emptyCopy.icon}
            title={emptyCopy.title}
            description={emptyCopy.text}
            action={
              scope !== "trash" && !searching ? (
                <Button onClick={() => upload.open()}>
                  <Upload className="h-4 w-4" /> Upload files
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : view === "list" ? (
        <div className="card overflow-hidden">
          <div className="hidden items-center gap-4 border-b border-line bg-surface-2/50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted sm:flex">
            <input type="checkbox" aria-label="Select all" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(files.map((f) => f.id)))} className="h-4 w-4 accent-[rgb(var(--brand))]" />
            <span className="flex-1">Name</span>
            <span className="w-24">Size</span>
            <span className="w-32">{scope === "trash" ? "Deleted" : "Added"}</span>
            <span className="w-8" />
          </div>
          <ul className="divide-y divide-line">
            {folders.map((f) => (
              <li key={f.id} className="flex items-center gap-4 px-4 py-2.5 transition hover:bg-surface-2/60">
                <span className="hidden w-4 sm:block" />
                <button onClick={() => openFolder(f.id)} className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warning/15 text-warning">
                    <FolderClosed className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <span className="truncate text-sm font-semibold">{f.name}</span>
                </button>
                <span className="hidden w-24 text-sm text-muted sm:block">-</span>
                <span className="hidden w-32 text-sm text-muted sm:block">{formatDate(f.created_at)}</span>
                <Menu items={folderMenu(f)} />
              </li>
            ))}
            {files.map((f) => (
              <li key={f.id} className={cn("flex items-center gap-4 px-4 py-2.5 transition hover:bg-surface-2/60", selected.has(f.id) && "bg-brand/6")}>
                <input type="checkbox" aria-label={`Select ${f.name}`} checked={selected.has(f.id)} onChange={() => toggle(f.id)} className="h-4 w-4 accent-[rgb(var(--brand))]" />
                <button onClick={() => scope !== "trash" && setPreview(f)} className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
                  <FileIcon ext={f.ext} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold">{f.name}</span>
                      {f.is_favorite && <Star className="h-3.5 w-3.5 shrink-0 fill-warning text-warning" aria-label="Favorite" />}
                    </span>
                    <span className="block text-xs text-muted sm:hidden">{formatBytes(f.size_bytes)}</span>
                  </span>
                </button>
                <span className="hidden w-24 text-sm text-muted sm:block">{formatBytes(f.size_bytes)}</span>
                <span className="hidden w-32 text-sm text-muted sm:block">{formatDate(scope === "trash" ? f.deleted_at : f.created_at)}</span>
                <Menu items={fileMenu(f)} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {folders.map((f) => (
            <div key={f.id} className="card group relative p-4 transition hover:border-brand/40 hover:shadow-pop">
              <button onClick={() => openFolder(f.id)} className="block w-full text-left">
                <span className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-warning/15 text-warning">
                  <FolderClosed className="h-6 w-6" strokeWidth={1.8} />
                </span>
                <span className="block truncate pr-6 text-sm font-semibold">{f.name}</span>
                <span className="block text-xs text-muted">Folder</span>
              </button>
              <Menu items={folderMenu(f)} className="absolute right-2 top-2" />
            </div>
          ))}
          {files.map((f) => (
            <div key={f.id} className={cn("card group relative p-4 transition hover:border-brand/40 hover:shadow-pop", selected.has(f.id) && "border-brand ring-2 ring-brand/20")}>
              <input
                type="checkbox"
                aria-label={`Select ${f.name}`}
                checked={selected.has(f.id)}
                onChange={() => toggle(f.id)}
                className={cn("absolute left-3 top-3 z-10 h-4 w-4 accent-[rgb(var(--brand))]", !selected.has(f.id) && "opacity-0 focus:opacity-100 group-hover:opacity-100")}
              />
              <button onClick={() => scope !== "trash" && setPreview(f)} className="block w-full text-left">
                <FileIcon ext={f.ext} className="mb-4 h-12 w-12" iconClass="h-6 w-6" />
                <span className="flex items-center gap-1.5 pr-6">
                  <span className="truncate text-sm font-semibold">{f.name}</span>
                  {f.is_favorite && <Star className="h-3.5 w-3.5 shrink-0 fill-warning text-warning" aria-label="Favorite" />}
                </span>
                <span className="block text-xs text-muted">{formatBytes(f.size_bytes)}</span>
              </button>
              <Menu items={fileMenu(f)} className="absolute right-2 top-2" />
            </div>
          ))}
        </div>
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-brand/10 backdrop-blur-[2px]">
          <div className="rounded-2xl border-2 border-dashed border-brand bg-surface px-10 py-8 text-center shadow-pop">
            <Upload className="mx-auto mb-3 h-8 w-8 text-brand" />
            <p className="font-bold">Drop to upload</p>
          </div>
        </div>
      )}

      <PreviewModal file={preview} onClose={() => setPreview(null)} />

      {dialog?.t === "share" && (
        <ShareDialog open onClose={() => setDialog(null)} resourceType="file" resourceId={dialog.f.id} name={dialog.f.name} />
      )}
      <PromptDialog
        open={dialog?.t === "rename-file"}
        onClose={() => setDialog(null)}
        title="Rename file"
        label="File name"
        initial={dialog?.t === "rename-file" ? dialog.f.name : ""}
        onSubmit={async (v) => {
          if (dialog?.t !== "rename-file") return;
          await patchFile(dialog.f.id, { name: v });
          toast.success("Renamed");
          notifyFilesChanged();
        }}
      />
      <PromptDialog
        open={dialog?.t === "new-folder"}
        onClose={() => setDialog(null)}
        title="New folder"
        label="Folder name"
        confirmLabel="Create"
        onSubmit={async (v) => {
          await api("/api/folders", { method: "POST", body: { name: v, parentId: folderId } });
          toast.success("Folder created");
          notifyFilesChanged();
        }}
      />
      <PromptDialog
        open={dialog?.t === "rename-folder"}
        onClose={() => setDialog(null)}
        title="Rename folder"
        label="Folder name"
        initial={dialog?.t === "rename-folder" ? dialog.f.name : ""}
        onSubmit={async (v) => {
          if (dialog?.t !== "rename-folder") return;
          await api(`/api/folders/${dialog.f.id}`, { method: "PATCH", body: { name: v } });
          notifyFilesChanged();
        }}
      />
      <MoveDialog
        open={dialog?.t === "move-files"}
        onClose={() => setDialog(null)}
        title={dialog?.t === "move-files" && dialog.ids.length > 1 ? `Move ${dialog.ids.length} files` : "Move file"}
        currentFolderId={dialog?.t === "move-files" ? dialog.current : null}
        onSubmit={async (dest) => {
          if (dialog?.t !== "move-files") return;
          await bulk("move", dialog.ids, { folderId: dest });
          toast.success("Moved");
          notifyFilesChanged();
        }}
      />
      <MoveDialog
        open={dialog?.t === "move-folder"}
        onClose={() => setDialog(null)}
        title="Move folder"
        excludeFolderId={dialog?.t === "move-folder" ? dialog.f.id : undefined}
        currentFolderId={dialog?.t === "move-folder" ? dialog.f.parent_id : null}
        onSubmit={async (dest) => {
          if (dialog?.t !== "move-folder") return;
          await api(`/api/folders/${dialog.f.id}`, { method: "PATCH", body: { parentId: dest } });
          toast.success("Moved");
          notifyFilesChanged();
        }}
      />
    </div>
  );
}

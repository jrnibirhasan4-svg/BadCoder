"use client";
import * as React from "react";
import { AlertCircle, Check, CloudUpload, Loader2, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Select, Label } from "@/components/ui/field";
import { ProgressBar } from "@/components/ui/feedback";
import { FileIcon } from "@/components/dashboard/file-icon";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";
import { ALLOWED_EXTENSIONS_HARD, MAX_FILE_BYTES_HARD, extOf, validateFileMeta } from "@/lib/file-types";
import { uploadFile, isCancelled, type UploadHandle, type UploadPhase } from "@/lib/upload";
import { cn, formatBytes } from "@/lib/utils";
import { buildFolderOptions, notifyFilesChanged, type FolderRow } from "@/components/dashboard/folders";

type Status = "queued" | "uploading" | "done" | "error" | "cancelled";
interface Item {
  id: number;
  file: File;
  status: Status;
  progress: number;
  phase: UploadPhase;
  error?: string;
  folderId: string | null;
}

interface UploadCtx {
  open: (files?: File[]) => void;
  /** Pages tell the modal which folder is currently open. */
  setCurrentFolder: (id: string | null) => void;
}
const Ctx = React.createContext<UploadCtx | null>(null);
export const useUpload = () => {
  const c = React.useContext(Ctx);
  if (!c) throw new Error("useUpload must be used inside <UploadProvider>");
  return c;
};

const MAX_PARALLEL = 2;

export function UploadProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [isOpen, setIsOpen] = React.useState(false);
  const [items, setItems] = React.useState<Item[]>([]);
  const [dragging, setDragging] = React.useState(false);
  const [folders, setFolders] = React.useState<FolderRow[]>([]);
  const [target, setTarget] = React.useState<string | null>(null);
  const [limits, setLimits] = React.useState<{ maxBytes: number; exts: string[] }>({
    maxBytes: MAX_FILE_BYTES_HARD,
    exts: [...ALLOWED_EXTENSIONS_HARD],
  });
  const handles = React.useRef(new Map<number, UploadHandle>());
  const nextId = React.useRef(1);
  const currentFolder = React.useRef<string | null>(null);
  const targetRef = React.useRef<string | null>(null);
  targetRef.current = target;
  const inputRef = React.useRef<HTMLInputElement>(null);

  const update = React.useCallback((id: number, patch: Partial<Item>) => {
    setItems((l) => l.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }, []);

  // load limits + folders whenever the modal opens
  React.useEffect(() => {
    if (!isOpen) return;
    api<{ maxUploadBytes: number; allowedExtensions: string[] }>("/api/config")
      .then((c) => setLimits({ maxBytes: c.maxUploadBytes, exts: c.allowedExtensions }))
      .catch(() => {});
    api<{ folders: FolderRow[] }>("/api/folders?parent=all")
      .then((r) => setFolders(r.folders))
      .catch(() => {});
  }, [isOpen]);

  const startItem = React.useCallback(
    (item: Item) => {
      update(item.id, { status: "uploading", progress: 0, phase: "preparing" });
      const h = uploadFile(item.file, item.folderId, (p, phase) => update(item.id, { progress: p, phase }));
      handles.current.set(item.id, h);
      h.promise
        .then(() => {
          update(item.id, { status: "done", progress: 100 });
          notifyFilesChanged();
        })
        .catch((e: unknown) => {
          const message = e instanceof Error ? e.message : String(e);
          if (isCancelled(e)) update(item.id, { status: "cancelled" });
          else {
            update(item.id, { status: "error", error: message });
            toast.error(`Could not upload ${item.file.name}`, message);
          }
        })
        .finally(() => handles.current.delete(item.id));
    },
    [update, toast],
  );

  // simple scheduler: keep MAX_PARALLEL uploads running
  React.useEffect(() => {
    const running = items.filter((i) => i.status === "uploading").length;
    const queued = items.filter((i) => i.status === "queued");
    queued.slice(0, Math.max(0, MAX_PARALLEL - running)).forEach(startItem);
  }, [items, startItem]);

  const addFiles = React.useCallback(
    (files: File[]) => {
      const added: Item[] = files.map((file) => {
        const v = validateFileMeta(file.name, file.type, file.size, { maxBytes: limits.maxBytes, allowedExtensions: limits.exts });
        return {
          id: nextId.current++,
          file,
          status: v.ok ? "queued" : "error",
          progress: 0,
          phase: "preparing",
          error: v.ok ? undefined : v.error,
          folderId: targetRef.current,
        } as Item;
      });
      setItems((l) => [...l, ...added]);
    },
    [limits],
  );

  const ctx = React.useMemo<UploadCtx>(
    () => ({
      open: (files) => {
        setTarget(currentFolder.current);
        setIsOpen(true);
        if (files?.length) setTimeout(() => addFiles(files), 0);
      },
      setCurrentFolder: (id) => {
        currentFolder.current = id;
      },
    }),
    [addFiles],
  );

  const active = items.some((i) => i.status === "uploading" || i.status === "queued");
  const done = items.filter((i) => i.status === "done").length;

  const close = () => {
    if (active) return;
    setIsOpen(false);
    setItems([]);
  };
  const cancelAll = () => {
    setItems((l) => l.map((i) => (i.status === "queued" ? { ...i, status: "cancelled" } : i)));
    handles.current.forEach((h) => h.cancel());
  };
  const cancelOne = (id: number) => {
    const h = handles.current.get(id);
    if (h) h.cancel();
    else update(id, { status: "cancelled" });
  };

  const options = buildFolderOptions(folders);
  const accept = limits.exts.map((e) => `.${e}`).join(",");

  return (
    <Ctx.Provider value={ctx}>
      {children}
      <Modal
        open={isOpen}
        onClose={close}
        title="Upload files"
        description={`Up to ${formatBytes(limits.maxBytes, 0)} per file. Video is not supported.`}
        size="lg"
        locked={active}
        footer={
          active ? (
            <Button variant="outline" onClick={cancelAll}>
              Cancel all
            </Button>
          ) : (
            <Button onClick={close}>{done ? "Done" : "Close"}</Button>
          )
        }
      >
        <div className="mb-4">
          <Label htmlFor="dest">Upload to</Label>
          <Select id="dest" value={target ?? ""} onChange={(e) => setTarget(e.target.value || null)} disabled={active}>
            <option value="">My Files (top level)</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(Array.from(e.dataTransfer.files));
          }}
          className={cn(
            "flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition",
            dragging ? "border-brand bg-brand/8" : "border-line bg-surface-2/40",
          )}
        >
          <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl brand-gradient shadow-glow">
            <CloudUpload className="h-7 w-7 text-white" strokeWidth={1.8} />
          </div>
          <p className="text-[15px] font-semibold">Drag and drop files here</p>
          <p className="mt-1 text-sm text-muted">or</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => inputRef.current?.click()}>
            Choose files
          </Button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={accept}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              addFiles(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <p className="mt-5 max-w-md text-xs text-muted">
            {limits.exts.map((e) => e.toUpperCase()).join(", ")}
          </p>
        </div>

        {items.length > 0 && (
          <ul className="mt-5 space-y-2.5" aria-label="Upload queue">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
                <FileIcon ext={extOf(i.file.name)} className="h-9 w-9" iconClass="h-[18px] w-[18px]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-sm font-semibold">{i.file.name}</p>
                    <span className="shrink-0 text-xs text-muted">{formatBytes(i.file.size)}</span>
                  </div>
                  {i.status === "uploading" && (
                    <>
                      <ProgressBar value={i.progress} className="mt-2 h-1.5" />
                      <p className="mt-1 text-xs text-muted">
                        {i.phase === "preparing" ? "Preparing" : i.phase === "finishing" ? "Verifying" : `${Math.round(i.progress)}%`}
                      </p>
                    </>
                  )}
                  {i.status === "queued" && <p className="mt-1 text-xs text-muted">Waiting</p>}
                  {i.status === "done" && <p className="mt-1 text-xs text-success">Uploaded</p>}
                  {i.status === "cancelled" && <p className="mt-1 text-xs text-muted">Cancelled</p>}
                  {i.status === "error" && <p className="mt-1 text-xs text-danger">{i.error}</p>}
                </div>
                {i.status === "uploading" || i.status === "queued" ? (
                  <button onClick={() => cancelOne(i.id)} aria-label={`Cancel ${i.file.name}`} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg">
                    {i.status === "uploading" && i.phase === "preparing" ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                  </button>
                ) : i.status === "done" ? (
                  <Check className="h-5 w-5 text-success" aria-hidden />
                ) : (
                  <AlertCircle className={cn("h-5 w-5", i.status === "error" ? "text-danger" : "text-muted")} aria-hidden />
                )}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </Ctx.Provider>
  );
}

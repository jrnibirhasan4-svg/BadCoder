"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Select, Label } from "@/components/ui/field";
import { api } from "@/lib/client";
import { buildFolderOptions, descendantIds, type FolderRow } from "@/components/dashboard/folders";

/** Single-field dialog (rename, new folder, new text title). */
export function PromptDialog({
  open,
  onClose,
  title,
  label,
  initial = "",
  confirmLabel = "Save",
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  label: string;
  initial?: string;
  confirmLabel?: string;
  onSubmit: (value: string) => Promise<void>;
}) {
  const [value, setValue] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setValue(initial);
      setError("");
    }
  }, [open, initial]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) return setError("Enter a name");
    setBusy(true);
    setError("");
    try {
      await onSubmit(value.trim());
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      locked={busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="prompt-form" loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id="prompt-form" onSubmit={submit}>
        <Label htmlFor="prompt-input">{label}</Label>
        <Input id="prompt-input" value={value} onChange={(e) => setValue(e.target.value)} maxLength={200} autoComplete="off" />
        {error && (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

/** Pick a destination folder (or top level). `excludeFolderId` hides a folder and its subtree. */
export function MoveDialog({
  open,
  onClose,
  title = "Move to",
  excludeFolderId,
  currentFolderId,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  excludeFolderId?: string;
  currentFolderId?: string | null;
  onSubmit: (folderId: string | null) => Promise<void>;
}) {
  const [folders, setFolders] = React.useState<FolderRow[]>([]);
  const [dest, setDest] = React.useState<string>("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setDest(currentFolderId ?? "");
    setError("");
    api<{ folders: FolderRow[] }>("/api/folders?parent=all")
      .then((r) => setFolders(r.folders))
      .catch((e) => setError(e.message));
  }, [open, currentFolderId]);

  const options = buildFolderOptions(folders, excludeFolderId ? descendantIds(folders, excludeFolderId) : undefined);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await onSubmit(dest || null);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      locked={busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy}>
            Move here
          </Button>
        </>
      }
    >
      <Label htmlFor="move-dest">Destination</Label>
      <Select id="move-dest" value={dest} onChange={(e) => setDest(e.target.value)}>
        <option value="">My Files (top level)</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </Select>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}

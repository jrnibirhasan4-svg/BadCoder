"use client";
import * as React from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/client";
import { formatDate } from "@/lib/utils";

interface TextDoc {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
  profiles?: { email: string } | { email: string }[] | null;
}

/** Opens one user's text. Every open is written to admin_activity_logs by the API. */
export function TextViewer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [doc, setDoc] = React.useState<TextDoc | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    setDoc(null);
    setError("");
    if (!id) return;
    api<{ text: TextDoc }>(`/api/admin/texts/${id}`)
      .then((r) => setDoc(r.text))
      .catch((e) => setError(e.message));
  }, [id]);

  const owner = Array.isArray(doc?.profiles) ? doc?.profiles?.[0]?.email : doc?.profiles?.email;
  return (
    <Modal open={!!id} onClose={onClose} title={doc?.title ?? "Text"} description={doc ? `${owner ?? "Unknown owner"} · updated ${formatDate(doc.updated_at, true)}` : undefined} size="lg">
      <p className="mb-4 flex items-center gap-2 rounded-lg bg-warning/12 px-3 py-2 text-xs font-medium text-warning">
        <ShieldAlert className="h-4 w-4 shrink-0" /> Viewing private content. This access is recorded in the admin activity log.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-danger">{error}</p>
      ) : !doc ? (
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted" aria-label="Loading" />
      ) : (
        <pre className="scroll-thin max-h-[55vh] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-surface-2/50 p-5 text-[14px] leading-relaxed">{doc.content || "(empty)"}</pre>
      )}
    </Modal>
  );
}

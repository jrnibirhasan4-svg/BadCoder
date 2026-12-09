"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, ExternalLink, Pencil, Plus, Search, Share2, Trash2, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState, ErrorNotice, PageHeader, Skeleton } from "@/components/ui/feedback";
import { Menu } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { PromptDialog } from "@/components/dashboard/dialogs";
import { ShareDialog, copyText } from "@/components/dashboard/share-dialog";
import { api } from "@/lib/client";
import { timeAgo } from "@/lib/utils";

interface TextRow {
  id: string;
  title: string;
  preview: string;
  length: number;
  updated_at: string;
}

export default function TextStoragePage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [texts, setTexts] = React.useState<TextRow[] | null>(null);
  const [error, setError] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [q, setQ] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [rename, setRename] = React.useState<TextRow | null>(null);
  const [share, setShare] = React.useState<TextRow | null>(null);

  React.useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const load = React.useCallback(() => {
    api<{ texts: TextRow[] }>(`/api/texts${q ? `?q=${encodeURIComponent(q)}` : ""}`)
      .then((r) => {
        setTexts(r.texts);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, [q]);
  React.useEffect(load, [load]);

  async function create() {
    setCreating(true);
    try {
      const r = await api<{ text: { id: string } }>("/api/texts", { method: "POST", body: { title: "Untitled", content: "" } });
      router.push(`/dashboard/text/${r.text.id}`);
    } catch (e) {
      toast.error("Could not create text", (e as Error).message);
      setCreating(false);
    }
  }

  async function copyContent(t: TextRow) {
    try {
      const r = await api<{ text: { content: string } }>(`/api/texts/${t.id}`);
      if (await copyText(r.text.content)) toast.success("Copied to clipboard");
      else toast.error("Copy failed");
    } catch (e) {
      toast.error("Could not copy", (e as Error).message);
    }
  }

  async function remove(t: TextRow) {
    const ok = await confirm({
      title: `Delete "${t.title}"?`,
      description: "The text and any links to it are removed permanently.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/texts/${t.id}`, { method: "DELETE" });
      toast.success("Text deleted");
      load();
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  }

  return (
    <div>
      <PageHeader
        title="Text Storage"
        description="Notes, snippets and drafts. Every text has its own identifier and can be shared."
        actions={
          <Button onClick={create} loading={creating}>
            <Plus className="h-4 w-4" /> New text
          </Button>
        }
      />
      <div className="relative mb-5 max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search titles and content" aria-label="Search texts" className="h-10 pl-10" />
      </div>
      {error && <ErrorNotice message={error} onRetry={load} />}

      {!texts ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : texts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Type}
            title={q ? "No matching texts" : "No texts yet"}
            description={q ? "Try different words." : "Create your first text. It saves automatically as you type."}
            action={!q ? <Button onClick={create} loading={creating}>New text</Button> : undefined}
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {texts.map((t) => (
            <div key={t.id} className="card group relative p-5 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-pop">
              <Link href={`/dashboard/text/${t.id}`} className="block">
                <h3 className="truncate pr-8 text-[15px] font-bold">{t.title}</h3>
                <p className="mt-2 line-clamp-3 min-h-[3.75rem] whitespace-pre-line text-sm text-muted">{t.preview || "Empty"}</p>
                <p className="mt-4 text-xs text-muted">
                  Edited {timeAgo(t.updated_at)} &middot; {t.length.toLocaleString()} characters
                </p>
              </Link>
              <Menu
                className="absolute right-3 top-3"
                items={[
                  { label: "Open", icon: ExternalLink, onClick: () => router.push(`/dashboard/text/${t.id}`) },
                  { label: "Rename", icon: Pencil, onClick: () => setRename(t) },
                  { label: "Copy content", icon: Copy, onClick: () => copyContent(t) },
                  { label: "Share", icon: Share2, onClick: () => setShare(t) },
                  { label: "Delete", icon: Trash2, danger: true, divider: true, onClick: () => remove(t) },
                ]}
              />
            </div>
          ))}
        </div>
      )}

      <PromptDialog
        open={!!rename}
        onClose={() => setRename(null)}
        title="Rename text"
        label="Title"
        initial={rename?.title ?? ""}
        onSubmit={async (v) => {
          if (!rename) return;
          await api(`/api/texts/${rename.id}`, { method: "PATCH", body: { title: v } });
          load();
        }}
      />
      {share && <ShareDialog open onClose={() => setShare(null)} resourceType="text" resourceId={share.id} name={share.title} />}
    </div>
  );
}

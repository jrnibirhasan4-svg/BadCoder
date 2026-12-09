"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, Loader2, Save, Share2, Trash2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton, ErrorNotice } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { ShareDialog, copyText } from "@/components/dashboard/share-dialog";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

type Save = "saved" | "dirty" | "saving" | "error";

export default function TextEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();

  const [loaded, setLoaded] = React.useState(false);
  const [loadError, setLoadError] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [status, setStatus] = React.useState<Save>("saved");
  const [share, setShare] = React.useState(false);

  // Latest values for the save function without re-creating timers.
  const latest = React.useRef({ title: "", content: "" });
  const savedSnapshot = React.useRef({ title: "", content: "" });
  const saving = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    api<{ text: { title: string; content: string } }>(`/api/texts/${id}`)
      .then(({ text }) => {
        setTitle(text.title);
        setContent(text.content);
        latest.current = { title: text.title, content: text.content };
        savedSnapshot.current = { title: text.title, content: text.content };
        setLoaded(true);
      })
      .catch((e) => setLoadError(e.message));
  }, [id]);

  const save = React.useCallback(async () => {
    if (saving.current) return;
    const snap = { ...latest.current };
    if (snap.title === savedSnapshot.current.title && snap.content === savedSnapshot.current.content) {
      setStatus("saved");
      return;
    }
    saving.current = true;
    setStatus("saving");
    try {
      await api(`/api/texts/${id}`, {
        method: "PATCH",
        body: { title: snap.title.trim() || "Untitled", content: snap.content },
      });
      savedSnapshot.current = snap;
      // edits made while the request was in flight keep the dirty state
      const dirty = latest.current.title !== snap.title || latest.current.content !== snap.content;
      setStatus(dirty ? "dirty" : "saved");
      if (dirty) schedule();
    } catch {
      setStatus("error");
    } finally {
      saving.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const schedule = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 1200); // auto-save 1.2 s after the last keystroke
  }, [save]);

  const onChange = (t: string, c: string) => {
    latest.current = { title: t, content: c };
    setStatus("dirty");
    schedule();
  };

  // Ctrl/Cmd+S and unsaved-changes guard
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        save();
      }
    };
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (status === "dirty" || status === "saving" || status === "error") e.preventDefault();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [save, status]);

  // flush on unmount
  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function remove() {
    const ok = await confirm({
      title: "Delete this text?",
      description: "The text and any links to it are removed permanently.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/texts/${id}`, { method: "DELETE" });
      router.replace("/dashboard/text");
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  }

  if (loadError) return <ErrorNotice message={loadError} />;
  if (!loaded)
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-[60vh]" />
      </div>
    );

  const statusUi = {
    saved: { icon: Check, text: "Saved", cls: "text-success" },
    dirty: { icon: Loader2, text: "Unsaved changes", cls: "text-muted" },
    saving: { icon: Loader2, text: "Saving", cls: "text-muted" },
    error: { icon: AlertCircle, text: "Not saved. Retrying on next edit", cls: "text-danger" },
  }[status];

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Link href="/dashboard/text" className="mr-auto inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" /> All texts
        </Link>
        <span role="status" className={cn("flex items-center gap-1.5 text-[13px] font-medium", statusUi.cls)}>
          <statusUi.icon className={cn("h-4 w-4", status === "saving" && "animate-spin")} /> {statusUi.text}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => ((await copyText(content)) ? toast.success("Copied to clipboard") : toast.error("Copy failed"))}
        >
          <Copy className="h-4 w-4" /> Copy
        </Button>
        <Button variant="outline" size="sm" onClick={() => setShare(true)}>
          <Share2 className="h-4 w-4" /> Share
        </Button>
        <Button size="sm" onClick={() => { if (timer.current) clearTimeout(timer.current); save(); }} disabled={status === "saved" || status === "saving"}>
          <Save className="h-4 w-4" /> Save
        </Button>
        <Button variant="ghost" size="icon" onClick={remove} aria-label="Delete text" className="text-muted hover:text-danger">
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <input
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          onChange(e.target.value, content);
        }}
        maxLength={200}
        placeholder="Untitled"
        aria-label="Title"
        className="w-full bg-transparent font-display text-3xl font-extrabold tracking-tight outline-none placeholder:text-muted/50"
      />
      <textarea
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          onChange(title, e.target.value);
        }}
        maxLength={1_000_000}
        placeholder="Start writing"
        aria-label="Content"
        spellCheck
        className="mt-5 min-h-[62vh] w-full resize-y rounded-2xl border border-line bg-surface p-6 text-[15px] leading-7 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10"
      />
      <p className="mt-2 text-right text-xs text-muted">{content.length.toLocaleString()} / 1,000,000 characters</p>
      <ShareDialog open={share} onClose={() => setShare(false)} resourceType="text" resourceId={id} name={title || "Untitled"} />
    </div>
  );
}

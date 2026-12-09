"use client";
import * as React from "react";
import { Eye, FileText, Globe, Link2Off, Lock, Share2, Type } from "lucide-react";
import { Badge, EmptyState, ErrorNotice, PageHeader, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/modal";
import { CopyButton } from "@/components/dashboard/share-dialog";
import { api } from "@/lib/client";
import { cn, formatDate, siteUrl } from "@/lib/utils";

interface Row {
  id: string;
  token: string;
  slug: string;
  resource_type: "file" | "text";
  mode: "public" | "private";
  allow_download: boolean;
  expires_at: string | null;
  revoked_at: string | null;
  view_count: number;
  download_count: number;
  created_at: string;
  files: { name: string } | null;
  texts: { title: string } | null;
}

function status(r: Row): { label: string; tone: "success" | "neutral" | "danger" } {
  if (r.revoked_at) return { label: "Revoked", tone: "danger" };
  if (r.expires_at && new Date(r.expires_at).getTime() <= Date.now()) return { label: "Expired", tone: "neutral" };
  return { label: "Active", tone: "success" };
}

export default function SharedPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [error, setError] = React.useState("");
  const [showAll, setShowAll] = React.useState(false);

  const load = React.useCallback(() => {
    api<{ shares: Row[] }>("/api/shares")
      .then((r) => {
        setRows(r.shares);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, []);
  React.useEffect(load, [load]);

  async function revoke(r: Row) {
    const ok = await confirm({
      title: "Revoke this link?",
      description: "Anyone using it will immediately lose access. This cannot be undone.",
      confirmLabel: "Revoke link",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/api/shares/${r.id}`, { method: "DELETE" });
      toast.success("Link revoked");
      load();
    } catch (e) {
      toast.error("Could not revoke", (e as Error).message);
    }
  }

  const visible = (rows ?? []).filter((r) => showAll || status(r).label === "Active");

  return (
    <div>
      <PageHeader
        title="Shared"
        description="Links you have created. Share a file from My Files, or a note from Text Storage."
        actions={
          <Button variant="outline" size="sm" onClick={() => setShowAll((s) => !s)}>
            {showAll ? "Show active only" : "Show expired and revoked"}
          </Button>
        }
      />
      {error && <ErrorNotice message={error} onRetry={load} />}
      {!rows ? (
        <div className="card space-y-3 p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="card">
          <EmptyState icon={Share2} title="No shared links" description="Create a link from the menu on any file or text." />
        </div>
      ) : (
        <ul className="card divide-y divide-line">
          {visible.map((r) => {
            const st = status(r);
            const name = r.resource_type === "file" ? r.files?.name : r.texts?.title;
            const url = `${siteUrl()}/s/${r.slug}`;
            return (
              <li key={r.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4", st.label !== "Active" && "opacity-70")}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                  {r.resource_type === "file" ? <FileText className="h-5 w-5" /> : <Type className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate text-sm font-semibold">{name ?? "Deleted item"}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <span className="inline-flex items-center gap-1">
                      {r.mode === "private" ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                      {r.mode === "private" ? "Password" : "Public"}
                    </span>
                    <span>{r.expires_at ? `Expires ${formatDate(r.expires_at, true)}` : "No expiry"}</span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" /> {r.view_count} views
                      {r.resource_type === "file" && ` / ${r.download_count} downloads`}
                    </span>
                  </div>
                </div>
                {st.label === "Active" && (
                  <div className="flex items-center gap-2">
                    <CopyButton text={url} label="Copy link" />
                    <Button variant="ghost" size="icon" onClick={() => revoke(r)} aria-label="Revoke link" className="text-muted hover:bg-danger/10 hover:text-danger">
                      <Link2Off className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

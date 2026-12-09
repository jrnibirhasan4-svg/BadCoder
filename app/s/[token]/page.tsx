"use client";
import * as React from "react";
import Link from "next/link";
import { Download, Flag, Link2Off, Lock, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, PasswordInput, Select, Textarea, Label } from "@/components/ui/field";
import { ErrorNotice, Skeleton } from "@/components/ui/feedback";
import { Modal } from "@/components/ui/modal";
import { FileIcon } from "@/components/dashboard/file-icon";
import { CopyButton } from "@/components/dashboard/share-dialog";
import { useToast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/client";
import { formatBytes, formatDate } from "@/lib/utils";

type Meta =
  | { requiresPassword: true }
  | {
      requiresPassword: false;
      type: "file";
      allowDownload: boolean;
      expiresAt: string | null;
      file: { name: string; ext: string; size: number; createdAt: string; preview: "image" | "pdf" | "audio" | "text" | null };
    }
  | {
      requiresPassword: false;
      type: "text";
      allowDownload: boolean;
      expiresAt: string | null;
      text: { title: string; content: string; updatedAt: string };
    };

const REASONS = ["Malware or harmful content", "Copyright infringement", "Illegal content", "Spam or abuse", "Other"];

export default function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = React.use(params);
  const toast = useToast();
  const [meta, setMeta] = React.useState<Meta | null>(null);
  const [gone, setGone] = React.useState(false);
  const [error, setError] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [pwError, setPwError] = React.useState("");
  const [reportOpen, setReportOpen] = React.useState(false);
  const [reason, setReason] = React.useState(REASONS[0]);
  const [details, setDetails] = React.useState("");

  const load = React.useCallback(() => {
    api<Meta>(`/api/s/${token}`)
      .then(setMeta)
      .catch((e: ApiError) => (e.status === 404 ? setGone(true) : setError(e.message)));
  }, [token]);
  React.useEffect(load, [load]);

  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setPwError("");
    try {
      await api(`/api/s/${token}/access`, { method: "POST", body: { password } });
      setPassword("");
      load();
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function report() {
    setBusy(true);
    try {
      const r = await api<{ message: string }>(`/api/s/${token}/report`, { method: "POST", body: { reason, details: details || undefined } });
      toast.success(r.message);
      setReportOpen(false);
      setDetails("");
    } catch (err) {
      toast.error("Could not send report", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const inlineUrl = `/api/s/${token}/download?inline=1`;
  const downloadUrl = `/api/s/${token}/download`;

  return (
    <div className="min-h-screen bg-bg">
      <header className="flex h-16 items-center justify-between border-b border-line bg-surface px-5 sm:px-8">
        <Link href="/" aria-label="BAD CODER home">
          <Logo size={28} />
        </Link>
        <ThemeToggle />
      </header>

      <main className="mx-auto max-w-3xl px-5 py-12">
        {error ? (
          <ErrorNotice message={error} onRetry={load} />
        ) : gone ? (
          <div className="card mx-auto max-w-md p-10 text-center">
            <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-surface-2">
              <Link2Off className="h-6 w-6 text-muted" />
            </div>
            <h1 className="text-xl font-extrabold">Link unavailable</h1>
            <p className="mt-2 text-sm text-muted">This link may have expired or been revoked by its owner.</p>
            <Link href="/" className={buttonClass("outline", "md", "mt-6")}>
              Go to BAD CODER
            </Link>
          </div>
        ) : !meta ? (
          <div className="card space-y-4 p-8">
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-48" />
          </div>
        ) : meta.requiresPassword ? (
          <form onSubmit={unlock} className="card mx-auto max-w-md p-8">
            <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-brand/10">
              <Lock className="h-6 w-6 text-brand" />
            </div>
            <h1 className="text-xl font-extrabold">Password required</h1>
            <p className="mt-1.5 text-sm text-muted">The owner protected this link with a password.</p>
            <div className="mt-6 space-y-4">
              <Field label="Password" id="pw" error={pwError}>
                <PasswordInput id="pw" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" required data-autofocus />
              </Field>
              <Button type="submit" className="w-full" loading={busy}>
                Unlock
              </Button>
            </div>
          </form>
        ) : meta.type === "file" ? (
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-4 border-b border-line p-6">
              <FileIcon ext={meta.file.ext} className="h-14 w-14" iconClass="h-7 w-7" />
              <div className="min-w-0 flex-1">
                <h1 className="break-words text-lg font-extrabold">{meta.file.name}</h1>
                <p className="mt-0.5 text-sm text-muted">
                  {formatBytes(meta.file.size)} &middot; shared {formatDate(meta.file.createdAt)}
                  {meta.expiresAt && ` · expires ${formatDate(meta.expiresAt, true)}`}
                </p>
              </div>
              {meta.allowDownload ? (
                <a href={downloadUrl} className={buttonClass("primary", "md")}>
                  <Download className="h-4 w-4" /> Download
                </a>
              ) : (
                <span className="rounded-xl bg-surface-2 px-3.5 py-2 text-[13px] font-medium text-muted">Download disabled by owner</span>
              )}
            </div>
            {meta.file.preview && meta.file.preview !== "text" && (
              <div className="grid place-items-center bg-surface-2/40 p-6">
                {meta.file.preview === "image" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={inlineUrl} alt={meta.file.name} className="max-h-[70vh] max-w-full rounded-lg object-contain" />
                )}
                {meta.file.preview === "pdf" && <iframe src={inlineUrl} title={meta.file.name} className="h-[70vh] w-full rounded-lg border border-line bg-surface" />}
                {meta.file.preview === "audio" && <audio src={inlineUrl} controls className="w-full" />}
              </div>
            )}
          </div>
        ) : (
          <article className="card p-6 sm:p-10">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl font-extrabold">{meta.text.title}</h1>
                <p className="mt-1 text-sm text-muted">
                  Updated {formatDate(meta.text.updatedAt, true)}
                  {meta.expiresAt && ` · expires ${formatDate(meta.expiresAt, true)}`}
                </p>
              </div>
              <CopyButton text={meta.text.content} label="Copy text" />
            </div>
            <div className="whitespace-pre-wrap break-words text-[15px] leading-7">{meta.text.content}</div>
          </article>
        )}

        {!gone && !error && meta && (
          <div className="mt-6 flex items-center justify-between text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" /> Shared securely with BAD CODER
            </span>
            <button onClick={() => setReportOpen(true)} className="inline-flex items-center gap-1.5 font-medium hover:text-fg">
              <Flag className="h-3.5 w-3.5" /> Report
            </button>
          </div>
        )}
      </main>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report this link"
        size="sm"
        locked={busy}
        footer={
          <>
            <Button variant="ghost" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={report} loading={busy}>
              Send report
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="r-reason">Reason</Label>
            <Select id="r-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="r-details" hint="optional">
              Details
            </Label>
            <Textarea id="r-details" rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
          </div>
        </div>
      </Modal>
    </div>
  );
}

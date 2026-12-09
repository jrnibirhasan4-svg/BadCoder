"use client";
import * as React from "react";
import { Download, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { FileIcon } from "@/components/dashboard/file-icon";
import { api } from "@/lib/client";
import { formatBytes } from "@/lib/utils";
import { downloadFile } from "@/components/dashboard/download";

interface PreviewFile {
  id: string;
  name: string;
  ext: string;
  size_bytes: number;
}
type Data =
  | { kind: "image" | "pdf" | "audio"; url: string }
  | { kind: "text"; text: string; truncated: boolean }
  | { kind: "none" };

export function PreviewModal({ file, onClose }: { file: PreviewFile | null; onClose: () => void }) {
  const [data, setData] = React.useState<Data | null>(null);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    setData(null);
    setError("");
    if (!file) return;
    let alive = true;
    api(`/api/files/${file.id}/url?mode=preview`)
      .then((d) => alive && setData(d))
      .catch((e) => {
        if (!alive) return;
        if (e.status === 415) setData({ kind: "none" });
        else setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [file]);

  return (
    <Modal
      open={!!file}
      onClose={onClose}
      title={file?.name}
      description={file ? formatBytes(file.size_bytes) : undefined}
      size="xl"
      footer={
        file && (
          <Button variant="outline" onClick={() => downloadFile(file.id).catch((e) => setError(e.message))}>
            <Download className="h-4 w-4" /> Download
          </Button>
        )
      }
    >
      <div className="grid min-h-[320px] place-items-center">
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : !data ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted" aria-label="Loading preview" />
        ) : data.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.url} alt={file?.name} className="max-h-[68vh] max-w-full rounded-lg object-contain" />
        ) : data.kind === "pdf" ? (
          <iframe src={data.url} title={file?.name} className="h-[68vh] w-full rounded-lg border border-line" />
        ) : data.kind === "audio" ? (
          <audio src={data.url} controls className="w-full max-w-xl" />
        ) : data.kind === "text" ? (
          <div className="w-full">
            <pre className="scroll-thin max-h-[62vh] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-surface-2/50 p-5 font-mono text-[13px] leading-relaxed">
              {data.text}
            </pre>
            {data.truncated && <p className="mt-2 text-xs text-muted">Showing the first 256 KB. Download the file to see the rest.</p>}
          </div>
        ) : (
          <div className="text-center">
            <FileIcon ext={file?.ext ?? ""} className="mx-auto mb-4 h-14 w-14" iconClass="h-7 w-7" />
            <p className="font-semibold">No preview for this file type</p>
            <p className="mt-1 text-sm text-muted">Download it to open it on your device.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

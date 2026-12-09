import { Archive, FileAudio, FileSpreadsheet, FileText, Image as ImageIcon, Presentation, File as FileFallback } from "lucide-react";
import { cn } from "@/lib/utils";

const map: Record<string, { icon: typeof FileFallback; tone: string }> = {
  pdf: { icon: FileText, tone: "bg-danger/12 text-danger" },
  doc: { icon: FileText, tone: "bg-brand/12 text-brand" },
  docx: { icon: FileText, tone: "bg-brand/12 text-brand" },
  txt: { icon: FileText, tone: "bg-surface-2 text-muted" },
  jpg: { icon: ImageIcon, tone: "bg-cyan/15 text-cyan" },
  jpeg: { icon: ImageIcon, tone: "bg-cyan/15 text-cyan" },
  png: { icon: ImageIcon, tone: "bg-cyan/15 text-cyan" },
  webp: { icon: ImageIcon, tone: "bg-cyan/15 text-cyan" },
  zip: { icon: Archive, tone: "bg-violet/15 text-violet" },
  rar: { icon: Archive, tone: "bg-violet/15 text-violet" },
  mp3: { icon: FileAudio, tone: "bg-warning/15 text-warning" },
  wav: { icon: FileAudio, tone: "bg-warning/15 text-warning" },
  ppt: { icon: Presentation, tone: "bg-warning/15 text-warning" },
  pptx: { icon: Presentation, tone: "bg-warning/15 text-warning" },
  xls: { icon: FileSpreadsheet, tone: "bg-success/12 text-success" },
  xlsx: { icon: FileSpreadsheet, tone: "bg-success/12 text-success" },
};

export function FileIcon({ ext, className, iconClass }: { ext: string; className?: string; iconClass?: string }) {
  const m = map[ext.toLowerCase()] ?? { icon: FileFallback, tone: "bg-surface-2 text-muted" };
  const I = m.icon;
  return (
    <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", m.tone, className)}>
      <I className={cn("h-5 w-5", iconClass)} strokeWidth={1.8} />
    </span>
  );
}

import { FileText, FolderClosed, Image as ImageIcon, Share2, Star, Trash2, Type, LayoutGrid, Settings, Search, Archive } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Static interface illustration for the landing page. It is NOT live data:
 * the caption below the frame says so, and no numbers here represent real usage.
 */
export function HeroPreview() {
  const nav = [
    { icon: LayoutGrid, label: "Overview", active: true },
    { icon: FolderClosed, label: "My Files" },
    { icon: ImageIcon, label: "Images" },
    { icon: Type, label: "Text Storage" },
    { icon: Share2, label: "Shared" },
    { icon: Star, label: "Favorites" },
    { icon: Trash2, label: "Trash" },
    { icon: Settings, label: "Settings" },
  ];
  const rows = [
    { icon: FileText, name: "Project brief.pdf", meta: "PDF", tone: "bg-danger/12 text-danger" },
    { icon: ImageIcon, name: "Brand assets.png", meta: "Image", tone: "bg-cyan/15 text-cyan" },
    { icon: Archive, name: "Release build.zip", meta: "Archive", tone: "bg-violet/15 text-violet" },
    { icon: Type, name: "Meeting notes", meta: "Text", tone: "bg-brand/12 text-brand" },
  ];
  return (
    <figure className="relative mx-auto w-full max-w-5xl">
      <div className="absolute -inset-x-6 -inset-y-6 -z-10 rounded-[40px] bg-gradient-to-br from-brand/25 via-violet/20 to-cyan/20 blur-3xl" aria-hidden />
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-pop" aria-hidden>
        <div className="flex items-center gap-1.5 border-b border-line bg-surface-2/60 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <div className="mx-auto flex h-6 w-56 max-w-[50%] items-center justify-center rounded-md bg-surface text-[11px] text-muted ring-1 ring-line">
            badcoder.app/dashboard
          </div>
        </div>
        <div className="grid grid-cols-[56px_1fr] sm:grid-cols-[180px_1fr]">
          <div className="border-r border-line bg-surface-2/40 p-2.5 sm:p-3.5">
            <div className="mb-4 hidden h-7 w-24 rounded-md brand-gradient opacity-90 sm:block" />
            <div className="space-y-1">
              {nav.map((n) => (
                <div
                  key={n.label}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium",
                    n.active ? "bg-brand/12 text-brand" : "text-muted",
                  )}
                >
                  <n.icon className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">{n.label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="min-w-0 p-4 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex h-9 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-[13px] text-muted sm:max-w-xs">
                <Search className="h-4 w-4" /> Search files
              </div>
              <div className="h-9 rounded-xl brand-gradient px-4 text-[13px] font-semibold leading-9 text-white">Upload</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="card p-4 sm:col-span-2">
                <p className="text-xs font-semibold text-muted">Storage</p>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full w-[38%] rounded-full brand-gradient" />
                </div>
                <div className="mt-3 flex gap-4 text-[11px] text-muted">
                  <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-brand" /> Documents</span>
                  <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-violet" /> Images</span>
                  <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-cyan" /> Archives</span>
                </div>
              </div>
              <div className="card hidden p-4 sm:block">
                <p className="text-xs font-semibold text-muted">Shared links</p>
                <div className="mt-3 space-y-2">
                  <div className="h-2 w-full rounded-full bg-surface-2" />
                  <div className="h-2 w-3/4 rounded-full bg-surface-2" />
                  <div className="h-2 w-1/2 rounded-full bg-surface-2" />
                </div>
              </div>
            </div>
            <div className="card mt-3 divide-y divide-line">
              {rows.map((r) => (
                <div key={r.name} className="flex items-center gap-3 px-4 py-3">
                  <span className={cn("grid h-8 w-8 place-items-center rounded-lg", r.tone)}>
                    <r.icon className="h-4 w-4" />
                  </span>
                  <span className="flex-1 truncate text-[13px] font-medium">{r.name}</span>
                  <span className="text-xs text-muted">{r.meta}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-xs text-muted">Interface preview. Illustrative only, not live data.</figcaption>
    </figure>
  );
}

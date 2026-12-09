"use client";
import * as React from "react";
import { MoreVertical, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onClick: () => void;
  danger?: boolean;
  hidden?: boolean;
  divider?: boolean;
}

/** Small accessible dropdown. Closes on outside click, Escape and selection. */
export function Menu({ items, label = "More actions", className }: { items: MenuItem[]; label?: string; className?: string }) {
  const [open, setOpen] = React.useState(false);
  const [up, setUp] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const visible = items.filter((i) => !i.hidden);
  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          const r = ref.current?.getBoundingClientRect();
          setUp(!!r && window.innerHeight - r.bottom < visible.length * 40 + 24);
          setOpen((o) => !o);
        }}
        className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute right-0 z-30 min-w-[11rem] animate-scale-in rounded-xl border border-line bg-surface p-1.5 shadow-pop",
            up ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          {visible.map((i) => (
            <React.Fragment key={i.label}>
              {i.divider && <div className="my-1 h-px bg-line" />}
              <button
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  i.onClick();
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition",
                  i.danger ? "text-danger hover:bg-danger/10" : "text-fg hover:bg-surface-2",
                )}
              >
                {i.icon && <i.icon className="h-4 w-4 opacity-80" />}
                {i.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

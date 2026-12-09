"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Clock,
  Bluetooth,
  FileText,
  FolderClosed,
  Files,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Settings,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
  Type,
  Upload,
  Wifi,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/feedback";
import { UploadProvider, useUpload } from "@/components/dashboard/upload-modal";
import { FILES_CHANGED } from "@/components/dashboard/folders";
import { api } from "@/lib/client";
import type { NavItem } from "@/components/dashboard/nav-types";
import { ADMIN_NAV_DEF } from "@/components/admin/nav";
import { cn, formatBytes } from "@/lib/utils";

export type { NavItem };

export const USER_NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/files", label: "My Files", icon: Files },
  { href: "/dashboard/folders", label: "My Folders", icon: FolderClosed },
  { href: "/dashboard/images", label: "Images", icon: ImageIcon },
  { href: "/dashboard/documents", label: "Documents", icon: FileText },
  { href: "/dashboard/text", label: "Text Storage", icon: Type },
  { href: "/dashboard/nearby", label: "Nearby Share", icon: Wifi },
  { href: "/dashboard/bluetooth", label: "Bluetooth Share", icon: Bluetooth },
  { href: "/dashboard/shared", label: "Shared", icon: Share2 },
  { href: "/dashboard/favorites", label: "Favorites", icon: Star },
  { href: "/dashboard/trash", label: "Trash", icon: Trash2 },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

function StorageMeter() {
  const [s, setS] = React.useState<{ usedBytes: number; limitBytes: number } | null>(null);
  const load = React.useCallback(() => {
    api<{ usedBytes: number; limitBytes: number }>("/api/stats").then(setS).catch(() => {});
  }, []);
  React.useEffect(() => {
    load();
    window.addEventListener(FILES_CHANGED, load);
    return () => window.removeEventListener(FILES_CHANGED, load);
  }, [load]);
  if (!s) return <div className="skeleton mx-3 h-16" />;
  const pct = s.limitBytes ? (s.usedBytes / s.limitBytes) * 100 : 100;
  return (
    <div className="mx-3 rounded-xl border border-line bg-surface-2/60 p-3.5">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-semibold">Storage</span>
        <span className="text-muted">{Math.round(pct)}%</span>
      </div>
      <ProgressBar value={pct} tone={pct >= 90 ? "danger" : "brand"} className="mt-2.5 h-1.5" />
      <p className="mt-2 text-xs text-muted">
        {formatBytes(s.usedBytes)} of {formatBytes(s.limitBytes, 0)} used
      </p>
    </div>
  );
}

function Sidebar({ nav, onNavigate, admin }: { nav: NavItem[]; onNavigate?: () => void; admin?: boolean }) {
  const path = usePathname();
  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-16 items-center border-b border-line px-5">
        <Link href={admin ? "/admin" : "/dashboard"} onClick={onNavigate}>
          <Logo size={28} />
        </Link>
        {admin && <span className="ml-3 rounded-md bg-violet/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet">Admin</span>}
      </div>
      <nav aria-label={admin ? "Admin" : "Dashboard"} className="scroll-thin flex-1 space-y-0.5 overflow-y-auto p-3">
        {nav.map((n) => {
          const active = n.exact ? path === n.href : path === n.href || path.startsWith(n.href + "/");
          return (
            <Link
              key={n.href}
              href={n.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active ? "bg-brand/10 text-brand" : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              {active && <span className="absolute -left-3 top-2 h-6 w-1 rounded-r-full brand-gradient" aria-hidden />}
              <n.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.8} />
              {n.label}
            </Link>
          );
        })}
      </nav>
      {!admin && (
        <div className="pb-4">
          <StorageMeter />
        </div>
      )}
    </div>
  );
}

function Topbar({
  name,
  email,
  isAdmin,
  admin,
  onMenu,
}: {
  name: string;
  email: string;
  isAdmin: boolean;
  admin?: boolean;
  onMenu: () => void;
}) {
  const router = useRouter();
  const upload = admin ? null : useUpload(); // eslint-disable-line react-hooks/rules-of-hooks
  const [busy, setBusy] = React.useState(false);

  async function logout() {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }
  const initials = (name || email).split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur-xl sm:px-6">
      <button onClick={onMenu} aria-label="Open navigation" className="grid h-9 w-9 place-items-center rounded-xl text-fg hover:bg-surface-2 lg:hidden">
        <MenuIcon className="h-5 w-5" />
      </button>
      <div className="flex-1" />
      {upload && (
        <Button size="sm" onClick={() => upload.open()} className="hidden sm:inline-flex">
          <Upload className="h-4 w-4" /> Upload
        </Button>
      )}
      {isAdmin && (
        <Link
          href={admin ? "/dashboard" : "/admin"}
          className="hidden items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-[13px] font-semibold text-muted transition hover:border-violet/50 hover:text-violet sm:inline-flex"
        >
          {admin ? <Clock className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          {admin ? "User dashboard" : "Admin"}
        </Link>
      )}
      <ThemeToggle />
      <div className="flex items-center gap-2.5 border-l border-line pl-3">
        <span className="grid h-9 w-9 place-items-center rounded-full brand-gradient text-xs font-bold text-white" aria-hidden>
          {initials || "U"}
        </span>
        <div className="hidden min-w-0 md:block">
          <p className="max-w-[160px] truncate text-[13px] font-semibold leading-tight">{name || "Account"}</p>
          <p className="max-w-[160px] truncate text-xs text-muted">{email}</p>
        </div>
        <button onClick={logout} disabled={busy} aria-label="Sign out" className="grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-danger/10 hover:text-danger">
          <LogOut className="h-[18px] w-[18px]" />
        </button>
      </div>
    </header>
  );
}

function Frame({
  nav,
  admin,
  children,
  ...user
}: {
  nav: NavItem[];
  admin?: boolean;
  children: React.ReactNode;
  name: string;
  email: string;
  isAdmin: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const path = usePathname();
  React.useEffect(() => setOpen(false), [path]);

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-line lg:block">
        <Sidebar nav={nav} admin={admin} />
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-navy/60 backdrop-blur-sm" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 animate-fade-in border-r border-line shadow-pop">
            <button onClick={() => setOpen(false)} aria-label="Close navigation" className="absolute right-3 top-4 z-10 rounded-lg p-1.5 text-muted hover:bg-surface-2">
              <X className="h-5 w-5" />
            </button>
            <Sidebar nav={nav} admin={admin} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <Topbar {...user} admin={admin} onMenu={() => setOpen(true)} />
      <main className="mx-auto w-full max-w-7xl animate-fade-up px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

export function DashboardShell(props: { name: string; email: string; isAdmin: boolean; children: React.ReactNode }) {
  return (
    <UploadProvider>
      <Frame nav={USER_NAV} {...props} />
    </UploadProvider>
  );
}

export function AdminShell(props: { name: string; email: string; isAdmin: boolean; children: React.ReactNode }) {
  return <Frame nav={ADMIN_NAV_DEF} admin {...props} />;
}

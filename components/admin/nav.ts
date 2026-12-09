import {
  Activity,
  Ban,
  Cpu,
  Database,
  FileStack,
  LayoutDashboard,
  Lock,
  Palette,
  Share2,
  ShieldAlert,
  Type,
  Upload,
  Users,
} from "lucide-react";
import type { NavItem } from "@/components/dashboard/nav-types";

// Imported by the CLIENT shell (icon components cannot be passed from a server component).
export const ADMIN_NAV_DEF: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/blocklist", label: "Email Blocklist", icon: Ban },
  { href: "/admin/restrictions", label: "Account Restrictions", icon: ShieldAlert },
  { href: "/admin/files", label: "All Files", icon: FileStack },
  { href: "/admin/texts", label: "Text Management", icon: Type },
  { href: "/admin/shares", label: "Share Links", icon: Share2 },
  { href: "/admin/storage", label: "Storage Management", icon: Database },
  { href: "/admin/website", label: "Website Customization", icon: Palette },
  { href: "/admin/uploads", label: "Upload Settings", icon: Upload },
  { href: "/admin/security", label: "Security Settings", icon: Lock },
  { href: "/admin/logs", label: "Activity Logs", icon: Activity },
  { href: "/admin/system", label: "System Settings", icon: Cpu },
];

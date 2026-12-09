import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/dashboard/shell";
import { SetupNotice } from "@/components/setup-notice";
import { getSessionProfile } from "@/lib/auth";
import { configStatus } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin" };

/**
 * Second fence for /admin (the first is middleware, the last is requireUser({admin:true}) on every API).
 * Anyone who is not the owner super admin gets a plain 404, so the area is not even confirmed to exist.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const c = configStatus();
  if (!c.supabase || !c.serviceRole) return <SetupNotice />;

  const profile = await getSessionProfile();
  if (!profile) redirect("/login?next=/admin");
  if (profile.restricted) redirect("/restricted");
  if (!profile.isSuperAdmin) notFound();

  return (
    <AdminShell name="Super Admin" email={profile.email} isAdmin>
      {children}
    </AdminShell>
  );
}

import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/shell";
import { SetupNotice } from "@/components/setup-notice";
import { getSessionProfile } from "@/lib/auth";
import { configStatus } from "@/lib/env";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const c = configStatus();
  if (!c.supabase || !c.serviceRole) return <SetupNotice />;

  const profile = await getSessionProfile();
  if (!profile) redirect("/login?next=/dashboard");
  if (profile.restricted) redirect("/restricted");

  if (!profile.isSuperAdmin && (await getSettings()).maintenance_mode) {
    return (
      <div className="grid min-h-screen place-items-center px-5 text-center">
        <div>
          <h1 className="text-2xl font-extrabold">Under maintenance</h1>
          <p className="mt-2 text-sm text-muted">BAD CODER is temporarily unavailable. Please check back soon.</p>
        </div>
      </div>
    );
  }

  return (
    <DashboardShell name={profile.full_name} email={profile.email} isAdmin={profile.isSuperAdmin}>
      {children}
    </DashboardShell>
  );
}

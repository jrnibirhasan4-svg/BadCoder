import { AlertTriangle } from "lucide-react";
import { configStatus } from "@/lib/env";

/** Shown instead of a broken page when required environment variables are missing. */
export function SetupNotice() {
  const s = configStatus();
  const rows: [string, boolean, string][] = [
    ["Supabase URL and anon key", s.supabase, "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY"],
    ["Supabase service role key", s.serviceRole, "SUPABASE_SERVICE_ROLE_KEY"],
    ["Supabase Storage", s.storage, "Supabase project storage bucket badcoder-files"],
    ["Share cookie secret", s.shareSecret, "SHARE_COOKIE_SECRET (32+ characters)"],
  ];
  return (
    <div className="mx-auto grid min-h-screen max-w-xl place-items-center px-5">
      <div className="card w-full p-8">
        <AlertTriangle className="mb-4 h-7 w-7 text-warning" />
        <h1 className="text-xl font-extrabold">Configuration required</h1>
        <p className="mt-2 text-sm text-muted">BAD CODER cannot run until these integrations are configured. See .env.example and the README.</p>
        <ul className="mt-6 divide-y divide-line rounded-xl border border-line">
          {rows.map(([label, ok, vars]) => (
            <li key={label} className="p-3.5">
              <div className="flex items-center justify-between text-sm font-semibold">
                {label}
                <span className={ok ? "text-success" : "text-danger"}>{ok ? "Configured" : "Missing"}</span>
              </div>
              {!ok && <p className="mt-1 font-mono text-xs text-muted">{vars}</p>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

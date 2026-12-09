import Link from "next/link";
import { Lock, ShieldCheck, Share2 } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const points = [
  { icon: ShieldCheck, title: "Private by default", text: "Files live in a private bucket. Nothing is public until you share it." },
  { icon: Lock, title: "Password-protected links", text: "Lock any shared link with a password and an expiry date." },
  { icon: Share2, title: "Revoke any time", text: "Turn a link off and it stops working immediately." },
];

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full bg-violet/30 blur-[110px]" aria-hidden />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-[420px] w-[420px] rounded-full bg-brand/30 blur-[110px]" aria-hidden />
        <Link href="/" className="relative">
          <Logo inverted />
        </Link>
        <div className="relative max-w-md">
          <h2 className="font-display text-4xl font-extrabold leading-[1.1]">Your digital world, all in one place.</h2>
          <ul className="mt-10 space-y-6">
            {points.map((p) => (
              <li key={p.title} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <p.icon className="h-5 w-5 text-cyan" />
                </span>
                <span>
                  <span className="block text-[15px] font-semibold">{p.title}</span>
                  <span className="mt-0.5 block text-sm text-white/65">{p.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/45">&copy; {new Date().getFullYear()} BAD CODER</p>
      </aside>

      <main className="flex flex-col">
        <div className="flex items-center justify-between p-5 sm:p-8">
          <Link href="/" className="lg:invisible">
            <Logo size={28} />
          </Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-5 pb-16 sm:px-0">
          <h1 className="text-[28px] font-extrabold">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}

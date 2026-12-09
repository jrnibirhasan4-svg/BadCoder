import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { ConfirmProvider } from "@/components/ui/modal";
import { BrandingProvider } from "@/components/brand/branding";
import { getSettings, publicBranding } from "@/lib/settings";
import { PwaRegister } from "@/components/pwa-register";

const HEX = /^#[0-9a-fA-F]{6}$/;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (c: number[], t: number) => c.map((v) => Math.round(v + (255 - v) * t)).join(" ");

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-display", display: "swap", weight: ["600", "700", "800"] });

export async function generateMetadata(): Promise<Metadata> {
  const b = publicBranding(await getSettings());
  return {
    title: { default: `${b.name} | ${b.tagline || "Cloud storage and secure file sharing"}`, template: `%s | ${b.name}` },
    description: b.description,
    icons: { icon: b.favicon || "/icon.svg" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F8FC" },
    { media: "(prefers-color-scheme: dark)", color: "#070B1A" },
  ],
};

// Runs before paint so there is no flash of the wrong theme. __DEFAULT__ is the admin's default.
const themeScript = (def: string) =>
  `(function(){try{var t=localStorage.getItem('bc-theme');var d=t?t==='dark':(${JSON.stringify(def)}==='system'?window.matchMedia('(prefers-color-scheme: dark)').matches:${JSON.stringify(def)}==='dark');if(d)document.documentElement.classList.add('dark')}catch(e){}})()`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const b = publicBranding(await getSettings());
  const p = HEX.test(b.primary) ? rgb(b.primary) : null;
  const q = HEX.test(b.secondary) ? rgb(b.secondary) : null;
  // Only values that come from validated hex strings are written into the stylesheet.
  const css =
    p && q
      ? `:root{--brand:${p.join(" ")};--violet:${q.join(" ")}}.dark{--brand:${mix(p, 0.25)};--violet:${mix(q, 0.25)}}`
      : "";
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript(b.theme) }} />
        {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      </head>
      <body>
        <PwaRegister />
        <BrandingProvider value={{ name: b.name, logo: b.logo }}>
          <ToastProvider>
            <ConfirmProvider>{children}</ConfirmProvider>
          </ToastProvider>
        </BrandingProvider>
      </body>
    </html>
  );
}

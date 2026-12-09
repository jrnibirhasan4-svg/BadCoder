"use client";
import * as React from "react";
import { ImagePlus, X } from "lucide-react";
import { PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { SettingsCard, SettingsLoading, useAdminSettings, type AdminSettings } from "@/components/admin/settings-kit";

const MAX_IMAGE = 250 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon"];

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read the file"));
    r.readAsDataURL(file);
  });
}

function ImagePicker({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (v: string) => void }) {
  const toast = useToast();
  const ref = React.useRef<HTMLInputElement>(null);
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!TYPES.includes(f.type)) return toast.error("Unsupported image", "Use PNG, JPG, WebP, SVG or ICO.");
    if (f.size > MAX_IMAGE) return toast.error("Image too large", "Maximum is 250 KB.");
    try {
      onChange(await readDataUrl(f));
    } catch (err) {
      toast.error("Could not read image", (err as Error).message);
    }
  }
  return (
    <div>
      <Label hint={hint}>{label}</Label>
      <div className="mt-1.5 flex items-center gap-4">
        <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-xl border border-line bg-surface-2">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <ImagePlus className="h-5 w-5 text-muted" />
          )}
        </div>
        <input ref={ref} type="file" accept={TYPES.join(",")} className="hidden" onChange={pick} />
        <Button variant="outline" size="sm" onClick={() => ref.current?.click()}>{value ? "Replace" : "Upload"}</Button>
        {value && (
          <Button variant="ghost" size="sm" onClick={() => onChange("")}>
            <X className="h-4 w-4" /> Remove
          </Button>
        )}
      </div>
    </div>
  );
}

type Draft = Pick<AdminSettings, "site_name" | "site_tagline" | "site_description" | "site_logo" | "site_favicon" | "color_primary" | "color_secondary" | "default_theme" | "hero_title" | "hero_subtitle" | "footer_text" | "support_email" | "contact_phone" | "contact_address">;
const KEYS: (keyof Draft)[] = ["site_name", "site_tagline", "site_description", "site_logo", "site_favicon", "color_primary", "color_secondary", "default_theme", "hero_title", "hero_subtitle", "footer_text", "support_email", "contact_phone", "contact_address"];

export default function WebsitePage() {
  const { settings, error, saving, save, reload } = useAdminSettings();
  const [d, setD] = React.useState<Draft | null>(null);

  React.useEffect(() => {
    if (settings) setD(Object.fromEntries(KEYS.map((k) => [k, settings[k]])) as unknown as Draft);
  }, [settings]);

  if (!settings || !d) return (<div><PageHeader title="Website Customization" /><SettingsLoading error={error} onRetry={reload} /></div>);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => (p ? { ...p, [k]: v } : p));
  const dirty = KEYS.some((k) => d[k] !== settings[k]);
  const submit = () => save(d as Partial<AdminSettings>, "Website updated. Reload to see all changes.");

  return (
    <div className="max-w-3xl">
      <PageHeader title="Website Customization" description="Changes apply to the whole site after saving. No code changes or redeploys are needed." />

      <SettingsCard title="Identity" description="Name, description and images used across the site and in browser tabs." onSave={submit} saving={saving} dirty={dirty}>
        <div>
          <Label htmlFor="site_name">Website name</Label>
          <Input id="site_name" value={d.site_name} maxLength={60} onChange={(e) => set("site_name", e.target.value)} />
        </div>
        <div>
          <Label htmlFor="site_tagline">Tagline</Label>
          <Input id="site_tagline" value={d.site_tagline} maxLength={160} onChange={(e) => set("site_tagline", e.target.value)} />
        </div>
        <div>
          <Label htmlFor="site_description" hint="Used by search engines and link previews.">Description</Label>
          <Textarea id="site_description" rows={3} value={d.site_description} maxLength={300} onChange={(e) => set("site_description", e.target.value)} />
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <ImagePicker label="Logo" hint="Shown next to the name. PNG, SVG or WebP, up to 250 KB." value={d.site_logo} onChange={(v) => set("site_logo", v)} />
          <ImagePicker label="Favicon" hint="Browser tab icon. Square works best." value={d.site_favicon} onChange={(v) => set("site_favicon", v)} />
        </div>
      </SettingsCard>

      <SettingsCard title="Theme" description="Brand colours and the theme new visitors see first." onSave={submit} saving={saving} dirty={dirty}>
        <div className="grid gap-5 sm:grid-cols-2">
          {([["color_primary", "Primary colour"], ["color_secondary", "Secondary colour"]] as const).map(([k, l]) => (
            <div key={k}>
              <Label htmlFor={k}>{l}</Label>
              <div className="flex items-center gap-3">
                <input type="color" aria-label={l} value={d[k]} onChange={(e) => set(k, e.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-transparent p-1" />
                <Input id={k} value={d[k]} onChange={(e) => set(k, e.target.value)} className="font-mono" maxLength={7} />
              </div>
            </div>
          ))}
        </div>
        <div className="max-w-xs">
          <Label htmlFor="theme">Default theme</Label>
          <Select id="theme" value={d.default_theme} onChange={(e) => set("default_theme", e.target.value as Draft["default_theme"])}>
            <option value="system">Follow the visitor's device</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Select>
          <p className="mt-1.5 text-xs text-muted">Visitors who pick a theme themselves keep their choice.</p>
        </div>
      </SettingsCard>

      <SettingsCard title="Landing page" description="Headline text and footer." onSave={submit} saving={saving} dirty={dirty}>
        <div>
          <Label htmlFor="hero_title">Headline</Label>
          <Input id="hero_title" value={d.hero_title} maxLength={140} onChange={(e) => set("hero_title", e.target.value)} />
        </div>
        <div>
          <Label htmlFor="hero_subtitle">Sub-headline</Label>
          <Textarea id="hero_subtitle" rows={3} value={d.hero_subtitle} maxLength={320} onChange={(e) => set("hero_subtitle", e.target.value)} />
        </div>
        <div>
          <Label htmlFor="footer_text">Footer text</Label>
          <Textarea id="footer_text" rows={2} value={d.footer_text} maxLength={400} onChange={(e) => set("footer_text", e.target.value)} />
        </div>
      </SettingsCard>

      <SettingsCard title="Contact information" description="Shown in the contact section and footer. Leave a field empty to hide it." onSave={submit} saving={saving} dirty={dirty}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="email">Support email</Label>
            <Input id="email" type="email" value={d.support_email} onChange={(e) => set("support_email", e.target.value)} />
          </div>
          <div>
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" value={d.contact_phone} maxLength={40} onChange={(e) => set("contact_phone", e.target.value)} />
          </div>
        </div>
        <div>
          <Label htmlFor="addr">Address</Label>
          <Input id="addr" value={d.contact_address} maxLength={200} onChange={(e) => set("contact_address", e.target.value)} />
        </div>
      </SettingsCard>
    </div>
  );
}

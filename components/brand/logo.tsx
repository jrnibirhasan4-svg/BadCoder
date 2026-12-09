import { cn } from "@/lib/utils";
import { useBranding } from "@/components/brand/branding";

/** Geometric cloud mark: a cloud silhouette built from three arcs over a stacked "storage" base line. */
export function LogoMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      role="img"
      aria-label="BAD CODER"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id="bc-g" x1="3" y1="2" x2="29" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2F5BFF" />
          <stop offset="0.6" stopColor="#7C4DFF" />
          <stop offset="1" stopColor="#19C5E6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#bc-g)" />
      {/* cloud */}
      <path
        d="M10.2 21.2a4.1 4.1 0 0 1-.5-8.17 6.1 6.1 0 0 1 11.7.9 3.65 3.65 0 0 1 .4 7.27z"
        fill="#fff"
      />
      {/* storage layers cut into the cloud */}
      <rect x="11" y="17.6" width="10" height="1.5" rx=".75" fill="url(#bc-g)" opacity=".9" />
      <rect x="13" y="20" width="6" height="1.5" rx=".75" fill="url(#bc-g)" opacity=".55" />
    </svg>
  );
}

export function Logo({ className, size = 32, inverted = false }: { className?: string; size?: number; inverted?: boolean }) {
  const { name, logo } = useBranding();
  const words = name.trim().split(/\s+/);
  const first = words.length > 1 ? words.slice(0, -1).join(" ") : "";
  const last = words[words.length - 1] || name;
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt={name} width={size} height={size} className="shrink-0 rounded-lg object-contain" style={{ width: size, height: size }} />
      ) : (
        <LogoMark size={size} />
      )}
      <span className={cn("font-display text-[17px] font-extrabold leading-none tracking-[0.14em]", inverted ? "text-white" : "text-fg")}>
        {first}
        <span className={cn("brand-text", first && "ml-[0.35em]")}>{last}</span>
      </span>
    </span>
  );
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "BadCoder",
    short_name: "BadCoder",
    description: "Private file sharing and nearby offline text sharing.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#070B1A",
    theme_color: "#070B1A",
    orientation: "any",
    icons: [
      { src: "/pwa-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }
    ]
  };
}

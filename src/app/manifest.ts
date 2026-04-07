import type { MetadataRoute } from "next";

const description =
  "Turn your biology into actionable insight. RNA-based inflammation signals and optimization guidance.";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "iXG BioSignals Companion",
    short_name: "iXG BioSignals",
    description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f8fafc",
    theme_color: "#3b82f6",
    icons: [
      {
        src: "/pwa/app-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/app-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

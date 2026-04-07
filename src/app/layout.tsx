import type { Metadata, Viewport } from "next";

import { PostHogProvider } from "@/components/analytics/PostHogProvider";
import { InstallAppBanner } from "@/components/pwa/InstallAppBanner";

import "./globals.css";

const siteDescription =
  "Turn your biology into actionable insight. The iXG BioSignals Companion app analyzes RNA-based inflammation signals to help you understand what's driving your health—and how to improve it over time.";

const metadataBase = new URL(
  (() => {
    const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
    if (explicit) return explicit;
    if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
    return "http://localhost:3000";
  })()
);

export const viewport: Viewport = {
  themeColor: "#3b82f6",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase,
  title: "iXG BioSignals Companion",
  description: siteDescription,
  applicationName: "iXG BioSignals Companion",
  appleWebApp: {
    capable: true,
    title: "iXG BioSignals",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "iXG BioSignals Companion",
    description: siteDescription,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "iXG BioSignals Companion",
    description: siteDescription,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">
        <noscript>
          <div
            style={{
              padding: "2rem",
              maxWidth: "32rem",
              margin: "4rem auto",
              fontFamily: "system-ui, sans-serif",
              textAlign: "center",
              lineHeight: 1.6,
            }}
          >
            <h1 style={{ fontSize: "1.25rem", marginBottom: "0.5rem" }}>
              JavaScript is required
            </h1>
            <p style={{ color: "#64748b", marginBottom: "1rem" }}>
              iXG BioSignals Companion needs JavaScript to run. Please enable JavaScript in your
              browser settings and reload the page.
            </p>
            <p style={{ fontSize: "0.875rem", color: "#94a3b8" }}>
              If you use a privacy or security extension that blocks scripts, try allowing this site.
            </p>
          </div>
        </noscript>
        <PostHogProvider>
          {children}
          <InstallAppBanner />
        </PostHogProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "iXG BioSignals Companion",
  description: "Provider-branded molecular insights platform",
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
        {children}
      </body>
    </html>
  );
}

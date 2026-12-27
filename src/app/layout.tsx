import type { Metadata, Viewport } from "next";
import "@fontsource-variable/alexandria";
import "./globals.css";

export const metadata: Metadata = {
  title: "My 2027 planner",
  description: "A private planner for the whole year.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Planner", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f5" },
    { media: "(prefers-color-scheme: dark)", color: "#141415" },
  ] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

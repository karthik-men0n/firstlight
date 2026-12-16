import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "FIRSTLIGHT — AI Disaster Intelligence",
  description:
    "From disaster imagery to actionable intelligence in seconds. FIRSTLIGHT screens aerial imagery, investigates its own uncertainty, and surfaces inspection priorities for human review.",
  applicationName: "FIRSTLIGHT",
  keywords: [
    "disaster intelligence",
    "Hurricane Ian",
    "NOAA",
    "aerial imagery",
    "humanitarian AI",
  ],
  openGraph: {
    title: "FIRSTLIGHT — AI Disaster Intelligence",
    description:
      "From disaster imagery to actionable intelligence in seconds.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#071119",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

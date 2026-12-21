import type { Metadata, Viewport } from "next";
import { Overpass, Overpass_Mono } from "next/font/google";
import "./globals.css";

// Overpass is an open-source (SIL OFL 1.1) typeface inspired by highway wayfinding
// signage, which suits the campus-wayfinding and vehicle-instrument UI. Self-hosted by next/font.
const overpass = Overpass({ subsets: ["latin"], display: "swap", variable: "--font-ui" });
const overpassMono = Overpass_Mono({ subsets: ["latin"], display: "swap", variable: "--font-num" });

export const metadata: Metadata = {
  title: "Mavrillion",
  description: "A daily campus trivia game. Independent student project; not an official UTA service.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Keep the layout viewport fixed when the on-screen keyboard opens (supported browsers).
  interactiveWidget: "resizes-visual",
  themeColor: "#5d93c9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${overpass.variable} ${overpassMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}

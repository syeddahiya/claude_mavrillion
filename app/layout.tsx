import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, VT323 } from "next/font/google";
import "./globals.css";

// VT323 (SIL OFL 1.1): a monospaced pixel terminal face for the arcade-instrument UI.
// One weight only; weight synthesis is turned off in globals.css. Self-hosted by next/font.
const vt323 = VT323({ weight: "400", subsets: ["latin"], display: "swap", variable: "--font-ui" });
// Atkinson Hyperlegible (SIL OFL 1.1): designed for low-vision readability. Used for question
// prompts, typed answers and longer explanatory text; VT323 stays for the logo, labels and numbers.
const atkinson = Atkinson_Hyperlegible({ weight: ["400", "700"], subsets: ["latin"], display: "swap", variable: "--font-read" });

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
    <html lang="en" className={`${vt323.variable} ${atkinson.variable}`}>
      <body>{children}</body>
    </html>
  );
}

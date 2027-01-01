import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Shantell_Sans } from "next/font/google";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { SiteHeader } from "@/components/SiteHeader";
import { SITE_URL } from "@/lib/env";
import "./globals.css";

// Two fonts only: a lightly handwritten one for headings and goals,
// and a plain, very legible one for everything else.
const hand = Shantell_Sans({
  subsets: ["latin"],
  axes: ["INFM", "BNCE", "SPAC"],
  variable: "--font-hand",
  display: "swap",
});
const body = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Resolution Graveyard", template: "%s · Resolution Graveyard" },
  description: "A big board of goals for 2027. Vote on whether people will make it, and bury the resolutions that didn't.",
};

export const viewport: Viewport = { themeColor: "#8d6b4b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hand.variable} ${body.variable}`}>
      <body>
        <SiteHeader />
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}

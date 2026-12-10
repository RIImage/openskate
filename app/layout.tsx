import type { Metadata } from "next";
import { Barlow_Condensed, Outfit } from "next/font/google";
import { connection } from "next/server";
import { DemoBanner } from "@/components/brand";
import { CANONICAL_APP_ORIGIN } from "@/lib/app-url";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_APP_ORIGIN),
  title: { default: "Open Skate", template: "%s · Open Skate" },
  description: "Pickup hockey spots and captain rosters in Rhode Island, Connecticut, and Massachusetts.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en" className={`${outfit.variable} ${barlow.variable} h-full antialiased`}>
      <body className="min-h-full overflow-x-clip">
        <DemoBanner />
        {children}
      </body>
    </html>
  );
}

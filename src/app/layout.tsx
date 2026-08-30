import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import SidebarLayout from "@/components/layout/SidebarLayout";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://skyforage.pages.dev"),
  title: {
    default: "SkyForage — Hypixel SkyBlock Foraging Stats & Tools",
    template: "%s | SkyForage",
  },
  description:
    "Look up any Hypixel SkyBlock player's Foraging stats, gear, pets, Heart of the Forest and Foraging attribute shards — with cost-per-point upgrade advice, live-priced calculators and guides.",
  openGraph: {
    title: "SkyForage — Hypixel SkyBlock Foraging Stats & Tools",
    description:
      "Look up any Hypixel SkyBlock player's Foraging stats, gear, pets, Heart of the Forest and Foraging attribute shards — with cost-per-point upgrade advice, live-priced calculators and guides.",
    url: "https://skyforage.pages.dev",
    siteName: "SkyForage",
    images: [
      {
        url: "/skyforage-og.png",
        width: 1200,
        height: 1200,
        alt: "SkyForage — Hypixel SkyBlock Foraging Stats & Tools",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SkyForage — Hypixel SkyBlock Foraging Stats & Tools",
    description:
      "Look up any Hypixel SkyBlock player's Foraging stats, gear, pets, Heart of the Forest and Foraging attribute shards — with cost-per-point upgrade advice, live-priced calculators and guides.",
    images: ["/skyforage-og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen">
        <SidebarLayout>{children}</SidebarLayout>
      </body>
    </html>
  );
}


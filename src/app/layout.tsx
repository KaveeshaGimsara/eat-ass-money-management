import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SwRegistrar } from "@/components/pwa/sw-registrar";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EA Money Management",
  description:
    "Private single-owner money management and tracking across personal and business financial profiles.",
  applicationName: "EA Money Management",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/logo-mark.png", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/logo-mark.png",
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "EA Money Management" },
};

export const viewport: Viewport = {
  themeColor: "#EDF2F6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`} data-theme="light">
      <body className="font-sans antialiased">
        <SwRegistrar />
        {children}
      </body>
    </html>
  );
}

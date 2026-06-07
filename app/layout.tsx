import type { Metadata, Viewport } from "next";
import { VT323 } from "next/font/google";
import "./globals.css";

const vt323 = VT323({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-vt323",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CETUS",
  description:
    "Fish the drowning dark. A pixel-art cosmic-horror fishing game. The deep remembers.",
  applicationName: "CETUS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "CETUS",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#04080b",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={vt323.variable}>
      <body className="no-select">{children}</body>
    </html>
  );
}

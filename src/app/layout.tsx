import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import "./filial.css";


export const viewport: Viewport = {
  themeColor: "#0284c7",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Filial Trelew Chanchi Estévez",
  description: "App oficial de la Filial Racing Club Trelew",
  manifest: "/manifest.json",
  icons: {
    icon: "/logos/Logo1.png",
    apple: "/logos/apple-touch.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="filial-inter">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
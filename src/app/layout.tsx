import type { Metadata, Viewport } from "next";
import AnaliticaPublica from "@/components/AnaliticaPublica";
import "./globals.css";
import "./filial.css";


export const viewport: Viewport = {
  themeColor: "#061323",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  referrer: "strict-origin",
  title: "Filial Trelew Chanchi Estévez",
  description: "Fixture de Racing Club, comercios adheridos y portal de socios de la Filial Chanchi Estévez en Trelew, Chubut.",
  applicationName: "Filial Trelew",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "Filial Trelew", statusBarStyle: "black-translucent" },
  icons: {
    icon: "/logos/icon-192.png",
    apple: "/logos/apple-touch.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-AR">
      <body className="filial-inter">
        {children}
        <AnaliticaPublica />
      </body>
    </html>
  );
}

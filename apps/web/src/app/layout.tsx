import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dataimplus — Official DataImpulse reseller by ipdokan",
  description: "Buy DataImpulse residential proxies from Dataimplus, an official reseller and an ipdokan site.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

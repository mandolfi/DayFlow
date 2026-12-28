import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DayFlow v2.0 — Time Tracking, Holidays & Journal",
  description: "Personal time tracking with 4 slots, HRWorks sync, family leaves, Excel sync, and journaling.",
  appleWebApp: { capable: true, title: "DayFlow", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#4338ca" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

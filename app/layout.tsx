import type { Metadata, Viewport } from "next";
import { APP } from "@/config/app";
import "./globals.css";

export const metadata: Metadata = {
  title: `${APP.name} — ${APP.tagline}`,
  description: APP.shortDescription,
  authors: [{ name: APP.author }],
  applicationName: APP.name,
};

export const viewport: Viewport = {
  themeColor: "#0f5e7a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

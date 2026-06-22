import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Queue Cure",
  description: "Realtime hospital queue management for receptionists, doctors, and waiting-room displays.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

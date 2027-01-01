import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// JetBrains Mono v2.304 (SIL OFL 1.1, see fonts/OFL.txt), bundled so builds work offline
const mono = localFont({
  src: [
    { path: "./fonts/JetBrainsMono-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/JetBrainsMono-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/JetBrainsMono-SemiBold.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "{{PROJECT_NAME}}",
  description: "Full-stack app — {{FRONTEND_FRAMEWORK}} · {{BACKEND_FRAMEWORK}} · {{DATABASE}} · {{ORM}}",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={mono.variable}>{children}</body>
    </html>
  );
}

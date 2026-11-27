import type { Metadata } from 'next';
import { JetBrains_Mono, Geist } from 'next/font/google';
import './globals.css';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: {
    template: '%s · create-fs-app',
    default: 'create-fs-app · scaffold a full-stack TypeScript monorepo',
  },
  description:
    'An open-source CLI for bootstrapping production-ready full-stack TypeScript monorepos. Pick your stack, get a working repo in seconds.',
  keywords: [
    'create-fs-app',
    'full-stack',
    'TypeScript',
    'monorepo',
    'CLI',
    'scaffold',
    'Next.js',
    'Node.js',
    'boilerplate',
    'starter',
  ],
  openGraph: {
    title: 'create-fs-app · scaffold a full-stack TypeScript monorepo',
    description:
      'An open-source CLI for bootstrapping production-ready full-stack TypeScript monorepos. Pick your stack, get a working repo in seconds.',
    url: 'https://create-fs-app.vercel.app',
    siteName: 'create-fs-app',
    locale: 'en_US',
    type: 'website',
  },
  appleWebApp: {
    title: 'create-fs-app',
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
      className={cn(jetbrainsMono.variable, "font-sans", geist.variable)}
    >
      <body>
        <Nav />
        {children}
        <Footer />
      </body>
    </html>
  );
}

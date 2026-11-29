import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, JetBrains_Mono, Source_Serif_4 } from 'next/font/google';
import './globals.css';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import HatchDefs from '@/components/core/HatchDefs';
import { DESCRIPTION, REPO_URL, SITE_NAME, SITE_URL, TAGLINE } from '@/lib/site';

const display = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
});

// Variable fonts: one file covers the 400–600 (serif) and 400–700 (mono) weights.
const serif = Source_Serif_4({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
});

const defaultTitle = `${SITE_NAME} · ${TAGLINE}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    template: '%s · create-fs-app',
    default: defaultTitle,
  },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    title: defaultTitle,
    description: DESCRIPTION,
    url: '/',
    siteName: SITE_NAME,
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: defaultTitle,
    description: DESCRIPTION,
  },
  appleWebApp: {
    title: SITE_NAME,
  },
};

export const viewport: Viewport = {
  themeColor: '#ece6d6',
  // Edge to edge on notched phones; --gutter and the builder's pinned command bar add the safe-area insets.
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${display.variable} ${serif.variable} ${mono.variable}`}>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <HatchDefs />
        <Nav repoUrl={REPO_URL} />
        {children}
        <Footer />
      </body>
    </html>
  );
}

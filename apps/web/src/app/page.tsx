import type { Metadata } from 'next'
import Link from 'next/link'
import CliDemo from '@/components/CliDemo'

export const metadata: Metadata = {
  title: 'create-fs-app · scaffold a full-stack TypeScript monorepo',
  description: 'Production-ready full-stack monorepo in 60 seconds. Pick frontend, backend, database, ORM — get a working repo instantly',
  openGraph: {
    title: 'create-fs-app',
    description: 'Production-ready full-stack monorepo in 60 seconds.',
    type: 'website',
  },
}

export default function HomePage() {
  return (
    <main className="home-main">
      <section className="sec hero hero-compact">
        <div className="hero-top">
          <div className="hero-mark">$ create-fs-app <span className="hero-mark-ver">· v2.0.5 · active</span></div>
          <h1 className="tagline tagline-compact">Scaffold a full-stack monorepo <span className="mute">in one command.</span></h1>
        </div>

        <CliDemo />

        <div className="hero-footer-row">
          <nav className="hero-links-inline" aria-label="Explore">
            <Link href="/builder">Builder</Link>
            <Link href="/templates">Templates</Link>
            <Link href="/docs">Docs</Link>
          </nav>
          <p className="hero-facts">8 templates · 1,200+ downloads · ISC licensed</p>
        </div>
      </section>
    </main>
  )
}

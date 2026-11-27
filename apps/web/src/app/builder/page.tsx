import type { Metadata } from 'next'
import Configurator from '@/components/Configurator'

export const metadata: Metadata = {
  title: 'Builder',
  description: 'Interactively configure your full-stack TypeScript monorepo. Pick frontend, backend, database, ORM, and more — the install command and file tree generate in real time.',
}

export default function BuilderPage() {
  return (
    <main>
      <Configurator />
    </main>
  )
}

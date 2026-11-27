import type { Metadata } from 'next'
import TemplateGrid from '@/components/TemplateGrid'

export const metadata: Metadata = {
  title: 'Templates',
  description: 'Browse the 8 official templates for create-fs-app.',
}

export default function TemplatesPage() {
  return (
    <main>
      <div className="tpl-head">
        <div>
          <div className="crumb">templates <span>›</span> registry · 8 records</div>
          <h1>The full registry.</h1>
        </div>
        <div className="right">
          <span><b>8</b> official</span>
          <span style={{ color: 'var(--faint)' }}>·</span>
          <span><b>0</b> contributed</span>
          <span style={{ color: 'var(--faint)' }}>·</span>
          <span><b>1</b> contributor</span>
        </div>
      </div>
      <TemplateGrid />
    </main>
  )
}

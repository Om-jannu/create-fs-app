'use client'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Copy, Check } from 'lucide-react'
import { useAsciiText, ansiShadow } from 'react-ascii-text'

// The real ANSI Shadow figlet font (the FLF definition itself, bundled by react-ascii-text) —
// same font the actual CLI uses for its own gradient logo. Static — no animation.
function AsciiLogo() {
  const ref = useAsciiText({ font: ansiShadow, text: 'CREATE-FS-APP', isAnimated: false })
  return <pre ref={ref} className="ascii-logo" aria-label="create-fs-app" />
}

const PM_PREFIX: Record<string, string> = {
  npm:  'npx create-fs-app',
  pnpm: 'pnpm create fs-app',
  yarn: 'yarn create fs-app',
}

const TYPED_CMD = 'npx create-fs-app my-app'

// The real wizard, in order, with the real title/description strings from
// src/index.ts promptForConfiguration — not an abbreviation this time.
type Entry =
  | { kind: 'select'; label: string; value: string; desc?: string }
  | { kind: 'confirm'; label: string; value: 'yes' | 'no' }

const TRANSCRIPT: Entry[] = [
  { kind: 'select',  label: 'Monorepo tool',            value: 'Turborepo', desc: 'fast build caching, simple config' },
  { kind: 'select',  label: 'Package manager',           value: 'npm' },
  { kind: 'select',  label: 'Frontend framework',        value: 'Next.js', desc: 'App Router, SSR, RSC' },
  { kind: 'select',  label: 'Styling solution',          value: 'Tailwind CSS', desc: 'utility-first' },
  { kind: 'confirm', label: 'Enable Turbopack?',         value: 'yes' },
  { kind: 'confirm', label: 'Add ESLint?',               value: 'yes' },
  { kind: 'confirm', label: 'Add Prettier?',             value: 'yes' },
  { kind: 'select',  label: 'Backend framework',         value: 'NestJS', desc: 'TypeScript-first, modular, decorators' },
  { kind: 'select',  label: 'Database',                  value: 'PostgreSQL', desc: 'relational, ACID, powerful' },
  { kind: 'select',  label: 'ORM / ODM',                  value: 'Prisma', desc: 'type-safe, migrations, Studio' },
  { kind: 'select',  label: 'API style',                  value: 'REST', desc: 'standard HTTP endpoints (recommended)' },
  { kind: 'select',  label: 'Authentication scaffolding', value: 'None', desc: 'skip auth, add manually later' },
  { kind: 'confirm', label: 'Include Docker / Docker Compose?', value: 'yes' },
  { kind: 'confirm', label: 'Add GitHub Actions CI?',     value: 'no' },
]

// Playback steps, revealed one at a time once the command + logo have finished "typing".
const STEPS = ['intro', 'wt-name', ...TRANSCRIPT.map((_, i) => `wt-${i}`), 'wt-more', 'wt-done', 'success'] as const
const STEP_DELAYS: Record<string, number> = { intro: 1300, 'wt-name': 450, 'wt-more': 400, 'wt-done': 600, success: 4200 }
TRANSCRIPT.forEach((t, i) => { STEP_DELAYS[`wt-${i}`] = t.kind === 'confirm' ? 480 : 700 })

const CMD_TYPE_SPEED = 34
const RESTART_PAUSE = 700

export default function CliDemo() {
  const [pm, setPm] = useState('npm')
  const [copied, setCopied] = useState(false)
  const [typedChars, setTypedChars] = useState(0)   // command line, char count
  const [showLogo, setShowLogo] = useState(false)
  const [step, setStep] = useState(-1)              // -1 = still typing/before logo; index into STEPS after
  const bottomRef = useRef<HTMLDivElement>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => {
    function schedule(fn: () => void, delay: number) {
      timers.current.push(setTimeout(fn, delay))
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      schedule(() => {
        setTypedChars(TYPED_CMD.length)
        setShowLogo(true)
        setStep(STEPS.length - 1)
      }, 0)
      return () => { timers.current.forEach(clearTimeout); timers.current = [] }
    }

    function typeCmdTick(i: number) {
      setTypedChars(i)
      if (i < TYPED_CMD.length) schedule(() => typeCmdTick(i + 1), CMD_TYPE_SPEED)
      else schedule(() => { setShowLogo(true); schedule(() => revealTick(0), 500) }, 400)
    }

    function revealTick(i: number) {
      setStep(i)
      if (i < STEPS.length - 1) schedule(() => revealTick(i + 1), STEP_DELAYS[STEPS[i]] ?? 500)
      else schedule(restart, STEP_DELAYS[STEPS[i]] ?? 2000)
    }

    function restart() {
      setTypedChars(0)
      setShowLogo(false)
      setStep(-1)
      schedule(() => typeCmdTick(0), RESTART_PAUSE)
    }

    typeCmdTick(0)
    return () => { timers.current.forEach(clearTimeout); timers.current = [] }
  }, [])

  useEffect(() => {
    // Bottom-sentinel + scrollIntoView is the robust pattern for "auto-scroll to follow
    // new content" — it lets the browser compute the real target position after layout,
    // rather than us guessing from scrollHeight (which can race the paint).
    const raf = requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    })
    return () => cancelAnimationFrame(raf)
  }, [typedChars, showLogo, step])

  function copy() {
    navigator.clipboard?.writeText(`${PM_PREFIX[pm]} my-app`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1100)
  }

  const shown = (name: string) => step >= STEPS.indexOf(name as (typeof STEPS)[number])

  return (
    <div className="term cli-demo">
      <div className="term-bar">
        <div className="pm">
          {['npm', 'pnpm', 'yarn'].map(p => (
            <button key={p} className={pm === p ? 'active' : ''} onClick={() => setPm(p)}>
              {p}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" className={`term-copy${copied ? ' copied' : ''}`} onClick={copy}>
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? 'copied' : 'copy'}
        </Button>
      </div>

      {/* one continuous stream, like a real terminal — everything scrolls together,
          including the logo, as new output pushes the view upward */}
      <div className="cli-demo-body">
        <div className="term-cmd">
          <span className="prompt">$</span> {step === -1 ? TYPED_CMD.slice(0, typedChars) : PM_PREFIX[pm] + ' my-app'}
          {step === -1 && typedChars < TYPED_CMD.length && <span className="cursor" aria-hidden="true" />}
        </div>

        {showLogo && <AsciiLogo />}

        {shown('intro') && (
          <div className="boxen boxen-cyan" style={{ ['--boxen-bg' as string]: 'var(--sub)' }}>
            <span className="boxen-title">v2.0.5</span>
            <p className="cli-headline">Create production-ready full-stack applications</p>
            <p className="cli-subline">Template-based · Fast · Customizable</p>
            <ul className="cli-checks">
              <li><span className="check-cyan">✓</span> TypeScript only (no JavaScript projects)</li>
              <li><span className="check-cyan">✓</span> Multiple monorepo frameworks</li>
              <li><span className="check-cyan">✓</span> Customizable frontend &amp; backend</li>
              <li><span className="check-cyan">✓</span> Database &amp; ORM selection</li>
              <li><span className="check-cyan">✓</span> Docker support</li>
            </ul>
          </div>
        )}

        {shown('wt-name') && (
          <div className="cli-transcript">
            <div className="wt-line"><span className="check">✓</span> <b>Project name:</b> <span className="wt-dim">… my-app</span></div>
            {TRANSCRIPT.map((t, i) => shown(`wt-${i}`) && (
              <div className="wt-line" key={t.label}>
                <span className="check">✓</span> <b>{t.label}:</b>{' '}
                {t.kind === 'confirm' ? (
                  <span className="wt-dim">… {t.value}</span>
                ) : (
                  <>
                    <span className="wt-arrow">›</span> <span className="wt-val">{t.value}</span>
                    {t.desc && <span className="wt-desc"> — {t.desc}</span>}
                  </>
                )}
              </div>
            ))}
            {shown('wt-more') && <div className="wt-line wt-more">…</div>}
            {shown('wt-done') && <div className="wt-line"><span className="check">✓</span> <b className="cli-ok">Project created successfully!</b></div>}
          </div>
        )}

        {shown('success') && (
          <div className="boxen boxen-green" style={{ ['--boxen-bg' as string]: 'var(--sub)' }}>
            <span className="boxen-title">✨ Success</span>
            <p className="cli-headline">🎉 my-app is ready!</p>
            <p className="cli-subline cli-next">Next Steps:</p>
            <ol className="cli-steps">
              <li>cd my-app</li>
              <li>npm install</li>
              <li>Start building! 🚀</li>
            </ol>
            <p className="wt-dim">Documentation:</p>
            <ul className="cli-docs">
              <li>README.md — Project overview</li>
              <li>.env.example — Environment setup</li>
            </ul>
            <div className="term-cmd cli-idle">
              <span className="prompt">$</span> <span className="cursor" aria-hidden="true" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}

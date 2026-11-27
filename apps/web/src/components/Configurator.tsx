'use client'
import { useState, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Copy, Check, RotateCcw,
  Rocket, ShoppingCart, FlaskConical,
  Dice1, Dice2, Dice3, Dice4, Dice5, Dice6,
  Target, Compass, Ghost,
} from 'lucide-react'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type StateKey = 'monorepo' | 'frontend' | 'backend' | 'database' | 'orm' | 'styling' | 'api' | 'auth' | 'pm'
type FlagKey = 'eslint' | 'prettier' | 'docker' | 'turbopack' | 'ci' | 'git'

type StackState = Record<StateKey, string>
type FlagState = Record<FlagKey, boolean>

const DICE_FACES = [Dice1, Dice2, Dice3, Dice4, Dice5, Dice6]

// ---------------------------------------------------------------------------
// Definitions — mirrors the real CLI's enums (src/types/index.ts) exactly.
// Each category gets a color from the CLI's own chalk palette, purely so the
// board reads at a glance — it has no functional meaning.
// ---------------------------------------------------------------------------
const CATS: {
  key: StateKey
  label: string
  flag: string
  color: string
  opts: string[]
}[] = [
  { key: 'monorepo', label: 'monorepo',  flag: '--monorepo',  color: 'var(--cyan)',   opts: ['turborepo','nx'] },
  { key: 'frontend', label: 'frontend',  flag: '--frontend',  color: 'var(--green)',  opts: ['next.js','react','vue','nuxt','angular'] },
  { key: 'backend',  label: 'backend',   flag: '--backend',   color: 'var(--blue)',   opts: ['nest.js','express','fastify-ts','koa'] },
  { key: 'database', label: 'database',  flag: '--database',  color: 'var(--yellow)', opts: ['postgresql','mongodb','mysql','sqlite'] },
  { key: 'orm',      label: 'orm · odm', flag: '--orm',       color: 'var(--orange)', opts: ['prisma','typeorm','mongoose','drizzle','none'] },
  { key: 'styling',  label: 'styling',   flag: '--styling',   color: 'var(--pink)',   opts: ['tailwind','css','scss','styled-components'] },
  { key: 'api',      label: 'api style', flag: '--api-style', color: 'var(--violet)', opts: ['rest','graphql','both'] },
  { key: 'auth',     label: 'auth',      flag: '--auth',      color: 'var(--red)',    opts: ['none','jwt'] },
]

const FLAGS_DEF: { key: FlagKey; flag: string | null; off: string | null }[] = [
  { key: 'eslint',    flag: '--eslint',    off: '--no-eslint' },
  { key: 'prettier',  flag: '--prettier',  off: '--no-prettier' },
  { key: 'docker',    flag: '--docker',    off: '--no-docker' },
  { key: 'turbopack', flag: '--turbopack', off: null },
  { key: 'ci',        flag: '--ci',        off: null },
  { key: 'git',       flag: null,          off: '--no-git' },
]

const INITIAL_STATE: StackState = {
  monorepo: 'turborepo',
  frontend: 'next.js',
  backend:  'nest.js',
  database: 'postgresql',
  orm:      'prisma',
  styling:  'tailwind',
  api:      'rest',
  auth:     'none',
  pm:       'pnpm',
}

const INITIAL_FLAGS: FlagState = {
  eslint:    true,
  prettier:  true,
  docker:    true,
  turbopack: false,
  ci:        false,
  git:       true,
}

// Presets — copied verbatim from the CLI's BUILTIN_PRESETS (src/core/presets.ts)
type Preset = { icon: typeof Rocket; tagline: string; state: StackState; flags: FlagState }
const PRESETS: Record<string, Preset> = {
  'saas-starter': {
    icon: Rocket, tagline: 'Next.js + NestJS + Postgres + Prisma',
    state: { monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'postgresql', orm: 'prisma', styling: 'tailwind', api: 'rest', auth: 'none', pm: 'pnpm' },
    flags: { eslint: true, prettier: true, docker: true, turbopack: false, ci: false, git: true },
  },
  'ecommerce': {
    icon: ShoppingCart, tagline: 'React + Express + MongoDB',
    state: { monorepo: 'turborepo', frontend: 'react', backend: 'express', database: 'mongodb', orm: 'mongoose', styling: 'tailwind', api: 'rest', auth: 'none', pm: 'npm' },
    flags: { eslint: true, prettier: true, docker: true, turbopack: false, ci: false, git: true },
  },
  'minimal': {
    icon: FlaskConical, tagline: 'Bare-bones React + Express',
    state: { monorepo: 'turborepo', frontend: 'react', backend: 'express', database: 'postgresql', orm: 'none', styling: 'css', api: 'rest', auth: 'none', pm: 'npm' },
    flags: { eslint: false, prettier: false, docker: false, turbopack: false, ci: false, git: true },
  },
}

// The 8 official template keys that actually exist today (create-fs-app-templates/registry.json).
// Format matches getTemplateKey() in the CLI: `${monorepo}-${frontend}-${backend}-${database}-${orm}`
const OFFICIAL_KEYS = [
  'turborepo-nextjs-nestjs-postgresql-prisma',
  'turborepo-nextjs-express-postgresql-prisma',
  'turborepo-nextjs-nestjs-mongodb-mongoose',
  'turborepo-nextjs-express-mongodb-mongoose',
  'turborepo-react-nestjs-postgresql-prisma',
  'turborepo-react-express-postgresql-prisma',
  'turborepo-react-nestjs-mongodb-mongoose',
  'turborepo-react-express-mongodb-mongoose',
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** The only real coercion the CLI performs (src/index.ts buildConfigFromOptions):
 *  --turbopack is silently dropped unless --frontend next.js is also set. */
function applyCompatibility(s: StackState, flags: FlagState): [StackState, FlagState] {
  const nf = { ...flags }
  if (s.frontend !== 'next.js') nf.turbopack = false
  return [{ ...s }, nf]
}

function templateKey(s: StackState): string {
  const fe = s.frontend.replace('.', '')
  const be = s.backend.replace('.', '')
  return `${s.monorepo}-${fe}-${be}-${s.database}-${s.orm}`.toLowerCase()
}

/** Mirrors getTemplate()'s 3-step resolution in src/core/template-registry.ts */
type Match = { status: 'exact' | 'closest' | 'none'; key?: string }
function matchTemplate(s: StackState): Match {
  const key = templateKey(s)
  if (OFFICIAL_KEYS.includes(key)) return { status: 'exact', key }

  const keyWithoutOrm = key.replace(`-${s.orm}`, '')
  const withoutOrmHit = OFFICIAL_KEYS.find(k => k === keyWithoutOrm)
  if (withoutOrmHit) return { status: 'closest', key: withoutOrmHit }

  const fe = s.frontend.replace('.', '')
  const be = s.backend.replace('.', '')
  const partial = `${s.monorepo}-${fe}-${be}`.toLowerCase()
  const prefixHit = OFFICIAL_KEYS.find(k => k.startsWith(partial))
  if (prefixHit) return { status: 'closest', key: prefixHit }

  return { status: 'none' }
}

function buildCommand(state: StackState, flags: FlagState, pm: string): string {
  const pmCmd: Record<string, string> = { npm: 'npx create-fs-app', pnpm: 'pnpm create fs-app', yarn: 'yarn create fs-app' }
  const base = `${pmCmd[pm] ?? 'npx create-fs-app'} my-app`

  const parts: string[] = []
  for (const cat of CATS) {
    // orm 'none' means "omit --orm" — the CLI has no --orm none value; passing it would error.
    if (cat.key === 'orm' && state.orm === 'none') continue
    parts.push(`${cat.flag} ${state[cat.key]}`)
  }
  for (const fd of FLAGS_DEF) {
    if (flags[fd.key] && fd.flag) parts.push(fd.flag)
    else if (!flags[fd.key] && fd.off) parts.push(fd.off)
  }

  return base + ' \\\n    ' + parts.join(' \\\n    ')
}

function colorizeCommand(cmd: string): string {
  return cmd
    .replace(/--[\w-]+(?=\s|$)/g, m => `<span class="flag">${m}</span>`)
    .replace(/(?<=<\/span>\s)([\w.@/-]+)(?=\s|$|\s\\)/g, m => `<span class="v">${m}</span>`)
    .replace(/\\/g, m => `<span class="p">${m}</span>`)
}

function buildTree(state: StackState): string {
  const c = (cls: string, t: string) => `<span class="${cls}">${t}</span>`
  const dir = (name: string) => c('tree-dir', name)
  const file = (name: string) => c('tree-file', name)
  const dim = (t: string) => c('tree-dim', t)

  const hasTurbo = state.monorepo === 'turborepo'

  const frontendDir = `frontend (${state.frontend})`
  const backendDir = `backend (${state.backend})`
  const ormFiles: string[] = []

  if (state.orm === 'prisma')   ormFiles.push('prisma/schema.prisma')
  if (state.orm === 'drizzle')  ormFiles.push('drizzle.config.ts', 'schema/')
  if (state.orm === 'mongoose') ormFiles.push('models/')
  if (state.orm === 'typeorm')  ormFiles.push('entities/', 'data-source.ts')

  const lines: string[] = [
    `${file('my-app/')}`,
    `├── ${dir('apps/')}`,
    `│   ├── ${dir(frontendDir + '/')}`,
    `│   │   ├── ${file('src/')}`,
    `│   │   └── ${file('package.json')}`,
    `│   └── ${dir(backendDir + '/')}`,
    `│       ├── ${file('src/')}`,
    ...ormFiles.map(f => `│       ├── ${dim(f)}`),
    `│       └── ${file('package.json')}`,
    `├── ${dir('packages/')}`,
    `│   ├── ${dir('eslint-config/')}`,
    `│   └── ${dir('typescript-config/')}`,
    hasTurbo
      ? `├── ${file('turbo.json')}`
      : `├── ${file('nx.json')}    ${dim('# no Nx templates exist yet — placeholder only')}`,
    `├── ${file('docker-compose.yml')}`,
    `└── ${file('package.json')}`,
  ].filter(Boolean)

  return lines.join('\n')
}

const MATCH_COPY: Record<Match['status'], { icon: typeof Target; label: string }> = {
  exact:   { icon: Target,  label: 'Exact match!' },
  closest: { icon: Compass, label: 'Closest match' },
  none:    { icon: Ghost,   label: 'Uncharted territory' },
}

const ROLLS = 14

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function Configurator() {
  const [state, setState] = useState<StackState>(INITIAL_STATE)
  const [flags, setFlags] = useState<FlagState>(INITIAL_FLAGS)
  const [cmdCopied, setCmdCopied] = useState(false)
  const [activePreset, setActivePreset] = useState<string | null>('saas-starter')
  const [rolling, setRolling] = useState(false)
  const [diceFace, setDiceFace] = useState(4)
  const [settled, setSettled] = useState(false)
  const rollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function select(key: StateKey, val: string) {
    const next = { ...state, [key]: val }
    const [ns, nf] = applyCompatibility(next, flags)
    setState(ns)
    setFlags(nf)
    setActivePreset(null)
  }

  function toggleFlag(key: FlagKey) {
    const next = { ...flags, [key]: !flags[key] }
    const [ns, nf] = applyCompatibility(state, next)
    setState(ns)
    setFlags(nf)
    setActivePreset(null)
  }

  function loadPreset(name: string) {
    const p = PRESETS[name]
    if (!p) return
    setState(p.state)
    setFlags(p.flags)
    setActivePreset(name)
  }

  function reset() {
    setState(INITIAL_STATE)
    setFlags(INITIAL_FLAGS)
    setActivePreset('saas-starter')
  }

  const randomize = useCallback(() => {
    if (rollTimer.current) return
    setSettled(false)
    setRolling(true)

    for (let n = 0; n < ROLLS; n++) {
      const delay = 40 + n * n * 2.6
      rollTimer.current = setTimeout(() => {
        setDiceFace(Math.floor(Math.random() * 6))
        setState(prev => {
          const rolled: StackState = { ...prev }
          for (const cat of CATS) {
            rolled[cat.key] = cat.opts[Math.floor(Math.random() * cat.opts.length)]
          }
          rolled.pm = ['npm','pnpm','yarn'][Math.floor(Math.random() * 3)]
          const [ns] = applyCompatibility(rolled, flags)
          return ns
        })
        if (n === ROLLS - 1) {
          setTimeout(() => {
            setRolling(false)
            setSettled(true)
            setTimeout(() => setSettled(false), 700)
            rollTimer.current = null
          }, 60)
        }
      }, delay)
    }
    setActivePreset(null)
  }, [flags])

  function copyCmd() {
    const raw = buildCommand(state, flags, state.pm).replace(/<[^>]+>/g, '')
    navigator.clipboard?.writeText(raw)
    setCmdCopied(true)
    setTimeout(() => setCmdCopied(false), 1100)
  }

  const colorizedCmd = colorizeCommand(buildCommand(state, flags, state.pm))
  const treeHtml = buildTree(state)
  const match = matchTemplate(state)
  const MatchIcon = MATCH_COPY[match.status].icon
  const DiceIcon = DICE_FACES[diceFace]

  return (
    <section className="sec builder-sec" id="configurator">
      <div className="builder-head">
        <div className="hero-meta-row">
          <span className="pill">interactive · client-side only</span>
          <span className="sep">/</span>
          <span>8 official templates</span>
        </div>
        <h1 className="builder-title">Stack Builder</h1>
        <p className="builder-sub">Mix and match your stack, or hit <b>randomize</b> and see what you get. Every combo generates a real, copy-pasteable command.</p>
      </div>

      <div className="preset-row">
        {Object.entries(PRESETS).map(([name, p]) => {
          const Icon = p.icon
          return (
            <button
              key={name}
              className={`preset-card${activePreset === name ? ' active' : ''}`}
              onClick={() => loadPreset(name)}
            >
              <Icon className="preset-icon" size={20} strokeWidth={1.75} />
              <span className="preset-name">{name}</span>
              <span className="preset-tagline">{p.tagline}</span>
            </button>
          )
        })}
        <button className="preset-card preset-random" onClick={randomize}>
          <DiceIcon className={`preset-icon${rolling ? ' rolling' : ''}`} size={20} strokeWidth={1.75} />
          <span className="preset-name">surprise me</span>
          <span className="preset-tagline">randomize the whole stack</span>
        </button>
      </div>

      <div className="cfg">
        <div className={`cfg-list${rolling ? ' cfg-list-rolling' : ''}${settled ? ' cfg-list-settled' : ''}`}>
          {CATS.map(cat => (
            <div key={cat.key} className="cfg-row" style={{ ['--catColor' as string]: cat.color }}>
              <div className="cfg-row-label">
                <span className="cfg-row-dot" />
                <span>{cat.label}</span>
                <span className="cfg-row-flag">{cat.flag}</span>
              </div>
              <div className="cfg-row-opts">
                {cat.opts.map(opt => (
                  <button
                    key={opt}
                    className={state[cat.key] === opt ? 'sel' : ''}
                    onClick={() => select(cat.key, opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="cfg-row" style={{ ['--catColor' as string]: 'var(--cyan)' }}>
            <div className="cfg-row-label">
              <span className="cfg-row-dot" />
              <span>package manager</span>
              <span className="cfg-row-flag">--package-manager</span>
            </div>
            <div className="cfg-row-opts">
              {['npm','pnpm','yarn'].map(p => (
                <button
                  key={p}
                  className={state.pm === p ? 'sel' : ''}
                  onClick={() => select('pm', p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="cfg-row" style={{ ['--catColor' as string]: 'var(--green)' }}>
            <div className="cfg-row-label">
              <span className="cfg-row-dot" />
              <span>flags</span>
              <span className="cfg-row-flag">boolean</span>
            </div>
            <div className="cfg-row-opts cfg-row-flags">
              {FLAGS_DEF.map(fd => (
                <button
                  key={fd.key}
                  className={flags[fd.key] ? 'sel' : ''}
                  onClick={() => toggleFlag(fd.key)}
                  title={flags[fd.key] ? (fd.flag ?? '') : (fd.off ?? '')}
                >
                  <span className="ft-dot">{flags[fd.key] ? '●' : '○'}</span>
                  {fd.key}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`term cfg-term cfg-term-${match.status}`}>
          <div className="term-bar">
            <Badge variant="outline" className={`match-badge match-badge-${match.status}`}>
              <MatchIcon size={13} strokeWidth={2} />
              {MATCH_COPY[match.status].label}
            </Badge>
            <div className="term-bar-actions">
              <Button variant="outline" size="sm" className={`term-copy${cmdCopied ? ' copied' : ''}`} onClick={copyCmd}>
                {cmdCopied ? <Check size={12} /> : <Copy size={12} />}
                {cmdCopied ? 'copied' : 'copy'}
              </Button>
              <Button variant="outline" size="sm" className="term-copy" onClick={reset}>
                <RotateCcw size={12} />
                reset
              </Button>
            </div>
          </div>
          {match.status === 'closest' && (
            <div className="cfg-term-note">closest: <code>{match.key}</code></div>
          )}
          <div className="term-body">
            <div className="term-cmd">
              <span className="prompt">$</span>{' '}
              <span dangerouslySetInnerHTML={{ __html: colorizedCmd }} />
            </div>
          </div>
          <div className="term-divider">
            <span className="term-bar-label">_ generated structure</span>
          </div>
          <div className="term-body term-tree">
            <pre dangerouslySetInnerHTML={{ __html: treeHtml }} />
          </div>
        </div>
      </div>
    </section>
  )
}

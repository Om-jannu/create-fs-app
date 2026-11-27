'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Copy, Check } from 'lucide-react'

interface Template {
  key: string
  desc: string
  chips: string[]
  author: string
  avatar: string
}

const TEMPLATES: Template[] = [
  {
    key: 'turborepo-nextjs-nestjs-postgresql-prisma',
    desc: 'Next.js 16 App Router + NestJS 11 REST API + PostgreSQL 16 + Prisma 5',
    chips: ['next.js 16', 'nestjs 11', 'postgresql 16', 'prisma 5', 'tailwind v4', 'swagger'],
    author: 'Om-jannu',
    avatar: 'https://avatars.githubusercontent.com/u/89771105?v=4',
  },
  {
    key: 'turborepo-nextjs-express-postgresql-prisma',
    desc: 'Next.js 15 App Router + Express 4 REST API + PostgreSQL 16 + Prisma 5',
    chips: ['next.js 15', 'express 4', 'postgresql 16', 'prisma 5', 'tailwind v4', 'zod'],
    author: 'Om-jannu',
    avatar: 'https://avatars.githubusercontent.com/u/89771105?v=4',
  },
  {
    key: 'turborepo-react-express-mongodb-mongoose',
    desc: 'React 19 (Vite) SPA + Express 4 REST API + MongoDB 7 + Mongoose 8',
    chips: ['react 19', 'vite', 'express 4', 'mongodb 7', 'mongoose 8', 'tailwind v4', 'zod'],
    author: 'Om-jannu',
    avatar: 'https://avatars.githubusercontent.com/u/89771105?v=4',
  },
  {
    key: 'turborepo-nextjs-express-mongodb-mongoose',
    desc: 'Next.js 15 App Router + Express 4 REST API + MongoDB 7 + Mongoose 8',
    chips: ['next.js 15', 'express 4', 'mongodb 7', 'mongoose 8', 'tailwind v4', 'zod'],
    author: 'Om-jannu',
    avatar: 'https://avatars.githubusercontent.com/u/89771105?v=4',
  },
  {
    key: 'turborepo-nextjs-nestjs-mongodb-mongoose',
    desc: 'Next.js 16 App Router + NestJS 11 REST API + MongoDB 7 + Mongoose 8',
    chips: ['next.js 16', 'nestjs 11', 'mongodb 7', 'mongoose 8', 'tailwind v4', 'swagger'],
    author: 'Om-jannu',
    avatar: 'https://avatars.githubusercontent.com/u/89771105?v=4',
  },
  {
    key: 'turborepo-react-nestjs-postgresql-prisma',
    desc: 'React 19 (Vite) SPA + NestJS 11 REST API + PostgreSQL 16 + Prisma 5',
    chips: ['react 19', 'vite', 'nestjs 11', 'postgresql 16', 'prisma 5', 'swagger'],
    author: 'Om-jannu',
    avatar: 'https://avatars.githubusercontent.com/u/89771105?v=4',
  },
  {
    key: 'turborepo-react-express-postgresql-prisma',
    desc: 'React 19 (Vite) SPA + Express 4 REST API + PostgreSQL 16 + Prisma 5',
    chips: ['react 19', 'vite', 'express 4', 'postgresql 16', 'prisma 5', 'tailwind v4'],
    author: 'Om-jannu',
    avatar: 'https://avatars.githubusercontent.com/u/89771105?v=4',
  },
  {
    key: 'turborepo-react-nestjs-mongodb-mongoose',
    desc: 'React 19 (Vite) SPA + NestJS 11 REST API + MongoDB 7 + Mongoose 8',
    chips: ['react 19', 'vite', 'nestjs 11', 'mongodb 7', 'mongoose 8', 'swagger'],
    author: 'Om-jannu',
    avatar: 'https://avatars.githubusercontent.com/u/89771105?v=4',
  },
]

export default function TemplateGrid() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  async function handleCopy(key: string) {
    const cmd = `npx create-fs-app my-app --template ${key}`
    try { await navigator.clipboard.writeText(cmd) } catch { /* ignore */ }
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(p => (p === key ? null : p)), 1400)
  }

  return (
    <>
      <div className="tpl-list">
        {TEMPLATES.map(t => (
          <div key={t.key} className="tpl-row">
            <div className="tpl-row-main">
              <div className="tpl-row-head">
                <span className="tpl-badge tpl-badge-official">✦ official</span>
                <h3>{t.key.replace(/^turborepo-/, '')}</h3>
              </div>
              <p>{t.desc}</p>
              <div className="tpl-chips">
                {t.chips.map(chip => <span key={chip}>{chip}</span>)}
              </div>
            </div>
            <div className="tpl-row-side">
              <div className="tpl-author">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.avatar} alt={t.author} className="av" />
                <b>{t.author}</b>
              </div>
              <Button
                variant="outline" size="sm"
                className={`tpl-use${copiedKey === t.key ? ' copied' : ''}`}
                onClick={() => handleCopy(t.key)}
              >
                {copiedKey === t.key ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === t.key ? 'copied' : 'use template'}
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="tpl-cta">
        <div>
          <h3>Missing a stack?</h3>
          <p>Contribute an official template or share your own. Community templates are welcomed.</p>
        </div>
        <a
          href="https://github.com/Om-jannu/create-fs-app-templates"
          target="_blank"
          rel="noopener noreferrer"
        >
          contribute a template ↗
        </a>
      </div>
    </>
  )
}

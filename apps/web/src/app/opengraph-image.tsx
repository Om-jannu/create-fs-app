import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getTemplates } from '@/lib/registry';
import { OG_ALT, OG_SIZE } from '@/lib/og';
import { layerRows, nodeRange } from '@/lib/stack';
import { CLI_NODE, SITE_NAME, TAGLINE } from '@/lib/site';
import type { LayerKey } from '@/lib/types';

const templates = getTemplates();
const template = templates[0];

export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = 'image/png';

const GROUND = '#ece6d6';
const INK = '#23262b';
const INK_2 = '#4a4a44';
const ON_INK = '#ece6d6';
const ORANGE = '#ff7a52';
const RULE = 3;

// Flat versions of the HatchDefs lithology fills (satori has no SVG patterns).
const FILL: Record<LayerKey, string> = {
  frontend: '#d9c49a',
  packages: '#b9b7aa',
  backend: '#ff7a52',
  orm: '#2ec4b6',
  database: '#3b3f45',
};
// One stripe colour per layer, drawn as thin horizontal bands.
const STRIPE: Record<LayerKey, string> = {
  frontend: '#8a5a2b',
  packages: INK,
  backend: INK,
  orm: INK,
  database: '#8a8f86',
};
// Thin layers get 3 (not the site's 2) so their two text lines fit at this size.
const WEIGHT: Record<LayerKey, number> = { frontend: 5, packages: 3, backend: 5, orm: 3, database: 4 };

export default async function Image() {
  const [display, mono] = await Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/BarlowCondensed-Bold.ttf')),
    readFile(join(process.cwd(), 'assets/fonts/JetBrainsMono-Bold.ttf')),
  ]);
  const rows = layerRows(template, { docker: true });
  const cells = [
    { label: 'Templates', value: `${templates.length} official` },
    { label: 'Layers', value: String(rows.length) },
    { label: 'Node', value: nodeRange(template.node ?? CLI_NODE) },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          background: GROUND,
          color: INK,
          fontFamily: 'JetBrains Mono',
          position: 'relative',
        }}
      >
        {/* Left column */}
        <div
          style={{
            width: 640,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            padding: '44px 56px 0 64px',
            borderRight: `${RULE}px solid ${INK}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <svg width="44" height="45" viewBox="126 106 260 268">
                <polygon points="140,360 372,360 256,280" fill="#2ec4b6" />
                <polygon points="256,120 140,360 256,280" fill="#c2a173" />
                <polygon points="256,120 372,360 256,280" fill="#ff7a52" />
                <polygon
                  points="256,120 140,360 372,360"
                  fill="none"
                  stroke="#0c0c0d"
                  strokeWidth="16"
                  strokeLinejoin="round"
                />
                <path
                  d="M256 120V280M140 360L256 280M372 360L256 280"
                  stroke="#0c0c0d"
                  strokeWidth="8"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
              <div style={{ fontFamily: 'Barlow Condensed', fontSize: 40, lineHeight: 1 }}>{SITE_NAME}</div>
            </div>
          </div>

          <div
            style={{
              marginTop: 36,
              fontFamily: 'Barlow Condensed',
              fontSize: 74,
              lineHeight: 0.98,
              letterSpacing: '-0.01em',
              display: 'flex',
            }}
          >
            A frontend, a backend and a database. One command.
          </div>
          <div style={{ marginTop: 18, fontFamily: 'Barlow Condensed', fontSize: 32, color: INK_2, display: 'flex' }}>
            {TAGLINE}
          </div>
        </div>

        {/* The command bar breaks past the column rule, as on the home page. */}
        <div
          style={{
            position: 'absolute',
            left: 64,
            bottom: 56,
            width: 700,
            display: 'flex',
            alignItems: 'center',
            background: INK,
            color: ON_INK,
            padding: '20px 26px',
            fontSize: 30,
          }}
        >
          <span>npx create-fs-app@latest&nbsp;</span>
          <span style={{ color: ORANGE }}>my-app</span>
        </div>

        {/* Right column: log header over the core */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '56px 64px 152px 56px' }}>
          <div style={{ display: 'flex', border: `${RULE}px solid ${INK}` }}>
            {cells.map((cell, i) => (
              <div
                key={cell.label}
                style={{
                  ...(i === 0 ? { flex: 1 } : {}),
                  display: 'flex',
                  flexDirection: 'column',
                  padding: '8px 12px',
                  borderLeft: i === 0 ? 'none' : `${RULE}px solid ${INK}`,
                }}
              >
                <div style={{ fontSize: 12, color: INK_2, letterSpacing: '0.14em' }}>{cell.label.toUpperCase()}</div>
                <div style={{ fontSize: 20, marginTop: 4 }}>{cell.value}</div>
              </div>
            ))}
          </div>

          <div style={{ flex: 1, display: 'flex', marginTop: 20 }}>
            <div
              style={{
                width: 120,
                display: 'flex',
                flexDirection: 'column',
                border: `${RULE}px solid ${INK}`,
              }}
            >
              {rows.map((row, i) => (
                <div
                  key={row.layer}
                  style={{
                    flex: WEIGHT[row.layer],
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-around',
                    background: FILL[row.layer],
                    borderTop: i === 0 ? 'none' : `${RULE}px solid ${INK}`,
                  }}
                >
                  {Array.from({ length: WEIGHT[row.layer] - 1 }, (_, s) => (
                    <div key={s} style={{ height: 2, background: STRIPE[row.layer] }} />
                  ))}
                </div>
              ))}
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              {rows.map((row, i) => (
                <div
                  key={row.layer}
                  style={{
                    flex: WEIGHT[row.layer],
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    paddingLeft: 16,
                    borderTop: i === 0 ? `${RULE}px solid transparent` : `1px dashed ${INK_2}`,
                  }}
                >
                  <div style={{ fontSize: 18 }}>{row.path}</div>
                  {row.name || row.port ? (
                    <div style={{ fontSize: 14, color: INK_2, marginTop: 3 }}>
                      {[row.name, row.port].filter(Boolean).join(' · ')}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Barlow Condensed', data: display, style: 'normal', weight: 700 },
        { name: 'JetBrains Mono', data: mono, style: 'normal', weight: 700 },
      ],
    },
  );
}

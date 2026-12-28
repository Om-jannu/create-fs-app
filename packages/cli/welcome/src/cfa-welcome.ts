/**
 * <cfa-welcome>: the start page create-fs-app adds to generated projects.
 *
 * Framework-agnostic custom element, no runtime dependencies, Shadow DOM.
 * Inputs: `stack` (JSON attribute or property, written by the CLI at scaffold time),
 * `api` (backend base URL), optional `timeout` (ms), `heading-level` (1-5),
 * `font-src` (URL of the bundled display face, "none" for system fonts only),
 * `theme` ("light" | "dark", default follows prefers-color-scheme).
 * It only ever calls the project's own backend. Nothing is stored or tracked.
 */

type Route = [method: string, path: string, note?: string];
interface Layer { name: string; version?: string; path?: string; port?: number; notes?: string[] }
export interface Stack {
  name: string;
  packageManager?: string;
  monorepo?: string;
  node?: string;
  entry?: string;
  docker?: boolean;
  auth?: string | null;
  frontend: Layer;
  backend: Layer & { routes?: Route[]; routesFile?: string; docs?: string | null; health?: string; probe?: string | null };
  orm?: Layer & { schema?: string; setup?: string | null };
  /** `blocksStart`: the backend waits for the database before it listens (NestJS + Mongoose), so "backend down" usually means the database is stopped. */
  database: Layer & { kind: string; service?: string; env?: string; file?: string; blocksStart?: boolean };
}
type St = 'wait' | 'ok' | 'down' | 'unknown' | 'cors' | 'timeout' | 'error' | 'none';
interface Res { s: St; ms?: number; code?: number; body?: unknown }

const GITHUB = 'https://github.com/Om-jannu/create-fs-app';
const DOCS = 'https://create-fs-app.vercel.app/docs';
const FONT = "'CFA Display','Barlow Condensed','Avenir Next Condensed','Roboto Condensed','Arial Narrow',sans-serif";

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** Paths may break after a slash instead of mid-name on narrow screens. */
const code = (v: unknown) => `<code>${esc(v).replace(/\//g, '/<wbr>')}</code>`;
let uid = 0;
let fontLoaded = false;

/** GET `url`; tells a closed port from a CORS block by retrying as an opaque request. */
async function probe(url: string, ms: number): Promise<Res> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  const t0 = performance.now();
  try {
    const r = await fetch(url, { signal: ac.signal, cache: 'no-store', headers: { accept: 'application/json' } });
    const took = Math.round(performance.now() - t0);
    const body = r.ok ? await r.json().catch(() => null) : null;
    return { s: r.ok ? 'ok' : 'error', code: r.status, ms: took, body };
  } catch {
    if (ac.signal.aborted) return { s: 'timeout' };
    try {
      await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(ms) });
      return { s: 'cors' };
    } catch {
      return { s: 'down' };
    }
  } finally {
    clearTimeout(timer);
  }
}

const CSS = `
:host{--ground:#ece6d6;--sunk:#e3dcc9;--text:#23262b;--text2:#4a4a44;--muted:#5e5c54;--line:#23262b;--soft:#9b9584;--ok:#1a6b43;--err:#a33a1c;--slip:#23262b;--on-slip:#ece6d6;--on-slip-2:#b9b2a0;--sel:#d9c49a;
display:block;min-height:100vh;min-height:100dvh;background:var(--ground);color:var(--text);color-scheme:light;
font:400 1.0625rem/1.55 'Iowan Old Style','Source Serif 4',Charter,Georgia,serif;-webkit-text-size-adjust:100%}
:host([hidden]){display:none}
@media (prefers-color-scheme:dark){:host(:not([theme=light])){--ground:#1c1f23;--sunk:#272b30;--text:#ece6d6;--text2:#c9c2b0;--muted:#a8a191;--line:#cfc8b6;--soft:#6d6b63;--ok:#6cc596;--err:#ff9b94;--slip:#ece6d6;--on-slip:#23262b;--on-slip-2:#4a4a44;--sel:#ff7a52;color-scheme:dark}}
:host([theme=dark]){--ground:#1c1f23;--sunk:#272b30;--text:#ece6d6;--text2:#c9c2b0;--muted:#a8a191;--line:#cfc8b6;--soft:#6d6b63;--ok:#6cc596;--err:#ff9b94;--slip:#ece6d6;--on-slip:#23262b;--on-slip-2:#4a4a44;--sel:#ff7a52;color-scheme:dark}
*{box-sizing:border-box;margin:0;padding:0}
::selection{background:var(--sel);color:#23262b}
.w{container-type:inline-size;min-height:inherit}
.d{font-family:${FONT};font-weight:700;font-stretch:condensed;letter-spacing:-.015em;line-height:1}
code,.m{font-family:ui-monospace,'SF Mono',SFMono-Regular,Menlo,Consolas,monospace;font-size:.8125rem;font-variant-numeric:tabular-nums}
a{color:inherit;text-decoration:underline 1.5px;text-underline-offset:3px}
a:hover{text-decoration-color:#ff7a52}
:focus-visible{outline:2px solid var(--text);outline-offset:3px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.pad{padding-inline:clamp(20px,4cqi,56px);max-width:1440px;margin-inline:auto}
.hd{border-bottom:1.5px solid var(--line)}
.hd .pad{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:center;justify-content:space-between;padding-block:16px}
.brand{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.brand b{font-size:1.375rem}
.brand svg{flex:none;color:var(--text)}
.brand .m,.credit{color:var(--muted)}
.credit{font-size:.875rem}
.credit a,.credit button{color:var(--text)}
.lk{font:inherit;background:none;border:0;cursor:pointer;text-decoration:underline 1.5px;text-underline-offset:3px}
.lk:hover{text-decoration-color:#ff7a52}
.jump{display:none;color:var(--err);font-weight:600}
.rm{border:1.5px dashed var(--soft);padding:12px 16px;margin-top:20px;font-size:.9375rem;max-width:72ch}
main,.main{display:block;padding-block:clamp(24px,3cqi,40px) 40px}
.top{display:flex;flex-wrap:wrap;gap:20px 40px;justify-content:space-between;align-items:flex-end}
h1.d,.hl{font-size:clamp(2.5rem,1.2rem + 4cqi,4rem);line-height:.98;overflow-wrap:anywhere;text-wrap:balance}
.lede{font-size:clamp(1.0625rem,1rem + .3cqi,1.1875rem);line-height:1.45;margin-top:12px;max-width:62ch;color:var(--text2)}
.lede code,.next code,.fix code,.note code,.rm code{background:var(--sunk);color:var(--text);padding:1px 5px;overflow-wrap:anywhere}
.sum{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center}
.sq{display:inline-flex;gap:6px}
.q{display:inline-block;width:10px;height:10px;border:1.5px solid var(--line);flex:none}
.q.ok{background:var(--ok);border-color:var(--ok)}
.q.down{background:var(--err);border-color:var(--err)}
.q.wait{animation:bl 1.2s steps(2,start) infinite}
.q.unknown{border-style:dashed;border-color:var(--soft)}
@keyframes bl{50%{background:var(--line)}}
.btn{font:700 .75rem/1 ui-monospace,'SF Mono',Menlo,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--text);background:transparent;border:1.5px solid var(--line);padding:10px 16px;min-width:7.5em;min-height:40px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none}
.btn:hover,.btn[data-done]{background:var(--text);color:var(--ground);border-color:var(--text)}
.btn[aria-disabled=true]{cursor:progress}
.grid{display:grid;grid-template-columns:minmax(0,1fr) 48px minmax(0,1.3fr) 48px minmax(0,1.1fr);margin-top:clamp(24px,2.6cqi,36px)}
.p{border:1.5px solid var(--line);display:flex;flex-direction:column;min-width:0}
.p[data-s=down]{border-color:var(--err)}
.strip{display:block;width:100%;height:14px;border-bottom:1.5px solid var(--line)}
.p[data-s=down] .strip{border-bottom-color:var(--err)}
.in{padding:18px 20px 20px;display:flex;flex-direction:column;gap:12px;flex:1}
.in h2,.in h3,.in h4,.in h5,.in h6{font-size:clamp(1.625rem,1.2rem + 1cqi,1.875rem)}
.role{color:var(--muted);margin-top:-4px}
.nw{white-space:nowrap;overflow-wrap:anywhere}
.state{display:flex;gap:8px;align-items:baseline;font-weight:600;font-size:.9375rem;line-height:1.4}
.state .m{font-weight:700}
.state .q{transform:translateY(1px)}
.state.down{color:var(--err)}
.state.unknown,.state.wait{color:var(--muted)}
.p p{font-size:.9375rem;line-height:1.45}
.note{color:var(--text2)}
table{border-collapse:collapse;width:100%}
th,td{padding:7px 0;border-bottom:1.5px dashed var(--soft);text-align:left;vertical-align:baseline}
td+td{padding-left:12px}
td:first-child{font-weight:700;width:5.5em}
td:last-child{text-align:right;color:var(--muted)}
td.bad{color:var(--err)}
.fix{display:flex;flex-direction:column;gap:10px;border-top:1.5px solid var(--err);padding-top:12px}
.fix>p{font-size:.9375rem}
.fix.aux{border-top-color:var(--line)}
.slip{background:var(--slip);color:var(--on-slip);display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;padding:10px 10px 10px 14px}
.slip code{font-size:.875rem;font-weight:600;white-space:pre-wrap;overflow-wrap:break-word;flex:1 1 12ch;min-width:0;background:none;color:inherit;padding:0}
.slip .btn{color:var(--on-slip);border-color:var(--on-slip);min-height:34px;min-width:5.5em;padding:7px 10px}
.slip .btn:hover,.slip .btn[data-done]{background:var(--on-slip);color:var(--slip)}
.slip:has(.btn:focus-visible){outline:2px solid var(--text);outline-offset:2px}
.slip .btn:focus-visible{outline-color:var(--on-slip);outline-offset:-5px}
.then{color:var(--text2)}
.wire{position:relative;min-height:28px}
.wire svg{position:absolute;overflow:visible}
.wire .h{left:0;width:100%;top:calc(50% - 6px)}
.wire .v{top:0;height:100%;left:calc(50% - 6px)}
.wire line{stroke:var(--line);stroke-width:1.5px;vector-effect:non-scaling-stroke}
.wire .v{display:none}
.wire[data-s=wait] line{stroke-dasharray:6 6;animation:mv .9s linear infinite}
.wire[data-s=down] line{stroke:var(--err);stroke-dasharray:7 5;stroke-width:2px}
.wire[data-s=unknown] line{stroke:var(--soft);stroke-dasharray:2 6}
@keyframes mv{to{stroke-dashoffset:-12}}
.next{display:flex;flex-wrap:wrap;gap:10px 28px;align-items:baseline;margin-top:24px;padding-top:16px;border-top:1.5px dashed var(--soft)}
.next h2,.next h3,.next h4,.next h5,.next h6{font:700 .6875rem/1.4 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.next{flex-wrap:nowrap}
.next ul{list-style:none;display:flex;flex-wrap:wrap;gap:10px 28px;font-size:.9375rem;flex:1;min-width:0}
@container (max-width:999px){
.grid{grid-template-columns:minmax(0,1fr)}
.wire{height:32px;min-height:0}
.wire .h{display:none}.wire .v{display:block}
.jump{display:inline;flex-basis:100%;text-align:left;order:3}
.sum{width:100%}
}
@container (max-width:479px){.sum .btn{margin-left:auto}.next{flex-direction:column}.next ul{flex-direction:column}}
@container (max-width:20rem){.nw{white-space:normal}table{table-layout:fixed}td:first-child{width:auto}td{overflow-wrap:anywhere}td+td{padding-left:8px}}
@media (prefers-reduced-motion:reduce){.wire[data-s=wait] line,.q.wait{animation:none}}
@media (forced-colors:active){.q.ok,.q.down{background:CanvasText}.slip{border:1.5px solid CanvasText}}
`;

const STATE_TEXT: Record<string, string> = { wait: 'Checking', ok: 'Connected', down: 'Not reachable', unknown: 'Unknown', cors: 'Blocked by CORS', timeout: 'No answer', error: 'Answered with an error' };

/** Server rendering (Next.js) evaluates this module without a DOM; the class only runs in the browser. */
const Base = (typeof HTMLElement === 'undefined' ? class {} : HTMLElement) as typeof HTMLElement;

export class CfaWelcome extends Base {
  static observedAttributes = ['stack', 'api', 'theme', 'heading-level'];
  #root: ShadowRoot;
  #id = `cfa${++uid}`;
  #stack: Stack | null = null;
  #be: Res = { s: 'wait' };
  #db: Res = { s: 'wait' };
  #docs: Res = { s: 'wait' };
  #gen = 0;
  #busy = false;
  #rm = false;
  /** Set on first connect. Upgrading server-rendered markup fires attributeChangedCallback for every attribute before connectedCallback; those must not start their own runs. */
  #up = false;
  #live!: HTMLElement;
  #view!: HTMLElement;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open' });
    this.#root.innerHTML = `<style>${CSS}</style><div class="w"></div><p class="sr" role="status" aria-live="polite"></p>`;
    this.#view = this.#root.querySelector('.w')!;
    this.#view.setAttribute('role', 'region');
    this.#view.setAttribute('aria-labelledby', `${this.#id}-h`);
    this.#live = this.#root.querySelector('[role=status]')!;
    this.#root.addEventListener('click', e => this.#click(e));
  }

  get stack(): Stack | null { return this.#stack; }
  /** React 19 and Vue pass props to a custom element as DOM properties when it has one, so `stack` also takes the JSON string and `api` reflects to its attribute. */
  set stack(v: Stack | string | null) {
    if (typeof v === 'string') { try { v = JSON.parse(v) as Stack; } catch { v = null; } }
    this.#stack = v ?? null; this.#render(); if (this.#up && this.isConnected) this.check();
  }
  get api(): string { return (this.getAttribute('api') || 'http://localhost:3001').replace(/\/$/, ''); }
  set api(v: string | null | undefined) { if (v) this.setAttribute('api', v); else this.removeAttribute('api'); }

  connectedCallback() {
    this.#up = true;
    this.#font();
    if (!this.#stack) this.#parse();
    this.#render();
    this.check();
  }

  attributeChangedCallback(name: string, old: string | null, val: string | null) {
    if (old === val || !this.#up || !this.isConnected) return;
    if (name === 'stack') this.#parse();
    this.#render();
    if (name === 'stack' || name === 'api') this.check();
  }

  #parse() {
    try { this.#stack = JSON.parse(this.getAttribute('stack') || 'null'); } catch { this.#stack = null; }
  }

  #font() {
    const src = this.getAttribute('font-src') ?? new URL('./cfa-welcome-display.woff2', import.meta.url).href;
    if (fontLoaded || src === 'none' || typeof FontFace === 'undefined') return;
    fontLoaded = true;
    const face = new FontFace('CFA Display', `url(${JSON.stringify(src)}) format('woff2')`, { weight: '700', display: 'swap' });
    face.load().then(f => document.fonts.add(f), () => {});
  }

  /** Re-run every check. Safe to call while a run is in flight; the older run is dropped. */
  async check(): Promise<void> {
    const s = this.#stack;
    if (!s) return;
    const gen = ++this.#gen;
    const ms = Number(this.getAttribute('timeout')) || 4000;
    this.#busy = true;
    this.#be = this.#db = { s: 'wait' };
    this.#docs = { s: s.backend.docs ? 'wait' : 'none' };
    this.#render();
    const api = this.api;
    const floor = new Promise(r => setTimeout(r, 450));
    const be = await probe(api + (s.backend.health || '/health'), ms);
    await floor;
    if (gen !== this.#gen) return;
    this.#be = be;
    if (be.s !== 'ok') {
      this.#db = { s: 'unknown' };
      if (s.backend.docs) this.#docs = { s: 'unknown' };
    } else {
      const reported = (be.body as { database?: unknown } | null)?.database;
      const dbCheck: Promise<Res> = typeof reported === 'string'
        ? Promise.resolve({ s: reported === 'ok' || reported === 'up' ? 'ok' : 'down', ms: be.ms, code: be.code })
        : s.backend.probe === null ? Promise.resolve({ s: 'unknown' })
        : probe(api + (s.backend.probe || '/users'), Math.max(ms * 3, 12000)).then(r => (
          r.s === 'ok' ? r : r.s === 'timeout' || (r.code ?? 0) >= 500 ? { ...r, s: 'down' } : { ...r, s: r.s === 'error' ? 'unknown' : r.s }));
      const docsCheck: Promise<Res> = s.backend.docs ? probe(api + s.backend.docs, ms) : Promise.resolve({ s: 'none' });
      const [db, docs] = await Promise.all([dbCheck, docsCheck]);
      if (gen !== this.#gen) return;
      this.#db = db;
      this.#docs = docs.s === 'ok' || docs.s === 'none' ? docs : { ...docs, s: 'error' };
    }
    this.#busy = false;
    this.#render();
    this.#say(this.#summary());
  }

  #count() { return 1 + +(this.#be.s === 'ok') + +(this.#db.s === 'ok'); }

  #summary() {
    const s = this.#stack!;
    const bad = [
      this.#be.s !== 'ok' && `${s.backend.name}: ${STATE_TEXT[this.#be.s].toLowerCase()}`,
      this.#db.s !== 'ok' && `${s.database.name}: ${STATE_TEXT[this.#db.s].toLowerCase()}`,
    ].filter(Boolean);
    return `Checks finished. ${this.#count()} of 3 connected.${bad.length ? ' ' + bad.join('. ') + '.' : ''}`;
  }

  #say(msg: string) {
    this.#live.textContent = '';
    setTimeout(() => { this.#live.textContent = msg; }, 60);
  }

  // An arrow field, not an async private method: minified `async#x(){}` does not parse in every engine.
  #click = async (e: Event) => {
    const t = (e.target as HTMLElement).closest('button');
    if (!t) return;
    if (t.dataset.act === 'check') {
      if (this.#busy) return;
      this.#say('Checking again');
      this.check();
    } else if (t.dataset.act === 'jump') {
      const target = this.#root.querySelector('.p[data-s=down]');
      const copy = target?.querySelector<HTMLElement>('[data-copy]');
      target?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      copy?.focus({ preventScroll: true });
    } else if (t.dataset.act === 'remove') {
      this.#rm = !this.#rm;
      this.#render();
    } else if (t.dataset.copy != null) {
      const text = t.dataset.copy;
      let ok: boolean;
      try { await navigator.clipboard.writeText(text); ok = true; } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;opacity:0';
        this.#root.appendChild(ta);
        ta.select();
        try { ok = document.execCommand('copy'); } catch { ok = false; }
        ta.remove();
        t.focus();
      }
      if (!ok) {
        const c = t.previousElementSibling;
        if (c) getSelection()?.selectAllChildren(c);
      }
      t.textContent = ok ? 'Copied' : 'Select and copy';
      t.toggleAttribute('data-done', ok);
      this.#say(ok ? `Copied: ${text}` : 'Copy failed. The command is selected; press Control or Command and C.');
      setTimeout(() => { t.textContent = 'Copy'; t.removeAttribute('data-done'); }, 2000);
    }
  };

  // ── Rendering ──────────────────────────────────────────────────────────────

  #render() {
    if (!this.isConnected && !this.#view.childElementCount) return;
    const s = this.#stack;
    const focusKey = (this.#root.activeElement as HTMLElement | null)?.dataset?.k;
    this.#view.innerHTML = s ? this.#page(s) : `<div class="pad main"><p>cfa-welcome: no stack description. Set the <code>stack</code> attribute.</p></div>`;
    if (focusKey) (this.#view.querySelector(`[data-k="${focusKey}"]`) as HTMLElement | null)?.focus();
  }

  #page(s: Stack) {
    const lvl = Math.min(Math.max(Number(this.getAttribute('heading-level')) || 1, 1), 5);
    const h = (n: number, cls: string, inner: string, id = '') => `<h${lvl + n} class="${cls}"${id ? ` id="${id}"` : ''}>${inner}</h${lvl + n}>`;
    const pm = s.packageManager || 'npm';
    const api = this.api;
    const host = api.replace(/^https?:\/\//, '');
    const n = this.#count();
    const waiting = this.#be.s === 'wait' || this.#db.s === 'wait';
    const sq = (st: St) => `<span class="q ${st === 'ok' ? 'ok' : st === 'wait' ? 'wait' : st === 'unknown' ? 'unknown' : 'down'}"></span>`;
    const meta = [s.monorepo && s.monorepo[0].toUpperCase() + s.monorepo.slice(1), pm, s.node && `Node ${s.node}`].filter(Boolean).join(' · ');
    const entry = s.entry || `${s.frontend.path || 'apps/frontend'}`;
    const id = this.#id;
    let ck = 0;

    const header = `<div class="hd"><div class="pad"><div class="brand">
<svg width="26" height="26" viewBox="0 0 512 512" aria-hidden="true"><polygon points="140,360 372,360 256,280" fill="#2ec4b6"/><polygon points="256,120 140,360 256,280" fill="#c2a173"/><polygon points="256,120 372,360 256,280" fill="#ff7a52"/><polygon points="256,120 140,360 372,360" fill="none" stroke="currentColor" stroke-width="18" stroke-linejoin="round"/></svg>
<b class="d">${esc(s.name)}</b>${meta ? `<span class="m">${esc(meta)}</span>` : ''}</div>
<p class="credit">Made with <a href="${GITHUB}" target="_blank" rel="noopener">create-fs-app</a> · <a href="${DOCS}" target="_blank" rel="noopener">Docs</a> · <button type="button" class="lk" data-act="remove" data-k="rm" aria-expanded="${this.#rm}" aria-controls="${id}-rm">Remove this page</button></p></div></div>`;

    const remove = `<div id="${id}-rm" class="rm"${this.#rm ? '' : ' hidden'}><p>Delete the <code>&lt;cfa-welcome&gt;</code> element and its import from ${code(entry)}, then put your own page there. Nothing else in the project uses it.</p></div>`;

    const top = `<div class="top"><div>${h(0, 'd hl', `${esc(s.name)} is running.`, `${id}-h`)}
<p class="lede">Edit ${code(entry)} to start. This page checks that the frontend, the backend and the database are connected.</p></div>
<div class="sum"><span class="sq" aria-hidden="true">${sq('ok')}${sq(this.#be.s)}${sq(this.#db.s)}</span><span class="m">${waiting ? 'Checking 3 parts…' : `${n} of 3 connected`}</span>
${!waiting && n < 3 ? `<button type="button" class="lk jump" data-act="jump" data-k="jump">Go to the fix for ${esc(this.#be.s !== 'ok' ? s.backend.name : s.database.name)}</button>` : ''}
<button type="button" class="btn" data-act="check" data-k="check"${this.#busy ? ' aria-disabled="true"' : ''}>${this.#busy ? 'Checking…' : 'Check again'}</button></div></div>`;

    const wire = (st: St) => {
      const w = st === 'ok' ? 'ok' : st === 'wait' ? 'wait' : st === 'unknown' ? 'unknown' : 'down';
      return `<div class="wire" data-s="${w}" aria-hidden="true"><svg class="h" height="12"><line x1="0" y1="1" x2="100%" y2="1"/><line x1="0" y1="11" x2="100%" y2="11"/></svg><svg class="v" width="12"><line x1="1" y1="0" x2="1" y2="100%"/><line x1="11" y1="0" x2="11" y2="100%"/></svg></div>`;
    };

    const strip = (kind: 'sand' | 'brick' | 'bed') => {
      const pid = `${id}-${kind}`;
      const pat = kind === 'sand'
        ? `<pattern id="${pid}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#d9c49a"/><circle cx="2" cy="2" r="1" fill="#8a5a2b"/><circle cx="6" cy="6" r="1" fill="#8a5a2b"/></pattern>`
        : kind === 'brick'
          ? `<pattern id="${pid}" width="16" height="14" patternUnits="userSpaceOnUse"><rect width="16" height="14" fill="#ff7a52"/><path d="M0 7.5H16M4 0V7M12 7V14" stroke="#23262b" stroke-width="1.2"/></pattern>`
          : `<pattern id="${pid}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#3b3f45"/><path d="M0 0V8" stroke="#8a8f86" stroke-width="1.5"/></pattern>`;
      return `<svg class="strip" aria-hidden="true" preserveAspectRatio="none"><defs>${pat}</defs><rect width="100%" height="100%" fill="url(#${pid})"/></svg>`;
    };

    const slip = (cmd: string) => `<div class="slip"><code>${esc(cmd)}</code><button type="button" class="btn" data-copy="${esc(cmd)}" data-k="copy-${++ck}" aria-label="Copy: ${esc(cmd)}">Copy</button></div>`;
    const fix = (msg: string, cmd: string, ...then: ([string, string] | null)[]) => `<div class="fix"><p>${msg}</p>${slip(cmd)}${then.map(t => t ? `<p class="then">${t[0]}</p>${slip(t[1])}` : '').join('')}</div>`;
    const panel = (key: string, st: St, kind: 'sand' | 'brick' | 'bed', L: Layer, role: string, body: string) =>
      `<section class="p" data-s="${st === 'ok' || st === 'wait' || st === 'unknown' || st === 'none' ? st : 'down'}" aria-labelledby="${id}-${key}">${strip(kind)}<div class="in">${h(1, 'd', esc([L.name, L.version].filter(Boolean).join(' ')), `${id}-${key}`)}<p class="role m">${role.split(' · ').map(x => `<span class="nw">${esc(x)}</span>`).join(' · ')}</p>${body}</div></section>`;
    const state = (st: St, text: string) => `<p class="state ${st === 'ok' ? 'ok' : st === 'wait' ? 'wait' : st === 'unknown' ? 'unknown' : 'down'}">${sq(st)}<span>${text}</span></p>`;

    // Frontend
    const m = (v: unknown) => `<span class="m">${esc(v)}</span>`;
    const fe = s.frontend;
    const fePanel = panel('fe', 'ok', 'sand', fe, ['Frontend', fe.path, fe.port && `:${fe.port}`].filter(Boolean).join(' · '),
      state('ok', `Serving this page at ${m(location.host || 'localhost')}`)
      + `<p class="note">${fe.notes?.length ? esc(fe.notes.join(' and ')) + '. ' : ''}Calls the API at ${code(host)}.</p>`);

    // Backend
    const b = s.backend;
    const be = this.#be;
    const healthPath = b.health || '/health';
    const beState = be.s === 'wait' ? `Checking ${m('GET ' + healthPath)}…`
      : be.s === 'ok' ? `${m('GET ' + healthPath)} · ${m(be.code)} · ${m(be.ms + ' ms')}`
      : be.s === 'down' ? `Not reachable at ${m(host)}`
      : be.s === 'timeout' ? `No answer in ${m(Math.round((Number(this.getAttribute('timeout')) || 4000) / 1000) + ' s')}`
      : be.s === 'cors' ? 'Answered, but the browser blocked it'
      : `${m('GET ' + healthPath)} answered ${m(be.code)}`;
    const db = this.#db;
    const probePath = b.probe === undefined ? '/users' : b.probe;
    const rows = (b.routes || []).map(([m, p, note]) => {
      let r = note ? esc(note) : '';
      let cls = '';
      if (p === probePath && m === 'GET') {
        if (db.s === 'ok') r = String(db.code ?? 200);
        else if (db.s === 'down') { r = db.code ? `${db.code}` : 'no answer'; cls = ' class="bad"'; }
        else if (db.s === 'wait' && be.s === 'ok') r = '…';
      }
      return `<tr><td>${esc(m)}</td><td>${esc(p)}</td><td${cls}>${r}</td></tr>`;
    }).join('');
    const table = rows ? `<table class="m"><caption class="sr">Routes in ${esc(b.path || 'apps/backend')}</caption><thead class="sr"><tr><th scope="col">Method</th><th scope="col">Path</th><th scope="col">Result</th></tr></thead><tbody>${rows}</tbody></table>` : '';
    const d = this.#docs;
    const docs = !b.docs
      ? `<p class="note">${esc(b.name)} has no API docs page in this template. The routes are in ${code(b.routesFile || 'apps/backend/src')}.</p>`
      : d.s === 'ok' ? `<p><a class="btn" href="${esc(api + b.docs)}" target="_blank" rel="noopener">Open API docs ${esc(b.docs)}</a></p>`
      : d.s === 'error' ? `<p class="note">No API docs at ${code(host + b.docs)} (${d.code ? `answered ${d.code}` : 'no answer'}).</p>`
      : `<p class="note">API docs at ${code(b.docs)} once the backend answers.</p>`;
    const jwt = s.auth === 'jwt';
    const envFile = `${b.path || 'apps/backend'}/.env`;
    const D = s.database;
    const dbCmd = s.docker !== false && D.service ? `docker compose up -d ${D.service}` : '';
    const waits = !!D.blocksStart && !!dbCmd;
    const waitMsg = `${esc(b.name)} waits for ${esc(D.name)} before it listens, so a stopped ${esc(D.name)} keeps it from starting.`;
    const run: [string, string] = ['Then start the frontend and backend from the project root:', `${pm} run dev`];
    let beFix = '';
    if (be.s === 'down') {
      const already = `<p class="note">Already running? Read the backend's error in that terminal.</p>`;
      beFix = jwt
        ? fix(`Nothing answers at ${code(host)}. With JWT auth the backend exits on start when ${code('JWT_SECRET')} is empty. Add one to ${code(envFile)}:`,
          `echo "JWT_SECRET=$(openssl rand -hex 32)" >> ${envFile}`, waits ? [`${waitMsg} Start it:`, dbCmd] : null, run)
        : waits
          // The running backend keeps retrying and comes up by itself once the database is up
          ? fix(`Nothing answers at ${code(host)}. ${waitMsg} Start ${esc(D.name)} first:`, dbCmd,
            ['Then press Check again. If the backend has stopped, start the frontend and backend from the project root:', `${pm} run dev`])
        : fix(`Nothing answers at ${code(host)}. Start the frontend and backend together from the project root:`, `${pm} run dev`) + already;
    } else if (be.s === 'timeout') {
      beFix = fix(`${code('GET ' + healthPath)} took longer than the limit. The backend may still be starting: press Check again in a moment, or test it from a terminal:`, `curl -i ${api}${healthPath}`);
    } else if (be.s === 'cors') {
      const origin = location.origin;
      beFix = fix(`The backend answered, but it only allows requests from ${code('FRONTEND_URL')} (default ${code('http://localhost:3000')}) and this page is ${code(origin)}. Allow this origin, then restart the backend:`,
        `echo "FRONTEND_URL=${origin}" >> ${envFile}`);
    } else if (be.s === 'error') {
      beFix = fix(`${code('GET ' + healthPath)} answered ${be.code}. The backend's terminal shows the error. Test it with:`, `curl -i ${api}${healthPath}`);
    }
    const auth = jwt && be.s === 'ok'
      ? `<div class="fix aux"><p>JWT auth is on and ${code('JWT_SECRET')} is set. To log in, set ${code('AUTH_USER_EMAIL')} in ${code(envFile)}, create the password hash, and paste it into ${code('AUTH_USER_PASSWORD_HASH')}:</p>${slip(`cd ${b.path || 'apps/backend'} && ${pm} run auth:hash-password -- '<password>'`)}</div>`
      : '';
    const bePanel = panel('be', be.s, 'brick', b, ['Backend', b.path, b.port && `:${b.port}`, ...(b.notes || []).filter(x => x !== 'Swagger')].filter(Boolean).join(' · '),
      state(be.s, beState) + beFix + table + (be.s === 'ok' || be.s === 'wait' || !b.docs ? docs : '') + auth);

    // Database
    const o = s.orm;
    const sqlite = D.kind === 'sqlite';
    const dbRole = ['Database', sqlite ? D.file || 'apps/backend/dev.db' : s.docker !== false && D.service ? 'docker compose' : null, sqlite ? 'no Docker' : D.port && `:${D.port}`, o && [o.name, o.version].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
    const dbState = db.s === 'wait' ? (be.s === 'wait' ? 'Waiting for the backend' : `Checking through ${m('GET ' + probePath)}…`)
      : db.s === 'ok' ? `Connected · ${m(db.ms + ' ms')} through the backend`
      : db.s === 'unknown' ? (waits && be.s === 'down' ? `Unknown · probably stopped, so ${esc(b.name)} can't start` : 'Unknown until the backend answers')
      : db.s === 'down' ? `Not reachable · ${m('GET ' + probePath)} ${db.code ? `answered ${m(db.code)}` : 'got no answer'}`
      : STATE_TEXT[db.s];
    let dbFix = '';
    if (db.s === 'down') {
      const env = D.env || (D.kind === 'mongodb' ? 'MONGODB_URI' : 'DATABASE_URL');
      if (sqlite) {
        dbFix = fix(`The backend can't open ${code(D.file || 'apps/backend/dev.db')}. It creates the file and applies the migrations when it starts, so restart it from the project root:`, `${pm} run dev`)
          + `<p class="note">Still failing? ${code(env)} in ${code(envFile)} must be a file URL (the default is ${code('file:./dev.db')}). No Docker is involved.</p>`;
      } else if (dbCmd) {
        dbFix = fix(`The backend is up but can't reach ${esc(D.name)}. Start it from the project root:`, dbCmd,
          o?.setup ? ['First run? Create the tables:', o.setup] : null);
      } else {
        dbFix = fix(`The backend is up but can't reach ${esc(D.name)}. Start ${esc(D.name)}${D.port ? ` on :${D.port}` : ''}, check ${code(env)} in ${code(envFile)}, then restart:`, `${pm} run dev`);
      }
    }
    const dbNote = db.s === 'ok' || db.s === 'wait' ? (o?.schema ? `<p class="note">Schema in ${code(o.schema)}.</p>` : '') : '';
    const dbPanel = panel('db', db.s, 'bed', D, dbRole, state(db.s, dbState) + dbFix + dbNote);

    const next: string[] = [];
    if (b.routesFile) next.push(`Add a route in ${code(b.routesFile)}`);
    if (o?.schema) next.push(`Change the schema in ${code(o.schema)}`);
    next.push(`Run the tests with ${code(`${pm} test`)}`);
    if (b.docs && be.s === 'ok' && d.s === 'ok') next.push(`Try the API at <a href="${esc(api + b.docs)}" target="_blank" rel="noopener">${esc(host + b.docs)}</a>`);

    return `${header}<div class="pad main">${remove}${top}
<div class="grid">${fePanel}${wire(be.s)}${bePanel}${wire(db.s)}${dbPanel}</div>
<section class="next" aria-labelledby="${id}-n">${h(1, '', 'Next', `${id}-n`)}<ul>${next.map(x => `<li>${x}</li>`).join('')}</ul></section></div>`;
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('cfa-welcome')) customElements.define('cfa-welcome', CfaWelcome);

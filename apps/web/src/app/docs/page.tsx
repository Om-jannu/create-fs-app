import type { Metadata } from 'next';
import DocsActiveLink from '@/components/DocsActiveLink';
import DocsCommandMenu from '@/components/DocsCommandMenu';

export const metadata: Metadata = {
  title: 'Docs',
  description:
    'Documentation for create-fs-app — installation, all stack options, presets, templates, and CLI commands.',
};

export default function DocsPage() {
  return (
    <main>
      <DocsActiveLink />
      <div className="docs-shell">
        {/* ── Left sidebar ── */}
        <aside className="docs-side">
          <DocsCommandMenu />

          <div className="docs-side-group">
            <div className="docs-side-label">Get started</div>
            <a href="#install">Installation</a>
            <a href="#quickstart">Quickstart</a>
            <a href="#modes">Modes of use</a>
          </div>

          <div className="docs-side-group">
            <div className="docs-side-label">Stack options</div>
            <a href="#frontend">Frontend</a>
            <a href="#backend">Backend</a>
            <a href="#database">Database &amp; ORM</a>
            <a href="#api">API style</a>
            <a href="#auth">Auth</a>
            <a href="#flags">Feature flags</a>
            <a href="#availability">Template availability</a>
          </div>

          <div className="docs-side-group">
            <div className="docs-side-label">Presets</div>
            <a href="#builtin">Built-in</a>
            <a href="#user-presets">Save your own</a>
          </div>

          <div className="docs-side-group">
            <div className="docs-side-label">Templates</div>
            <a href="#templates">Official</a>
            <a href="#contributed">Contributed</a>
            <a href="#template-url">From a URL</a>
          </div>

          <div className="docs-side-group">
            <div className="docs-side-label">Commands</div>
            <a href="#cmd-list">list / info</a>
            <a href="#cmd-health">health</a>
            <a href="#cmd-cache">cache</a>
          </div>

          <div className="docs-side-group">
            <div className="docs-side-label">Contributing</div>
            <a href="#add-template">Add a template</a>
            <a href="#dev">Local development</a>
          </div>
        </aside>

        {/* ── Main content ── */}
        <article className="docs-main">

          {/* ── Installation ── */}
          <h2 id="install">Installation</h2>
          <p>
            You don&apos;t need to install <code>create-fs-app</code> globally. Use your
            package manager&apos;s <code>create</code> / <code>exec</code> command to
            always run the latest version.
          </p>
          <pre>
            <span className="o"># npm (npx)</span>{'\n'}
            <span className="p">$</span> npx create-fs-app my-app{'\n\n'}
            <span className="o"># pnpm</span>{'\n'}
            <span className="p">$</span> pnpm create fs-app my-app{'\n\n'}
            <span className="o"># yarn</span>{'\n'}
            <span className="p">$</span> yarn create fs-app my-app
          </pre>
          <p>
            The first time you scaffold a given template, the CLI clones it from{' '}
            <a href="https://github.com/Om-jannu/create-fs-app-templates" target="_blank" rel="noopener noreferrer">
              create-fs-app-templates
            </a>{' '}
            and caches it in <code>~/.create-fs-app/cache</code>. Later runs reuse the
            cache unless you pass <code className="f">--no-cache</code>.
          </p>

          {/* ── Quickstart ── */}
          <h2 id="quickstart">Quickstart</h2>
          <ol>
            <li>
              <strong>Run the wizard</strong> — <code>npx create-fs-app my-app</code> drops
              you into an interactive prompt covering monorepo tool, package manager,
              frontend, styling, backend, database, ORM, API style, auth, Docker, and CI —
              in that order.
            </li>
            <li>
              <strong>Scaffold fires</strong> — a monorepo lands in <code>./my-app/</code>{' '}
              with placeholders rewritten to your project name, a git repo initialised, and
              (if you passed <code className="f">--install</code>) dependencies installed.
            </li>
            <li>
              <strong><code>cd my-app</code></strong> — dependencies are <em>not</em>{' '}
              installed by default. Run <code>npm install</code> (or your chosen package
              manager) yourself, then <code>npm run dev</code>.
            </li>
          </ol>

          {/* ── Modes ── */}
          <h2 id="modes">Modes of use</h2>
          <p>There are three ways to drive the CLI:</p>
          <h3>Wizard (default)</h3>
          <p>
            Run with no flags for the interactive prompt. Ideal for first-timers or
            exploratory scaffolds.
          </p>
          <pre>
            <span className="p">$</span> npx create-fs-app my-app
          </pre>

          <h3>Flags</h3>
          <p>
            Pass every option as a CLI flag. Any flag you omit falls back to a prompt
            unless you also pass <code className="f">--yes</code>.
          </p>
          <pre>
            <span className="p">$</span> npx create-fs-app my-app{' \\\n    '}
            <span className="f">--frontend</span> <span className="v">next.js</span>
            {' \\\n    '}
            <span className="f">--backend</span> <span className="v">nest.js</span>
            {' \\\n    '}
            <span className="f">--database</span> <span className="v">postgresql</span>
            {' \\\n    '}
            <span className="f">--orm</span> <span className="v">prisma</span>
            {' \\\n    '}
            <span className="f">--api-style</span> <span className="v">rest</span>
            {' \\\n    '}
            <span className="f">--yes</span>
          </pre>
          <p>
            <code className="f">--yes</code> fills any flag you didn&apos;t pass with the{' '}
            <code>saas-starter</code> preset&apos;s defaults (Turborepo, Next.js, NestJS,
            PostgreSQL, Prisma) and skips every prompt.
          </p>

          <h3>Presets</h3>
          <p>
            Load a named preset that bundles a full stack config into a single flag.
          </p>
          <pre>
            <span className="p">$</span> npx create-fs-app my-app{' '}
            <span className="f">--preset</span>{' '}
            <span className="v">saas-starter</span>
          </pre>

          {/* ── Frontend ── */}
          <h2 id="frontend">Frontend</h2>
          <p>
            Pass <code className="f">--frontend &lt;value&gt;</code>. Default:{' '}
            <code className="v">next.js</code>.
          </p>
          <table>
            <thead>
              <tr>
                <th>Value</th>
                <th>Has an official template?</th>
              </tr>
            </thead>
            <tbody>
              <tr><td><code>next.js</code></td><td>Yes</td></tr>
              <tr><td><code>react</code></td><td>Yes (Vite)</td></tr>
              <tr><td><code>vue</code></td><td>No — accepted, but falls back to the closest match</td></tr>
              <tr><td><code>nuxt</code></td><td>No — accepted, but falls back to the closest match</td></tr>
              <tr><td><code>angular</code></td><td>No — accepted, but falls back to the closest match</td></tr>
            </tbody>
          </table>

          {/* ── Backend ── */}
          <h2 id="backend">Backend</h2>
          <p>
            Pass <code className="f">--backend &lt;value&gt;</code>. Default:{' '}
            <code className="v">nest.js</code>.
          </p>
          <table>
            <thead>
              <tr>
                <th>Value</th>
                <th>Has an official template?</th>
              </tr>
            </thead>
            <tbody>
              <tr><td><code>nest.js</code></td><td>Yes</td></tr>
              <tr><td><code>express</code></td><td>Yes</td></tr>
              <tr><td><code>fastify-ts</code></td><td>No — accepted, but falls back to the closest match</td></tr>
              <tr><td><code>koa</code></td><td>No — accepted, but falls back to the closest match</td></tr>
            </tbody>
          </table>

          {/* ── Database ── */}
          <h2 id="database">Database &amp; ORM</h2>
          <p>
            Pass <code className="f">--database &lt;value&gt;</code> (required) and{' '}
            <code className="f">--orm &lt;value&gt;</code> (optional — omit it entirely if
            you don&apos;t want one).
          </p>
          <table>
            <thead>
              <tr>
                <th>Database</th>
                <th>ORM values accepted</th>
                <th>Officially templated pair</th>
              </tr>
            </thead>
            <tbody>
              <tr><td><code>postgresql</code></td><td>prisma, typeorm, drizzle</td><td><code>prisma</code></td></tr>
              <tr><td><code>mongodb</code></td><td>mongoose</td><td><code>mongoose</code></td></tr>
              <tr><td><code>mysql</code></td><td>prisma, typeorm, drizzle</td><td>none yet</td></tr>
              <tr><td><code>sqlite</code></td><td>prisma, typeorm, drizzle</td><td>none yet</td></tr>
            </tbody>
          </table>

          {/* ── API ── */}
          <h2 id="api">API style</h2>
          <p>
            Pass <code className="f">--api-style &lt;value&gt;</code>. Default:{' '}
            <code className="v">rest</code>.
          </p>
          <div className="boxen boxen-yellow note">
            <span className="boxen-title">⚠ note</span>
            This is currently a labeling option, not a code generator: the value is stored
            in your project config and shown in the generated README&apos;s tech-stack
            table, but every template ships the same REST API — picking{' '}
            <code>graphql</code> or <code>both</code> doesn&apos;t scaffold any GraphQL
            code yet.
          </div>

          {/* ── Auth ── */}
          <h2 id="auth">Auth</h2>
          <p>
            Pass <code className="f">--auth &lt;value&gt;</code>. Default:{' '}
            <code className="v">none</code>.
          </p>
          <table>
            <thead>
              <tr>
                <th>Value</th>
                <th>What is scaffolded</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>none</code></td>
                <td>No auth. Add it yourself later.</td>
              </tr>
              <tr>
                <td><code>jwt</code></td>
                <td>
                  A signed access token (7-day expiry, no refresh flow). For NestJS:{' '}
                  <code>AuthModule</code>, <code>AuthService</code>,{' '}
                  <code>JwtStrategy</code>, <code>JwtAuthGuard</code>, and a{' '}
                  <code>POST /auth/login</code> stub. For Express/Fastify/Koa: a plain{' '}
                  <code>jwt.middleware.ts</code> exporting <code>signToken</code>,{' '}
                  <code>verifyToken</code>, and a <code>requireAuth</code> guard. Either
                  way, <code>JWT_SECRET</code> is added to <code>.env.example</code>.
                </td>
              </tr>
            </tbody>
          </table>

          {/* ── Flags ── */}
          <h2 id="flags">Feature flags</h2>
          <p>
            Boolean options that toggle tooling. Each has an on form and an off form.
          </p>
          <table>
            <thead>
              <tr>
                <th>Flag</th>
                <th>Off form</th>
                <th>Default</th>
              </tr>
            </thead>
            <tbody>
              <tr><td><code className="f">--eslint</code></td><td><code className="f">--no-eslint</code></td><td>on</td></tr>
              <tr><td><code className="f">--prettier</code></td><td><code className="f">--no-prettier</code></td><td>on</td></tr>
              <tr><td><code className="f">--docker</code></td><td><code className="f">--no-docker</code></td><td>on</td></tr>
              <tr><td><code className="f">--ci</code></td><td><code className="f">--no-ci</code></td><td>off</td></tr>
              <tr><td><em>n/a (on by default)</em></td><td><code className="f">--no-git</code></td><td>on</td></tr>
              <tr><td><code className="f">--install</code></td><td><em>n/a (omit)</em></td><td>off</td></tr>
              <tr><td><code className="f">--turbopack</code></td><td><em>n/a (omit)</em></td><td>off</td></tr>
            </tbody>
          </table>
          <p>
            <code className="f">--turbopack</code> is only valid when{' '}
            <code className="f">--frontend next.js</code> is set; it&apos;s silently
            dropped otherwise. <code className="f">--ci</code> adds a GitHub Actions
            workflow that installs, lints (if ESLint is on), and builds.{' '}
            <code className="f">--install</code> runs your package manager&apos;s install
            step after scaffolding — dependencies are <strong>not</strong> installed
            unless you pass it.
          </p>

          {/* ── Template availability ── */}
          <h2 id="availability">Template availability</h2>
          <div className="boxen boxen-yellow note">
            <span className="boxen-title">⚠ note</span>
            The CLI accepts every value listed above for every option — they&apos;re all
            real, validated flag values. But only <strong>8 combinations</strong> currently
            have a pre-built template: (Next.js or React) × (NestJS or Express) ×
            (PostgreSQL+Prisma or MongoDB+Mongoose), all on Turborepo. Pick anything outside
            that set — Vue/Nuxt/Angular, Fastify/Koa, MySQL/SQLite, TypeORM/Drizzle, or the
            Nx monorepo tool — and the CLI will scaffold the closest matching template it
            can find, or tell you no match exists at all if your frontend/backend pairing
            has zero official templates (this is currently true for every Nx combination).
            Try any combination in the <a href="/builder">builder</a> to see which bucket it
            falls into before you run it for real.
          </div>

          {/* ── Built-in presets ── */}
          <h2 id="builtin">Built-in presets</h2>
          <p>
            Presets bundle a complete stack config. Run them with{' '}
            <code className="f">--preset &lt;name&gt;</code>.
          </p>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Stack</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>saas-starter</code></td>
                <td>Turborepo + Next.js + NestJS + PostgreSQL + Prisma + Tailwind + pnpm</td>
              </tr>
              <tr>
                <td><code>ecommerce</code></td>
                <td>Turborepo + React + Express + MongoDB + Mongoose + Tailwind + npm</td>
              </tr>
              <tr>
                <td><code>minimal</code></td>
                <td>Turborepo + React + Express + PostgreSQL (no ORM) + CSS, no Docker, npm</td>
              </tr>
            </tbody>
          </table>

          {/* ── Save your own ── */}
          <h2 id="user-presets">Save your own preset</h2>
          <p>
            Run <code className="f">preset save</code> with the same stack flags as the
            main command:
          </p>
          <pre>
            <span className="p">$</span> npx create-fs-app{' '}
            <span className="f">preset save</span> <span className="v">my-vue-stack</span>
            {' \\\n    '}
            <span className="f">--frontend</span> <span className="v">vue</span>
            {' \\\n    '}
            <span className="f">--backend</span> <span className="v">express</span>
            {' \\\n    '}
            <span className="f">--database</span> <span className="v">postgresql</span>
            {' \\\n    '}
            <span className="f">--orm</span> <span className="v">prisma</span>
          </pre>
          <p>
            Presets are stored locally at{' '}
            <code>~/.create-fs-app/presets/presets.json</code> — nothing is uploaded. Load
            one any time with <code>npx create-fs-app new-project --preset my-vue-stack</code>,
            list them with <code>create-fs-app preset list</code>, or remove one with{' '}
            <code>create-fs-app preset delete my-vue-stack</code>.
          </p>

          {/* ── Official templates ── */}
          <h2 id="templates">Official templates</h2>
          <p>
            Official templates live in{' '}
            <a
              href="https://github.com/Om-jannu/create-fs-app-templates"
              target="_blank"
              rel="noopener noreferrer"
            >
              Om-jannu/create-fs-app-templates
            </a>
            . On startup, the CLI fetches that repo&apos;s <code>registry.json</code> and
            caches it locally, falling back to a hardcoded copy if GitHub is unreachable.
          </p>
          <p>
            Browse all 8 official templates on the{' '}
            <a href="/templates">Templates page</a>, or run{' '}
            <code>npx create-fs-app list</code> in a terminal.
          </p>

          {/* ── Contributed templates ── */}
          <h2 id="contributed">Contributed templates</h2>
          <p>
            Anyone can contribute a template by opening a PR against the templates repo
            (see <a href="#add-template">Add a template</a> below). Each contributed
            template gets a permanent UUID v4 and is used with <code>--template</code>{' '}
            (which only accepts a UUID — not a name):
          </p>
          <pre>
            <span className="p">$</span> npx create-fs-app my-app{' '}
            <span className="f">--template</span>{' '}
            <span className="v">bc75b4fb-3d42-4f6e-a8c1-0123456789ab</span>
          </pre>
          <p>
            Find UUIDs with <code>npx create-fs-app list --contributed</code>. There are no
            contributed templates yet — be the first.
          </p>

          {/* ── From a URL ── */}
          <h2 id="template-url">From any GitHub URL</h2>
          <p>
            Point at any public GitHub repo, branch, or sub-directory with{' '}
            <code className="f">--template-url</code>:
          </p>
          <pre>
            <span className="o"># full repo, default branch</span>{'\n'}
            <span className="p">$</span> npx create-fs-app my-app{' '}
            <span className="f">--template-url</span>{' '}
            <span className="v">https://github.com/acmecorp/my-template</span>
            {'\n\n'}
            <span className="o"># specific branch</span>{'\n'}
            <span className="p">$</span> npx create-fs-app my-app{' '}
            <span className="f">--template-url</span>{' '}
            <span className="v">https://github.com/acmecorp/my-template/tree/develop</span>
            {'\n\n'}
            <span className="o"># sub-directory of a branch</span>{'\n'}
            <span className="p">$</span> npx create-fs-app my-app{' '}
            <span className="f">--template-url</span>{' '}
            <span className="v">https://github.com/acmecorp/monorepo/tree/main/packages/template-a</span>
          </pre>

          {/* ── Commands: list / info ── */}
          <h2 id="cmd-list">list / info</h2>
          <pre>
            <span className="p">$</span> npx create-fs-app list{'\n'}
            <span className="p">$</span> npx create-fs-app list vue{'\n'}
            <span className="o">                 </span>
            <span className="o">{`# search by keyword`}</span>
            {'\n'}
            <span className="p">$</span> npx create-fs-app list --contributed
            {'\n'}
            <span className="p">$</span> npx create-fs-app list --all
            {'\n\n'}
            <span className="p">$</span> npx create-fs-app info turborepo-nextjs-nestjs-postgresql-prisma
          </pre>
          <p>
            <code>list</code> shows official templates by default;{' '}
            <code>info &lt;key&gt;</code> prints its description, features, and Docker/ESLint/Prettier/Turbopack support.
          </p>

          {/* ── Commands: health ── */}
          <h2 id="cmd-health">health</h2>
          <p>Run inside a scaffolded project to check your local environment:</p>
          <pre>
            <span className="p">$</span> create-fs-app health
          </pre>

          {/* ── Commands: cache ── */}
          <h2 id="cmd-cache">cache</h2>
          <p>Manage the local template cache at <code>~/.create-fs-app/cache</code>:</p>
          <pre>
            <span className="p">$</span> create-fs-app cache stats{'\n'}
            <span className="p">$</span> create-fs-app cache clear
          </pre>

          {/* ── Contribute a template ── */}
          <h2 id="add-template">Contribute a template</h2>
          <p>
            Templates are plain folders under <code>templates/</code> in the{' '}
            <a
              href="https://github.com/Om-jannu/create-fs-app-templates"
              target="_blank"
              rel="noopener noreferrer"
            >
              templates repo
            </a>
            , registered in its <code>registry.json</code>. Fork that repo and run:
          </p>
          <pre>
            <span className="p">$</span> node scripts/add-template.mjs
          </pre>
          <p>
            This generates a UUID, appends your entry to <code>registry.json</code>, and
            scaffolds a placeholder folder for you to fill in. Run{' '}
            <code>node scripts/validate-registry.mjs</code> before opening a PR — see that
            repo&apos;s <code>CONTRIBUTING.md</code> for the full checklist.
          </p>

          {/* ── Local development ── */}
          <h2 id="dev">Local development</h2>
          <p>
            To hack on <code>create-fs-app</code> itself:
          </p>
          <pre>
            <span className="p">$</span> git clone https://github.com/Om-jannu/create-fs-app.git{'\n'}
            <span className="p">$</span> cd create-fs-app{'\n'}
            <span className="p">$</span> npm install{'\n'}
            <span className="p">$</span> npm run build{'\n'}
            <span className="p">$</span> npm link
          </pre>
          <p>
            <code>npm run dev</code> starts <code>tsc --watch</code> for rebuild-on-save.
            Test against a real config:
          </p>
          <pre>
            <span className="p">$</span> create-fs-app my-test-app{' '}
            <span className="f">--frontend</span> <span className="v">next.js</span>
            {' '}
            <span className="f">--backend</span> <span className="v">nest.js</span>
            {' '}
            <span className="f">--database</span> <span className="v">postgresql</span>
            {' '}
            <span className="f">--orm</span> <span className="v">prisma</span>
          </pre>
          <p>
            Run <code>npm run build</code> before submitting a PR — there&apos;s no unit
            test suite yet, so manual scaffolding is the main way changes get verified.
          </p>

        </article>
      </div>
    </main>
  );
}

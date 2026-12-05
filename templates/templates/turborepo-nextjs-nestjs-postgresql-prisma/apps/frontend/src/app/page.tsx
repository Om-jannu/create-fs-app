"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

type Status = "checking" | "connected" | "disconnected";

export default function Home() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    const check = () =>
      fetch(`${API}/health`, { signal: AbortSignal.timeout(4000) })
        .then((r) => setStatus(r.ok ? "connected" : "disconnected"))
        .catch(() => setStatus("disconnected"));
    check();
    const id = setInterval(check, 5000);
    return () => clearInterval(id);
  }, []);

  const isDown = status === "disconnected";
  const dotColor = isDown ? "#ef4444" : "#4ade80";
  const statusLabel = status === "checking" ? "checking…" : status;

  return (
    <div className="page">
      <header className="head">
        <div className="brand">
          <span className="dot">●</span>
          create-fs-app
        </div>
      </header>

      <section className="hero">
        <h1>
          {{PROJECT_NAME}} <span>/ dev</span>
        </h1>
        <p>
          A minimal full-stack starter. Next.js on the front, NestJS on the
          back, Prisma on top of Postgres. Edit <code>apps/frontend/src/app/page.tsx</code> to start.
        </p>
      </section>

      <div className="status" role="status">
        <span
          className="pulse"
          style={{ background: dotColor, animation: isDown ? "none" : undefined }}
        />
        <span>
          backend{" "}
          <b style={isDown ? { color: "#ef4444" } : undefined}>{statusLabel}</b>
        </span>
        <span className="spacer" />
        <a
          href={`${API}/health`}
          target="_blank"
          rel="noreferrer"
          className="url"
        >
          localhost:3001/health ↗
        </a>
      </div>

      <section>
        <div className="label">stack</div>
        <div className="kv">
          <div className="row">
            <span className="k">monorepo</span>
            <span className="v">Turborepo 2.3</span>
          </div>
          <div className="row">
            <span className="k">frontend</span>
            <span className="v">
              Next.js 16 <span className="note">App Router · Tailwind v4</span>
            </span>
          </div>
          <div className="row">
            <span className="k">backend</span>
            <span className="v">
              NestJS 12{" "}
              <span className="note">Swagger · class-validator</span>
            </span>
          </div>
          <div className="row">
            <span className="k">orm</span>
            <span className="v">Prisma 7</span>
          </div>
          <div className="row">
            <span className="k">database</span>
            <span className="v">PostgreSQL 16</span>
          </div>
        </div>
      </section>

      <section>
        <div className="label">endpoints</div>
        <div className="kv">
          <a
            className="row link"
            href="http://localhost:3000"
            target="_blank"
            rel="noreferrer"
          >
            <span className="k">frontend</span>
            <span className="v">
              localhost:3000<span className="arr">↗</span>
            </span>
          </a>
          <a
            className="row link"
            href="http://localhost:3001"
            target="_blank"
            rel="noreferrer"
          >
            <span className="k">backend</span>
            <span className="v">
              localhost:3001<span className="arr">↗</span>
            </span>
          </a>
          <a
            className="row link"
            href="http://localhost:3001/api"
            target="_blank"
            rel="noreferrer"
          >
            <span className="k">swagger</span>
            <span className="v">
              localhost:3001/api<span className="arr">↗</span>
            </span>
          </a>
          <a
            className="row link"
            href="http://localhost:3001/health"
            target="_blank"
            rel="noreferrer"
          >
            <span className="k">health</span>
            <span className="v">
              localhost:3001/health<span className="arr">↗</span>
            </span>
          </a>
        </div>
      </section>

      <footer className="foot">
        <span>made with create-fs-app</span>
        <span>
          <a href="https://create-fs-app.vercel.app/docs">docs</a> · <a href="https://github.com/Om-jannu/create-fs-app">github</a>
        </span>
      </footer>
    </div>
  );
}

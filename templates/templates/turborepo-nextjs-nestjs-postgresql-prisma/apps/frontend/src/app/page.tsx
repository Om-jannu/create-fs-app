"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

type Status = "checking" | "connected" | "disconnected";

export default function Home() {
  const [clock, setClock] = useState("--:--:--");
  const [status, setStatus] = useState<Status>("checking");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const tick = () =>
      setClock(new Date().toLocaleTimeString("en-US", { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const check = () =>
      fetch(`${API}/health`, { signal: AbortSignal.timeout(4000) })
        .then((r) => setStatus(r.ok ? "connected" : "disconnected"))
        .catch(() => setStatus("disconnected"));
    check();
    const id = setInterval(check, 5000);
    return () => clearInterval(id);
  }, []);

  const copy = (cmd: string) => {
    navigator.clipboard?.writeText(cmd);
    setCopiedId(cmd);
    setTimeout(
      () => setCopiedId((prev) => (prev === cmd ? null : prev)),
      1200
    );
  };

  const isDown = status === "disconnected";
  const dotColor = isDown ? "#ef4444" : "#4ade80";
  const statusLabel = status === "checking" ? "checking…" : status;

  const commands = [
    "cp apps/backend/.env.example apps/backend/.env",
    "docker compose up -d postgres",
    "pnpm --filter backend prisma migrate dev",
    "pnpm dev",
  ];

  return (
    <div className="page">
      <header className="head">
        <div className="brand">
          <span className="dot">●</span>
          create-fs-app
        </div>
        <div className="meta">
          <span>
            node <b>v22.11</b>
          </span>
          <span>
            pnpm <b>9.12</b>
          </span>
          <span>{clock}</span>
        </div>
      </header>

      <section className="hero">
        <h1>
          create-fs-app <span>/ dev</span>
        </h1>
        <p>
          A minimal full-stack starter. Next.js on the front, NestJS on the
          back, Prisma on top of Postgres.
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
              NestJS 11{" "}
              <span className="note">Swagger · class-validator</span>
            </span>
          </div>
          <div className="row">
            <span className="k">orm</span>
            <span className="v">Prisma 5</span>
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

      <section>
        <div className="label">first-time setup</div>
        <div className="cmds">
          {commands.map((cmd) => (
            <div
              key={cmd}
              className={`cmd${copiedId === cmd ? " copied" : ""}`}
              onClick={() => copy(cmd)}
            >
              <span className="prompt">$</span>
              <span className="text">{cmd}</span>
              <span className="copy">
                {copiedId === cmd ? "copied ✓" : "copy"}
              </span>
            </div>
          ))}
        </div>
      </section>

      <footer className="foot">
        <span>v1.4.2</span>
        <span>
          <a href="#">docs</a> · <a href="#">github</a>
        </span>
      </footer>
    </div>
  );
}

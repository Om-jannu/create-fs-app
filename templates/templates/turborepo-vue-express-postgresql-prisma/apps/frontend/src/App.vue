<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

type Status = 'checking' | 'connected' | 'disconnected';

const clock = ref('--:--:--');
const status = ref<Status>('checking');
const copiedId = ref<string | null>(null);

const isDown = computed(() => status.value === 'disconnected');
const statusLabel = computed(() => (status.value === 'checking' ? 'checking…' : status.value));

const commands = [
  'cp apps/backend/.env.example apps/backend/.env',
  'docker compose up -d postgres',
  'npm run prisma:migrate --workspace backend',
  'npm run dev',
];

const tick = () => {
  clock.value = new Date().toLocaleTimeString('en-US', { hour12: false });
};

const check = () =>
  fetch(`${API}/health`, { signal: AbortSignal.timeout(4000) })
    .then((r) => {
      status.value = r.ok ? 'connected' : 'disconnected';
    })
    .catch(() => {
      status.value = 'disconnected';
    });

const copy = (cmd: string) => {
  navigator.clipboard?.writeText(cmd);
  copiedId.value = cmd;
  setTimeout(() => {
    if (copiedId.value === cmd) copiedId.value = null;
  }, 1200);
};

let clockTimer: ReturnType<typeof setInterval> | undefined;
let healthTimer: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  tick();
  check();
  clockTimer = setInterval(tick, 1000);
  healthTimer = setInterval(check, 5000);
});

onUnmounted(() => {
  clearInterval(clockTimer);
  clearInterval(healthTimer);
});
</script>

<template>
  <div class="page">
    <header class="head">
      <div class="brand">
        <span class="dot">●</span>
        create-fs-app
      </div>
      <div class="meta">
        <span>node <b>v22.11</b></span>
        <span>npm <b>11</b></span>
        <span>{{ clock }}</span>
      </div>
    </header>

    <section class="hero">
      <h1>create-fs-app <span>/ dev</span></h1>
      <p>
        A minimal full-stack starter. Vue on the front, Express on the back,
        Prisma on top of Postgres.
      </p>
    </section>

    <div
      class="status"
      role="status"
    >
      <span
        class="pulse"
        :style="{ background: isDown ? '#ef4444' : '#4ade80', animation: isDown ? 'none' : undefined }"
      />
      <span>
        backend
        <b :style="isDown ? { color: '#ef4444' } : undefined">{{ statusLabel }}</b>
      </span>
      <span class="spacer" />
      <a
        :href="`${API}/health`"
        target="_blank"
        rel="noreferrer"
        class="url"
      >
        localhost:3001/health ↗
      </a>
    </div>

    <section>
      <div class="label">
        stack
      </div>
      <div class="kv">
        <div class="row">
          <span class="k">monorepo</span>
          <span class="v">Turborepo 2</span>
        </div>
        <div class="row">
          <span class="k">frontend</span>
          <span class="v">Vue 3 <span class="note">Vite 8 · Tailwind v4</span></span>
        </div>
        <div class="row">
          <span class="k">backend</span>
          <span class="v">Express 5 <span class="note">Zod · ts-node-dev</span></span>
        </div>
        <div class="row">
          <span class="k">orm</span>
          <span class="v">Prisma 7</span>
        </div>
        <div class="row">
          <span class="k">database</span>
          <span class="v">PostgreSQL 16</span>
        </div>
      </div>
    </section>

    <section>
      <div class="label">
        endpoints
      </div>
      <div class="kv">
        <a
          class="row link"
          href="http://localhost:3000"
          target="_blank"
          rel="noreferrer"
        >
          <span class="k">frontend</span>
          <span class="v">localhost:3000<span class="arr">↗</span></span>
        </a>
        <a
          class="row link"
          href="http://localhost:3001"
          target="_blank"
          rel="noreferrer"
        >
          <span class="k">backend</span>
          <span class="v">localhost:3001<span class="arr">↗</span></span>
        </a>
        <a
          class="row link"
          href="http://localhost:3001/health"
          target="_blank"
          rel="noreferrer"
        >
          <span class="k">health</span>
          <span class="v">localhost:3001/health<span class="arr">↗</span></span>
        </a>
      </div>
    </section>

    <section>
      <div class="label">
        first-time setup
      </div>
      <div class="cmds">
        <div
          v-for="cmd in commands"
          :key="cmd"
          :class="['cmd', { copied: copiedId === cmd }]"
          @click="copy(cmd)"
        >
          <span class="prompt">$</span>
          <span class="text">{{ cmd }}</span>
          <span class="copy">{{ copiedId === cmd ? 'copied ✓' : 'copy' }}</span>
        </div>
      </div>
    </section>

    <footer class="foot">
      <span>v1.4.2</span>
      <span>
        <a href="#">docs</a> · <a href="#">github</a>
      </span>
    </footer>
  </div>
</template>

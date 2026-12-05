<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

type Status = 'checking' | 'connected' | 'disconnected';

const status = ref<Status>('checking');

const isDown = computed(() => status.value === 'disconnected');
const statusLabel = computed(() => (status.value === 'checking' ? 'checking…' : status.value));

const check = () =>
  fetch(`${API}/health`, { signal: AbortSignal.timeout(4000) })
    .then((r) => {
      status.value = r.ok ? 'connected' : 'disconnected';
    })
    .catch(() => {
      status.value = 'disconnected';
    });

let healthTimer: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  check();
  healthTimer = setInterval(check, 5000);
});

onUnmounted(() => {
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
    </header>

    <section class="hero">
      <h1>{{PROJECT_NAME}} <span>/ dev</span></h1>
      <p>
        A minimal full-stack starter. Vue on the front, Express on the back,
        Prisma on top of Postgres. Edit <code>apps/frontend/src/App.vue</code> to start.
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

    <footer class="foot">
      <span>made with create-fs-app</span>
      <span>
        <a href="https://create-fs-app.vercel.app/docs">docs</a> · <a href="https://github.com/Om-jannu/create-fs-app">github</a>
      </span>
    </footer>
  </div>
</template>

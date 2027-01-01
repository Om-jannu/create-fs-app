import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import App from './App';

// Same base URL as the app, so a VITE_API_URL from apps/frontend/.env still passes
const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

beforeEach(() => {
  // The page polls GET /health; answer it without a running backend
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('renders the brand and the backend status', async () => {
  render(<App />);

  expect(screen.getByText('create-fs-app', { selector: '.brand' })).toBeDefined();
  expect(await screen.findByText('connected')).toBeDefined();
  expect(fetch).toHaveBeenCalledWith(
    `${API}/health`,
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
});

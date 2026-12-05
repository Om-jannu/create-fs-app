import { describe, expect, it } from 'vitest';
import { isSupportedNode } from '../src/core/health-check.js';

describe('isSupportedNode (^20.19.0 || ^22.12.0 || >=24.0.0)', () => {
  it.each([
    { version: '18.20.0', ok: false },
    { version: '20.18.1', ok: false },
    { version: '20.19.0', ok: true },
    { version: '21.7.0', ok: false },
    { version: '22.11.0', ok: false },
    { version: '22.12.0', ok: true },
    { version: '23.11.0', ok: false },
    { version: '24.0.0', ok: true },
    { version: '26.1.0', ok: true },
  ])('$version → $ok', ({ version, ok }) => {
    expect(isSupportedNode(version)).toBe(ok);
    expect(isSupportedNode(`v${version}`)).toBe(ok);
  });
});

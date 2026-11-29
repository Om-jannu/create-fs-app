import { describe, expect, it } from 'vitest';
import { parseTemplateUrl, suggestProjectName } from '../src/utils/validation.js';

describe('parseTemplateUrl', () => {
  it('root form uses the default branch (HEAD)', () => {
    expect(parseTemplateUrl('https://github.com/acme/starter')).toEqual({
      valid: true,
      parsed: { repoUrl: 'https://github.com/acme/starter', branch: 'HEAD' },
    });
  });

  it('accepts .git and a trailing slash on the root form', () => {
    for (const url of ['https://github.com/acme/starter.git', 'https://github.com/acme/starter/', 'https://github.com/acme/starter.git/']) {
      expect(parseTemplateUrl(url).parsed).toEqual({ repoUrl: 'https://github.com/acme/starter', branch: 'HEAD' });
    }
  });

  it('tree form with a branch', () => {
    expect(parseTemplateUrl('https://github.com/acme/starter/tree/dev').parsed)
      .toEqual({ repoUrl: 'https://github.com/acme/starter', branch: 'dev', subfolder: undefined });
    expect(parseTemplateUrl('https://github.com/acme/starter/tree/dev/').parsed)
      .toEqual({ repoUrl: 'https://github.com/acme/starter', branch: 'dev', subfolder: undefined });
  });

  it('tree form with a branch and subfolder', () => {
    expect(parseTemplateUrl('https://github.com/Om-jannu/create-fs-app/tree/fix-v2/templates/templates/turborepo-nextjs-express-postgresql-prisma/').parsed)
      .toEqual({
        repoUrl: 'https://github.com/Om-jannu/create-fs-app',
        branch: 'fix-v2',
        subfolder: 'templates/templates/turborepo-nextjs-express-postgresql-prisma',
      });
  });

  it('rejects other hosts and malformed URLs', () => {
    for (const url of [
      '',
      'https://gitlab.com/acme/starter',
      'http://github.com/acme/starter',
      'https://github.com.evil.com/acme/starter',
      'https://github.com/acme',
      'github.com/acme/starter',
      'https://github.com/acme/starter/blob/main/README.md',
    ]) {
      expect(parseTemplateUrl(url).valid, url).toBe(false);
    }
  });
});

describe('suggestProjectName', () => {
  it('collapses runs of hyphens and trims them at the ends', () => {
    expect(suggestProjectName('My App!')).toBe('my-app');
    expect(suggestProjectName('My  App')).toBe('my-app');
    expect(suggestProjectName('--My--App--')).toBe('my-app');
    expect(suggestProjectName('_my.app')).toBe('my-app');
  });
  it('falls back to my-app when nothing valid is left', () => {
    expect(suggestProjectName('!!!')).toBe('my-app');
  });
});

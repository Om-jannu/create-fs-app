/**
 * Which templates can get JWT auth. The auth part lives in templates/parts/auth/jwt and is
 * composed with the rest of the project (core/compose.ts); the registry entry's `auth` field
 * says whether a stack supports it, and validate-registry checks that field against the part.
 */
import type { ProjectConfig } from '../../types/index.js';
import { getOfficialTemplates, type TemplateMetadata } from '../template-registry.js';

/** True when `template` is composed from parts and its registry entry lists jwt. */
export function templateSupportsAuth(template: TemplateMetadata): boolean {
  return template.parts !== undefined && (template.auth ?? []).includes('jwt');
}

/** Distinct backends of the templates that support JWT auth, in registry order. */
export function authBackends(templates: readonly TemplateMetadata[] = getOfficialTemplates()): string[] {
  const backends = templates.filter(templateSupportsAuth).flatMap(t => (t.stack ? [t.stack.backend] : []));
  return [...new Set(backends)];
}

/** Whether any official template with this backend supports JWT auth. */
export function supportsAuth(backend: string | undefined): boolean {
  return backend !== undefined && authBackends().includes(backend);
}

/** The template with the auth part selected when `config.auth` is jwt; throws when it has no parts. */
export function withAuth(template: TemplateMetadata, config: Pick<ProjectConfig, 'auth'>): TemplateMetadata {
  if (config.auth !== 'jwt') return template;
  if (!template.parts) throw new Error('--auth jwt needs a template composed from parts');
  return { ...template, parts: { ...template.parts, auth: 'jwt' } };
}

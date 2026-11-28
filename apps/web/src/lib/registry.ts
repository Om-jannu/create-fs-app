/**
 * Template data from templates/registry.json, bundled at build time by a
 * static import (Turbopack's root is the monorepo root). Server components
 * only; client islands receive templates as props.
 */
import registryJson from '../../../../templates/registry.json';
import type { Registry, Template } from './types';

const registry = registryJson as unknown as Registry;

const templates: Template[] = Object.entries(registry.official).map(([key, entry]) => ({ key, ...entry }));

/** Official templates in registry order. */
export function getTemplates(): Template[] {
  return templates;
}

export const contributedCount = Object.keys(registry.contributed ?? {}).length;

/** The templates folder in the repo, e.g. https://github.com/Om-jannu/create-fs-app/tree/master/templates */
export const templatesUrl = `${registry.repoUrl}/tree/${registry.branch}/${registry.path}`;

/** Source folder of one official template. */
export function templateSourceUrl(key: string): string {
  return `${templatesUrl}/templates/${key}`;
}

/** Guide for contributing a template. */
export const contributingUrl = `${registry.repoUrl}/blob/${registry.branch}/${registry.path}/CONTRIBUTING.md`;

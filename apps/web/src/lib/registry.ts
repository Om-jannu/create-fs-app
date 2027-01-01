/**
 * Template data from templates/registry.v4.json (48 stacks), bundled at build time by a
 * static import (Turbopack's root is the monorepo root). Server components
 * only; client islands receive templates as props.
 */
import registryJson from '../../../../templates/registry.v4.json';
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

/** The parts folder (base, frontend, backend, data, auth) every official stack is composed from. */
export const partsUrl = `${templatesUrl}/parts`;

/** Guide for contributing a template. */
export const contributingUrl = `${registry.repoUrl}/blob/${registry.branch}/${registry.path}/CONTRIBUTING.md`;

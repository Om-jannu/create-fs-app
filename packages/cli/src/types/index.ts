import { z } from 'zod';

/**
 * A template's stack. Values are CLI values from the registry
 * (e.g. frontend "next.js", backend "nest.js"); they are validated against
 * the active registry, not against a hardcoded list.
 */
export const StackSchema = z.object({
  monorepo: z.string().min(1),
  frontend: z.string().min(1),
  backend:  z.string().min(1),
  database: z.string().min(1),
  orm:      z.string().min(1),
});

export type Stack = z.infer<typeof StackSchema>;

export const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn'] as const;
export const PackageManagerSchema = z.enum(PACKAGE_MANAGERS);
export type PackageManager = z.infer<typeof PackageManagerSchema>;

export const AUTH_STRATEGIES = ['none', 'jwt'] as const;
export const AuthStrategySchema = z.enum(AUTH_STRATEGIES);
export type AuthStrategy = z.infer<typeof AuthStrategySchema>;

/** Coding tools that get a pointer file to AGENTS.md (--agents). AGENTS.md itself is always written. */
export const AGENT_TOOLS = ['claude', 'cursor', 'copilot', 'kiro'] as const;
export const AgentToolSchema = z.enum(AGENT_TOOLS);
export type AgentTool = z.infer<typeof AgentToolSchema>;
/** Everything about a project except its name (also the shape of a preset). */
export const ProjectOptionsSchema = z.object({
  /** Undefined for --template-url (custom) templates. */
  stack:          StackSchema.optional(),
  packageManager: PackageManagerSchema.default('npm'),
  ci:             z.boolean().default(false),   // GitHub Actions CI workflow
  eslint:         z.boolean().default(true),
  prettier:       z.boolean().default(true),
  docker:         z.boolean().default(true),
  auth:           AuthStrategySchema.default('none'),
  agents:         z.array(AgentToolSchema).default([]), // tool pointer files next to AGENTS.md (core/agents.ts)
  welcome:        z.boolean().default(true),    // <cfa-welcome> start page (core/welcome.ts)
  git:            z.boolean().default(true),    // git init + first commit
  install:        z.boolean().default(false),   // install dependencies after scaffolding
});

export const ProjectConfigSchema = ProjectOptionsSchema.extend({
  name: z.string().min(1),
});

export type ProjectOptions = z.infer<typeof ProjectOptionsSchema>;
export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;

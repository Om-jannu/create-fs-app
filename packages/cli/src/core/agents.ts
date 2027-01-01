/**
 * Pointer files for coding tools (--agents).
 *
 * The project instructions live in AGENTS.md only (composed from the parts' agents/ sections, see
 * compose.ts). Each file here names the tool's own file location and points to AGENTS.md, so there
 * is one source of truth. Formats, checked against the tools' documentation:
 *   claude   CLAUDE.md                         markdown; `@AGENTS.md` imports a file (Claude Code reads
 *                                              AGENTS.md itself only when no CLAUDE.md exists)
 *   cursor   .cursor/rules/project.mdc         frontmatter description/globs/alwaysApply
 *   copilot  .github/copilot-instructions.md   plain markdown, repository-wide
 *   kiro     .kiro/steering/project.md         frontmatter `inclusion: always`
 */
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { AGENT_TOOLS, type AgentTool } from '../types/index.js';
const POINTER = 'The project instructions (commands, layout, how to add a resource, testing, files not to edit) are in AGENTS.md at the project root. Read it before changing code. Keep them there: do not copy them into this file.';
const FILES: Record<AgentTool, { path: string; content: string }> = {
  claude: {
    path: 'CLAUDE.md',
    content: `@AGENTS.md\n\n${POINTER}\n`,
  },
  cursor: {
    path: '.cursor/rules/project.mdc',
    content: `---\ndescription: Project instructions for this repository. They are kept in AGENTS.md.\nalwaysApply: true\n---\n\n${POINTER}\n`,
  },
  copilot: {
    path: '.github/copilot-instructions.md',
    content: `${POINTER}\n`,
  },
  kiro: {
    path: '.kiro/steering/project.md',
    content: `---\ninclusion: always\n---\n\n${POINTER}\n`,
  },
};
/** Expand the --agents words: a list of tools, `all`, or `none`. Returns tools in the fixed order. */
export function expandAgents(words: readonly string[]): AgentTool[] {
  const set = new Set<string>();
  for (const word of words) {
    if (word === 'all') AGENT_TOOLS.forEach(t => set.add(t));
    else if (word !== 'none') set.add(word);
  }
  return AGENT_TOOLS.filter(t => set.has(t));
}
/** Project-relative paths of the pointer files for `tools`. */
export function agentPointerPaths(tools: readonly AgentTool[]): string[] {
  return AGENT_TOOLS.filter(t => tools.includes(t)).map(t => FILES[t].path);
}
/** Write the pointer files. Does nothing when the project has no AGENTS.md to point to. Returns the paths written. */
export async function writeAgentPointers(targetDir: string, tools: readonly AgentTool[]): Promise<string[]> {
  if (tools.length === 0 || !existsSync(path.join(targetDir, 'AGENTS.md'))) return [];
  const written: string[] = [];
  for (const tool of AGENT_TOOLS.filter(t => tools.includes(t))) {
    const file = FILES[tool];
    const dest = path.join(targetDir, file.path);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, file.content);
    written.push(file.path);
  }
  return written;
}

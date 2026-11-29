/**
 * Template download from GitHub as a tarball (no git needed).
 *
 * https://codeload.github.com/<owner>/<repo>/tar.gz/<ref> is streamed through
 * node-tar; only entries under <top>/<subfolder>/ are extracted, with the
 * prefix stripped. node-tar rejects absolute paths and ".." entries.
 */

import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import type { ReadableStream as WebReadableStream } from 'stream/web';
import { CliError } from '../utils/cli-error.js';

const DOWNLOAD_TIMEOUT = 60_000;

/** A download failure: `reason` says what went wrong, `fix` what to use instead. */
export class DownloadError extends CliError {
  constructor(reason: string, fix = '--local-templates <dir>') {
    super('Could not download the template', { reason, fix });
    this.name = 'DownloadError';
  }
}

function networkError(reason: string): DownloadError {
  return new DownloadError(`GitHub could not be reached (${reason}). Check your connection.`);
}

export interface DownloadSource {
  /** https://github.com/<owner>/<repo> */
  repoUrl: string;
  /** Branch, tag or commit; "HEAD" = default branch. */
  ref: string;
  /** Path inside the repo; empty/undefined = whole repo. */
  subfolder?: string;
}

export function parseRepo(repoUrl: string): { owner: string; repo: string } {
  const match = repoUrl.match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  if (!match) throw new Error(`Not a GitHub repository URL: ${repoUrl}`);
  return { owner: match[1]!, repo: match[2]! };
}

export function tarballUrl(repoUrl: string, ref: string): string {
  const { owner, repo } = parseRepo(repoUrl);
  return `https://codeload.github.com/${owner}/${repo}/tar.gz/${ref}`;
}

function normalizeSubfolder(subfolder?: string): string {
  return (subfolder ?? '').split('/').filter(Boolean).join('/');
}

async function countEntries(dir: string): Promise<number> {
  try {
    return (await fs.readdir(dir)).length;
  } catch {
    return 0;
  }
}

/**
 * Download `source` and extract it into `destDir`, which must not exist yet.
 * Extraction goes to a sibling temp dir first, so a failed download never
 * leaves a partial `destDir` behind.
 */
export async function downloadTemplate(source: DownloadSource, destDir: string): Promise<void> {
  const { owner, repo } = parseRepo(source.repoUrl);
  const label = `${owner}/${repo}@${source.ref}`;
  const subfolder = normalizeSubfolder(source.subfolder);
  const url = tarballUrl(source.repoUrl, source.ref);

  let res: Response;
  try {
    res = await fetch(url, {
      signal:  AbortSignal.timeout(DOWNLOAD_TIMEOUT),
      headers: { 'User-Agent': 'create-fs-app' },
    });
  } catch (error) {
    const reason = error instanceof Error
      ? (error.cause instanceof Error ? error.cause.message : error.message)
      : String(error);
    throw networkError(reason);
  }

  if (res.status === 404) {
    throw new DownloadError(`Template source not found: ${label} (HTTP 404).\nIf the registry or branch was changed recently, it may not be pushed yet.`);
  }
  if (!res.ok || !res.body) {
    throw networkError(`HTTP ${res.status}`);
  }

  // Loaded on demand so commands like --help never load tar
  const tar = await import('tar');

  const parent = path.dirname(destDir);
  await fs.mkdir(parent, { recursive: true });
  const tmpDir = path.join(parent, `.${path.basename(destDir)}.download-${randomUUID()}`);
  await fs.mkdir(tmpDir);

  // GitHub tarballs have one top-level directory: <repo>-<sha>/
  const depth = subfolder ? subfolder.split('/').length : 0;
  const prefix = subfolder ? `${subfolder}/` : '';

  try {
    try {
      await pipeline(
        Readable.fromWeb(res.body as unknown as WebReadableStream<Uint8Array>),
        tar.x({
          cwd: tmpDir,
          strip: 1 + depth,
          filter: (entryPath: string) => {
            const rest = entryPath.split('/').slice(1).join('/');
            return prefix === '' || rest.startsWith(prefix);
          },
        }),
      );
    } catch (error) {
      throw networkError(error instanceof Error ? error.message : String(error));
    }

    if ((await countEntries(tmpDir)) === 0) {
      throw new DownloadError(subfolder
        ? `Folder "${subfolder}" not found in ${label}.`
        : `Repository ${label} is empty.`, 'create-fs-app list');
    }

    await fs.rename(tmpDir, destDir);
  } catch (error) {
    await fs.rm(tmpDir, { recursive: true, force: true });
    throw error;
  }
}

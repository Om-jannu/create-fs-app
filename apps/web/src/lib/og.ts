/**
 * The site's Open Graph image (src/app/opengraph-image.tsx). Next applies a
 * root file-based image only to pages that do not set openGraph themselves,
 * so routes that define openGraph/twitter list it explicitly.
 */
import { getTemplates } from './registry';
import { SITE_NAME } from './site';

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = `${SITE_NAME}: a frontend, a backend and a database in one Turborepo. ${getTemplates().length} official templates, JWT login on all four backends, AGENTS.md in every project.`;
export const OG_IMAGE = { url: '/opengraph-image', type: 'image/png', alt: OG_ALT, ...OG_SIZE };

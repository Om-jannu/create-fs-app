/**
 * Lithology hatch patterns, rendered once in the root layout and referenced
 * by id from any SVG on the page (fill="url(#hatch-backend)").
 *   stipple  = frontend   dash = packages   brick = backend
 *   wave     = ORM        diagonal slate = database
 * Colours mirror the --litho-* and logo tokens in globals.css.
 */
import type { LayerKey } from '@/lib/types';

export const HATCH_ID: Record<LayerKey, string> = {
  frontend: 'hatch-frontend',
  packages: 'hatch-packages',
  backend: 'hatch-backend',
  orm: 'hatch-orm',
  database: 'hatch-database',
};

export default function HatchDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
    >
      <defs>
        <pattern id={HATCH_ID.frontend} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="#d9c49a" />
          <circle cx="2" cy="3" r="1" fill="#8a5a2b" />
          <circle cx="7" cy="8" r="0.9" fill="#8a5a2b" />
        </pattern>
        <pattern id={HATCH_ID.packages} width="16" height="6" patternUnits="userSpaceOnUse">
          <rect width="16" height="6" fill="#b9b7aa" />
          <path d="M0 3h9" stroke="#23262b" strokeWidth="1" />
        </pattern>
        <pattern id={HATCH_ID.backend} width="24" height="12" patternUnits="userSpaceOnUse">
          <rect width="24" height="12" fill="#ff7a52" />
          <path d="M0 0h24M0 6h24M8 0v6M20 6v6" stroke="#23262b" strokeWidth="1.2" fill="none" />
        </pattern>
        <pattern id={HATCH_ID.orm} width="20" height="8" patternUnits="userSpaceOnUse">
          <rect width="20" height="8" fill="#2ec4b6" />
          <path d="M0 4q5-4 10 0t10 0" stroke="#23262b" strokeWidth="1.1" fill="none" />
        </pattern>
        <pattern id={HATCH_ID.database} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="#3b3f45" />
          <path d="M0 10L10 0M-2 2L2-2M8 12l4-4" stroke="#8a8f86" strokeWidth="1.1" />
        </pattern>
      </defs>
    </svg>
  );
}

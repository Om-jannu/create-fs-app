'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './CopyButton.module.css';

type Status = 'idle' | 'copied' | 'failed';

interface CopyButtonProps {
  text: string;
  /** Visible label; the accessible name adds what is copied. */
  label?: string;
  /** What the button copies, for its accessible name ("Copy command"). */
  subject?: string;
  /** 'ink' sits on the solid ink command bar; 'ground' on the paper. */
  tone?: 'ink' | 'ground';
  disabled?: boolean;
  className?: string;
}

/** Copy through a hidden textarea when the async clipboard API is missing (http, old browsers). */
function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

export default function CopyButton({
  text,
  label = 'Copy',
  subject = 'command',
  tone = 'ground',
  disabled = false,
  className,
}: CopyButtonProps) {
  const [status, setStatus] = useState<Status>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      } else {
        ok = legacyCopy(text);
      }
    } catch {
      ok = legacyCopy(text);
    }
    setStatus(ok ? 'copied' : 'failed');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus('idle'), 2000);
  }

  const visible = status === 'copied' ? 'Copied' : status === 'failed' ? 'Select and copy' : label;
  const announcement =
    status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed. Select the command and copy it.' : '';

  return (
    <span className={[styles.wrap, className].filter(Boolean).join(' ')}>
      <button
        type="button"
        className={styles.button}
        data-tone={tone}
        data-status={status}
        onClick={copy}
        disabled={disabled}
        aria-label={`${label} ${subject}`}
      >
        {visible}
      </button>
      <span role="status" aria-live="polite" className="visually-hidden">
        {announcement}
      </span>
    </span>
  );
}

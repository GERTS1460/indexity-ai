import { useState } from 'react';
import type { ThemeColor } from '../types';

// Exact flat Swiss-editorial mark matching public/indexity-avatar.jpg:
// crisp circular dot top-left + two rounded diagonal index strokes.
export function IndexityMark({
  size = 24,
  color = 'blue',
  className = '',
}: {
  size?: number;
  color?: ThemeColor;
  className?: string;
}) {
  if (color === 'rainbow') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 ${className}`}
        aria-label="INDEXITY"
      >
        <circle cx="11.2" cy="11.2" r="3.6" fill="#b83a3a" />
        <rect
          x="5.5"
          y="16.5"
          width="21"
          height="5.2"
          rx="2.6"
          transform="rotate(-45 16 19.1)"
          fill="#2d6a4f"
        />
        <rect
          x="11"
          y="22"
          width="21"
          height="5.2"
          rx="2.6"
          transform="rotate(-45 21.5 24.6)"
          fill="#2b4c7e"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      style={{ color: 'var(--accent)' }}
      aria-label="INDEXITY"
    >
      <circle cx="11.2" cy="11.2" r="3.6" fill="currentColor" />
      <rect
        x="5.5"
        y="16.5"
        width="21"
        height="5.2"
        rx="2.6"
        transform="rotate(-45 16 19.1)"
        fill="currentColor"
      />
      <rect
        x="11"
        y="22"
        width="21"
        height="5.2"
        rx="2.6"
        transform="rotate(-45 21.5 24.6)"
        fill="currentColor"
      />
    </svg>
  );
}

export function formatLatency(ms?: number) {
  if (!ms || ms <= 0) return '';
  if (ms < 1000) return `${Math.round(ms)} мс`;
  return `${(ms / 1000).toFixed(1)} с`;
}

export function useCopyText() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };
  return { copied, copy };
}

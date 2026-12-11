import { useId } from 'react';

/**
 * The guest contract's picture: a tall arch opening onto a sunrise over a skyline, a dashed flight
 * path crossing it, a thin gold line around it (mockup «صفحهٔ قرارداد برای کاربر سرد»). Decorative.
 */
export function DawnArch({ className }: { className?: string }) {
  // Several on one page (or a hot reload) must not share gradient ids.
  const id = useId().replace(/:/g, '');
  return (
    <svg aria-hidden="true" viewBox="0 0 420 460" className={className}>
      <defs>
        <linearGradient id={`${id}-dawn`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a0f42" />
          <stop offset="0.45" stopColor="#c2477f" />
          <stop offset="0.75" stopColor="#efb08a" />
          <stop offset="1" stopColor="#f8dcc0" />
        </linearGradient>
        <radialGradient id={`${id}-sun`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6e8" />
          <stop offset="0.6" stopColor="#ffe6c4" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd9b0" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-arch`}>
          <path d="M70 460V200a140 140 0 0 1 280 0v260Z" />
        </clipPath>
      </defs>
      <g fill="#fff">
        <circle cx="20" cy="70" r="1.2" opacity="0.7" />
        <circle cx="400" cy="40" r="1.4" opacity="0.8" />
        <circle cx="390" cy="180" r="1" opacity="0.6" />
        <circle cx="30" cy="250" r="1.1" opacity="0.6" />
        <circle cx="230" cy="18" r="0.9" opacity="0.5" />
      </g>
      <path
        d="M58 460V200a152 152 0 0 1 304 0v260"
        fill="none"
        stroke="#e9c98f"
        strokeOpacity="0.55"
      />
      <g clipPath={`url(#${id}-arch)`}>
        <rect x="70" y="60" width="280" height="400" fill={`url(#${id}-dawn)`} />
        <circle cx="210" cy="380" r="100" fill={`url(#${id}-sun)`} />
        <circle cx="210" cy="380" r="34" fill="#fffaf2" />
        <rect x="70" y="380" width="280" height="80" fill="#3d0a2b" opacity="0.92" />
        <path d="M70 380h280" stroke="#ffe9cf" opacity="0.8" />
        <path
          d="M88 380v-40h18v-18h12v58Zm42 0v-28l16-16 16 16v28Zm132 0v-50h12v-24h10v24h12v50Zm44 0v-34h26v34Z"
          fill="#3d0a2b"
          opacity="0.92"
        />
        <path
          d="M96 290c64-50 154-70 222-62"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.8"
          strokeDasharray="3 5"
        />
        <path d="M312 223l18 6.9-18 3.1 4-5Z" fill="#fff" />
      </g>
    </svg>
  );
}

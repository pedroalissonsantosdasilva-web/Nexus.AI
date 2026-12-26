import React, { useId } from 'react';

interface NexusLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showVersion?: boolean;
}

export const NexusLogo: React.FC<NexusLogoProps> = ({ size = 'sm', showVersion = false }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const barGradId = `nx-bar-${uid}`;
  const diagGradId = `nx-diag-${uid}`;

  const iconDims = size === 'lg' ? 'h-12 w-12' : size === 'md' ? 'h-9 w-9' : 'h-7 w-7';
  const titleClass =
    size === 'lg'
      ? 'text-2xl font-bold tracking-tight'
      : size === 'md'
        ? 'text-lg font-bold tracking-tight'
        : 'text-[15px] font-bold tracking-tight';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDims} shrink-0`}
        role="img"
        aria-label="Ícone NEXUS AI"
      >
        <defs>
          <linearGradient id={barGradId} x1="16" y1="14" x2="48" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#6D28D9" />
          </linearGradient>
          <linearGradient id={diagGradId} x1="18" y1="14" x2="46" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DDD6FE" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill="#0F0F14"
          stroke="#8B5CF6"
          strokeOpacity="0.45"
          strokeWidth="1.75"
        />
        <rect x="19" y="15" width="7.5" height="34" rx="1.5" fill={`url(#${barGradId})`} />
        <rect x="37.5" y="15" width="7.5" height="34" rx="1.5" fill={`url(#${barGradId})`} />
        <path d="M19 15H27L45 49H37L19 15Z" fill={`url(#${diagGradId})`} />
      </svg>

      <div className="flex items-baseline gap-2 whitespace-nowrap shrink-0">
        <span
          className={`${titleClass} text-[#F8FAFC]`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          NEXUS AI
        </span>
        {showVersion && (
          <span className="text-[11px] font-medium tracking-wide text-[#A78BFA] tabular-nums">
            BETA 0.1
          </span>
        )}
      </div>
    </div>
  );
};

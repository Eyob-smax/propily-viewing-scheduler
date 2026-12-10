'use client';

import { useId } from 'react';

interface PropilyLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-7 w-7 rounded-lg', svg: 'h-[18px] w-[18px]', text: 'text-[15px]' },
  md: { box: 'h-8 w-8 rounded-[10px]', svg: 'h-[20px] w-[20px]', text: 'text-[17px]' },
  lg: { box: 'h-10 w-10 rounded-xl', svg: 'h-[26px] w-[26px]', text: 'text-xl' },
};

const SYMBOL_CLIP_PATH =
  'M6 278V119C6 56 56 6 120 6C182 6 233 56 233 118C233 179 184 221 123 221C106 221 91 218 79 212V230C79 261 57 283 27 283H13Q6 283 6 278Z M164 117A44 44 0 1 0 76 117A44 44 0 1 0 164 117Z M290 199A33 33 0 1 0 224 199A33 33 0 1 0 290 199Z';

/**
 * Official Propily ribbon emblem + wordmark in Propily Emerald & Forest.
 */
export function PropilyLogo({
  variant = 'dark',
  size = 'md',
  showWordmark = true,
  subtitle,
}: PropilyLogoProps) {
  const uid = useId().replace(/:/g, '');
  const s = SIZE_MAP[size];
  const isLight = variant === 'light';

  const ribbonId = `propily-ribbon-${uid}`;
  const stemId = `propily-stem-${uid}`;
  const dotId = `propily-dot-${uid}`;
  const clipId = `propily-clip-${uid}`;

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`inline-flex shrink-0 items-center justify-center shadow-xs ${s.box} ${
          isLight
            ? 'bg-[#0B2E27]/60 border border-[#9BE9CA]/20'
            : 'bg-[#EFFAF4] border border-[#D6EDE3]'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 295 290" fill="none" className={s.svg}>
          <defs>
            {isLight ? (
              <linearGradient id={ribbonId} x1="0%" y1="100%" x2="100%" y2="0%">
                <stop stopColor="#FFFFFF" />
                <stop offset="0.35" stopColor="#B6F5DD" />
                <stop offset="0.7" stopColor="#16C784" />
                <stop offset="1" stopColor="#00A96C" />
              </linearGradient>
            ) : (
              <linearGradient id={ribbonId} x1="0%" y1="100%" x2="100%" y2="0%">
                <stop stopColor="#9BE9CA" />
                <stop offset="0.45" stopColor="#16C784" />
                <stop offset="1" stopColor="#00A96C" />
              </linearGradient>
            )}

            {isLight ? (
              <linearGradient id={stemId} x1="0%" y1="100%" x2="65%" y2="0%">
                <stop stopColor="#FFFFFF" />
                <stop offset="0.65" stopColor="#FFFFFF" />
                <stop offset="1" stopColor="#9BE9CA" />
              </linearGradient>
            ) : (
              <linearGradient id={stemId} x1="0%" y1="100%" x2="65%" y2="0%">
                <stop stopColor="#103F35" />
                <stop offset="0.6" stopColor="#103F35" />
                <stop offset="1" stopColor="#16735A" />
              </linearGradient>
            )}

            <radialGradient id={dotId}>
              <stop stopColor="#9BE9CA" />
              <stop offset="1" stopColor="#16C784" />
            </radialGradient>

            <clipPath id={clipId}>
              <path d={SYMBOL_CLIP_PATH} clipRule="evenodd" />
            </clipPath>
          </defs>

          <g clipPath={`url(#${clipId})`}>
            <rect width="295" height="290" fill={`url(#${ribbonId})`} />
            <path
              fill={`url(#${stemId})`}
              d="M0 290V85Q5 16 80 0Q132 14 153 59Q168 97 125 134Q102 147 79 145V245Q66 285 0 290Z"
            />
            <path
              fill={isLight ? '#9BE9CA' : '#103F35'}
              opacity={isLight ? 0.45 : 0.12}
              d="M79 145Q147 181 230 115Q229 221 123 221Q96 221 79 212Z"
            />
            <circle cx="257" cy="199" r="38" fill={`url(#${dotId})`} />
          </g>
        </svg>
      </span>

      {showWordmark && (
        <div className="leading-none">
          <span
            className={`font-bold tracking-tight block ${s.text} ${
              isLight ? 'text-white' : 'text-[#103F35]'
            }`}
          >
            Propily
          </span>
          {subtitle && (
            <span
              className={`block text-[10px] font-medium tracking-wider uppercase mt-0.5 ${
                isLight ? 'text-[#9BE9CA]/80' : 'text-[#4A625B]'
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

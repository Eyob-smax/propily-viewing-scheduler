'use client';

interface PropilyLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-7 w-7 rounded-lg', svg: 'h-4 w-4', text: 'text-[15px]' },
  md: { box: 'h-8 w-8 rounded-[10px]', svg: 'h-[18px] w-[18px]', text: 'text-[17px]' },
  lg: { box: 'h-10 w-10 rounded-xl', svg: 'h-[22px] w-[22px]', text: 'text-xl' },
};

/**
 * Propily geometric emblem: soft-curved 'P' + architectural keyway dot in Propily Emerald & Forest.
 */
export function PropilyLogo({
  variant = 'dark',
  size = 'md',
  showWordmark = true,
  subtitle,
}: PropilyLogoProps) {
  const s = SIZE_MAP[size];
  const isLight = variant === 'light';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`inline-flex shrink-0 items-center justify-center shadow-xs ${s.box} ${
          isLight ? 'bg-[#16C784] text-[#103F35]' : 'bg-[#103F35] text-[#16C784]'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" className={s.svg}>
          {/* Soft geometric Propily 'P' + roofline arch */}
          <path
            d="M7 19.5V7.75C7 5.955 8.455 4.5 10.25 4.5H13.5C16.538 4.5 19 6.962 19 10C19 13.038 16.538 15.5 13.5 15.5H10.25"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Subtle architectural location pin dot */}
          <circle cx="13.25" cy="10" r="1.9" fill={isLight ? '#103F35' : '#9BE9CA'} />
        </svg>
      </span>

      {showWordmark && (
        <div className="leading-none">
          <span
            className={`font-bold tracking-tight block ${s.text} ${
              isLight ? 'text-white' : 'text-[#103F35]'
            }`}
          >
            propily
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

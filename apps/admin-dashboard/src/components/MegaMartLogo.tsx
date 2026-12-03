import React from 'react';

interface MegaMartLogoProps {
  size?: 'sm' | 'md' | 'lg';
  iconOnly?: boolean;
  showTagline?: boolean;
  variant?: 'dark' | 'light';
}

export const MegaMartLogo: React.FC<MegaMartLogoProps> = ({
  size = 'md',
  iconOnly = false,
  showTagline = false,
  variant = 'dark',
}) => {
  const dims =
    size === 'sm'
      ? { icon: 34, textClass: 'text-base', pillW: 'w-10 h-1' }
      : size === 'lg'
      ? { icon: 52, textClass: 'text-2xl', pillW: 'w-16 h-1.5' }
      : { icon: 40, textClass: 'text-lg', pillW: 'w-12 h-1' };

  const wordColor = variant === 'dark' ? 'text-[#10A34A]' : 'text-[#0F7B3E]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Stylized 3-Stripe Cart M + 2 Wheels Icon */}
      <div
        style={{ width: dims.icon, height: dims.icon }}
        className="rounded-xl bg-[#362520] flex items-center justify-center shadow-md border border-white/10 flex-shrink-0 p-1.5"
      >
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-label="Mega Mart Logo">
          {/* Red bar */}
          <polygon points="18,16 34,16 24,72 8,72" fill="#B91C1C" />
          {/* Orange bar */}
          <polygon points="44,16 60,16 50,72 34,72" fill="#F95715" />
          {/* Forest green bar */}
          <polygon points="70,16 86,16 76,72 60,72" fill="#0F7B3E" />
          {/* Two silver-white cart wheels */}
          <circle cx="29" cy="80" r="8.5" fill="#E5E7EB" />
          <circle cx="29" cy="80" r="4.5" fill="#FFFFFF" />
          <circle cx="56" cy="80" r="8.5" fill="#E5E7EB" />
          <circle cx="56" cy="80" r="4.5" fill="#FFFFFF" />
        </svg>
      </div>

      {!iconOnly && (
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-1">
            <span className={`font-extrabold tracking-tight ${dims.textClass} ${wordColor}`}>
              Mega <span className={variant === 'dark' ? 'text-white' : 'text-[#0F7B3E]'}>Mart</span>
            </span>
          </div>
          {showTagline && (
            <div className="mt-1 flex items-center gap-1.5">
              <span className={`${dims.pillW} rounded-full bg-slate-200/80 inline-block`} />
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-300">
                10 Min Delivery
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

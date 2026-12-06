import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  showZhSub?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, showZhSub = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none group">
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1C2230] to-[#0B0E14] ring-1 ring-[#C89B3C]/45 shadow-md transition-transform duration-200 group-hover:scale-105">
        <svg viewBox="0 0 36 36" className="h-5 w-5" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="novaStarGrad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FBE6A2" />
              <stop offset="50%" stopColor="#C89B3C" />
              <stop offset="100%" stopColor="#9A6E1C" />
            </linearGradient>
          </defs>
          <path
            d="M18 2L21.9 14.1L34 18L21.9 21.9L18 34L14.1 21.9L2 18L14.1 14.1L18 2Z"
            fill="url(#novaStarGrad)"
          />
          <circle cx="18" cy="18" r="2.8" fill="#0F1218" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className={`font-extrabold tracking-tight ${compact ? 'text-lg' : 'text-[21px]'}`}>
          <span className="text-[#E6B958]">4D</span>
          <span className="text-white">Nova</span>
        </span>
        {showZhSub && !compact && (
          <span className="mt-0.5 text-[10px] font-medium tracking-[0.18em] text-[#C89B3C]/90">
            星耀万字
          </span>
        )}
      </span>
    </span>
  );
};

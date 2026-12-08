import React from 'react';
import type { SceneType } from '../types';

interface AvatarPortraitProps {
  seed: string;
  scene?: SceneType;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const PALETTES = [
  { bg: '#EAE6DF', shirt: '#2E4A3E', accent: '#D88B56', hair: '#232326' },
  { bg: '#E3ECE8', shirt: '#1F3A52', accent: '#5D9C84', hair: '#2B2523' },
  { bg: '#EFE9E4', shirt: '#5C3D31', accent: '#C87A65', hair: '#1E1E22' },
  { bg: '#E6EAF0', shirt: '#333C4D', accent: '#6B8CAE', hair: '#28262B' },
  { bg: '#EDEBE3', shirt: '#3F4E3C', accent: '#A49065', hair: '#22201E' },
  { bg: '#EBE6EE', shirt: '#463A54', accent: '#8E7AA8', hair: '#211F26' },
];

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Editorial minimalist illustrated portrait (Notion / Hinge / Monocle style)
 * Replaces corporate 2-letter colored squares with warm, human character illustrations.
 */
export const AvatarPortrait: React.FC<AvatarPortraitProps> = ({
  seed,
  size = 'md',
  className = '',
}) => {
  const h = hashSeed(seed);
  const palette = PALETTES[h % PALETTES.length];
  const hasGlasses = h % 2 === 0;
  const hairVariant = h % 3;

  const dims = {
    sm: 'w-9 h-9 rounded-full',
    md: 'w-12 h-12 rounded-full',
    lg: 'w-16 h-16 rounded-2xl',
    xl: 'w-24 h-24 rounded-3xl',
  }[size];

  return (
    <div
      className={`overflow-hidden shrink-0 select-none flex items-end justify-center border border-black/[0.06] ${dims} ${className}`}
      style={{ backgroundColor: palette.bg }}
    >
      <svg viewBox="0 0 80 80" className="w-full h-full" fill="none">
        {/* Soft background sun/circle */}
        <circle cx="58" cy="22" r="10" fill={palette.accent} fillOpacity="0.18" />

        {/* Shoulders / Shirt */}
        <path
          d="M14 82C14 66.5 25.5 58 40 58C54.5 58 66 66.5 66 82H14Z"
          fill={palette.shirt}
        />
        {/* Collar detail */}
        <path d="M33 58L40 66L47 58" stroke="#FAF8F5" strokeWidth="2" strokeLinecap="round" />

        {/* Neck */}
        <rect x="35" y="47" width="10" height="13" rx="5" fill="#F2D6C2" />

        {/* Head */}
        <rect x="25" y="21" width="30" height="32" rx="14" fill="#F7DEC9" />

        {/* Hair styles */}
        {hairVariant === 0 && (
          <path
            d="M24 33C24 22 31 17 40 17C49 17 56 22 56 33C53 27 47 25 40 25C33 25 27 27 24 33Z"
            fill={palette.hair}
          />
        )}
        {hairVariant === 1 && (
          <path
            d="M23 36C22 22 30 16 41 16C51 16 57 23 57 35C57 39 56 44 54 46C54 34 50 26 40 26C31 26 26 31 25 43C24 41 23 38 23 36Z"
            fill={palette.hair}
          />
        )}
        {hairVariant === 2 && (
          <path
            d="M25 31C25 21 32 17 41 17C50 17 55 22 55 31C51 27 45 24 36 25C30 26 27 28 25 31Z"
            fill={palette.hair}
          />
        )}

        {/* Eyes */}
        <circle cx="34" cy="36" r="1.7" fill="#232326" />
        <circle cx="46" cy="36" r="1.7" fill="#232326" />

        {/* Optional Glasses */}
        {hasGlasses && (
          <g stroke="#2C2C30" strokeWidth="1.4">
            <circle cx="34" cy="36" r="4.6" fill="#FFFFFF" fillOpacity="0.2" />
            <circle cx="46" cy="36" r="4.6" fill="#FFFFFF" fillOpacity="0.2" />
            <line x1="38.6" y1="36" x2="41.4" y2="36" />
          </g>
        )}

        {/* Calm friendly smile */}
        <path
          d="M36.5 44C38 45.6 42 45.6 43.5 44"
          stroke="#8C5A48"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

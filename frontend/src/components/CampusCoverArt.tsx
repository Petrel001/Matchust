import React from 'react';
import type { SceneType } from '../types';

interface CampusCoverArtProps {
  scene: SceneType;
  seed?: string;
  campus?: string;
  className?: string;
  compact?: boolean;
}

const SCENE_META: Record<SceneType, { img: string; landmark: string; dot: string }> = {
  team: {
    img: '/art/cover-team.jpg',
    landmark: '亮胜楼 · 梧桐语协作舱',
    dot: 'bg-[#F2CC8F]',
  },
  badminton: {
    img: '/art/cover-badminton.jpg',
    landmark: '西边体育馆 · 光谷球场',
    dot: 'bg-[#A7E6CF]',
  },
  study: {
    img: '/art/cover-study.jpg',
    landmark: '东校区图书馆 · 静音席',
    dot: 'bg-[#FAD691]',
  },
  casual: {
    img: '/art/cover-casual.jpg',
    landmark: '喻家山麓 · 醉晚亭畔',
    dot: 'bg-[#F9D5A7]',
  },
};

/**
 * Museum-grade Japanese editorial gouache campus scene photography/artwork covers.
 */
export const CampusCoverArt: React.FC<CampusCoverArtProps> = ({
  scene,
  campus = '',
  className = '',
  compact = false,
}) => {
  const meta = SCENE_META[scene] || SCENE_META.team;
  const shortCampus = campus.replace('公寓', '').replace('（', ' · ').replace('）', '');

  return (
    <div className={`relative overflow-hidden select-none bg-[#1E2428] ${className}`}>
      <img
        src={meta.img}
        alt={meta.landmark}
        className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
        draggable={false}
      />
      {/* Editorial cinematic scrim so typography & badges stay crisp */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/25" />

      <div
        className={`absolute ${
          compact ? 'top-2.5 left-3.5 text-[11px]' : 'top-3.5 left-5 text-[12px]'
        } flex items-center gap-1.5 text-white/95 font-medium tracking-wide drop-shadow-xs`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
        <span>{meta.landmark}</span>
        {shortCampus && !compact && <span className="text-white/70">· {shortCampus}</span>}
      </div>
    </div>
  );
};

import React from 'react';
import type { SceneType } from '../types';

interface CampusCoverArtProps {
  scene: SceneType;
  seed: string;
  campus?: string;
  className?: string;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Hand-crafted atmospheric SVG cover illustrations evoking iconic HUST campus moments:
 * - team: 亮胜楼 / 梧桐语夜晚极客工作台与窗外银杏剪影
 * - badminton: 西边体育馆 / 光谷球场阳光几何球场与羽球弧线
 * - study: 东校区图书馆三楼暖黄台灯与书页静夜
 * - casual: 喻家山日落层峦与醉晚亭湖畔微风
 */
export const CampusCoverArt: React.FC<CampusCoverArtProps> = ({
  scene,
  seed,
  campus = '',
  className = '',
}) => {
  const variant = hashStr(seed) % 2;
  const shortCampus = campus.replace('公寓', '').replace('（', ' · ').replace('）', '');

  if (scene === 'team') {
    return (
      <div
        className={`relative overflow-hidden select-none ${className}`}
        style={{
          background:
            variant === 0
              ? 'linear-gradient(135deg, #172026 0%, #1F313B 58%, #2C464F 100%)'
              : 'linear-gradient(135deg, #1D1F2B 0%, #293242 60%, #374955 100%)',
        }}
      >
        <svg viewBox="0 0 600 160" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid slice">
          {/* Soft warm desk lamp glow */}
          <defs>
            <radialGradient id={`glow-team-${seed}`} cx="76%" cy="30%" r="55%">
              <stop offset="0%" stopColor="#F4C98E" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#F4C98E" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="600" height="160" fill={`url(#glow-team-${seed})`} />

          {/* Architectural window panes overlooking HUST night */}
          <g stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1">
            <line x1="340" y1="0" x2="340" y2="160" />
            <line x1="470" y1="0" x2="470" y2="160" />
            <line x1="280" y1="54" x2="600" y2="54" />
          </g>

          {/* Subtle glowing wireframe / code cards floating in perspective */}
          <g transform="translate(360, 26)">
            <rect
              x="0"
              y="0"
              width="126"
              height="82"
              rx="10"
              fill="#FFFFFF"
              fillOpacity="0.07"
              stroke="#FFFFFF"
              strokeOpacity="0.16"
            />
            <circle cx="14" cy="14" r="3" fill="#E07A5F" fillOpacity="0.8" />
            <circle cx="24" cy="14" r="3" fill="#F2CC8F" fillOpacity="0.8" />
            <circle cx="34" cy="14" r="3" fill="#81B29A" fillOpacity="0.8" />
            <rect x="14" y="28" width="56" height="5" rx="2.5" fill="#81B29A" fillOpacity="0.55" />
            <rect x="14" y="40" width="88" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.22" />
            <rect x="14" y="50" width="70" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.16" />
            <rect x="14" y="62" width="42" height="8" rx="4" fill="#F2CC8F" fillOpacity="0.38" />
          </g>

          {/* Overlapping UI design artboard */}
          <g transform="translate(462, 52)">
            <rect
              x="0"
              y="0"
              width="102"
              height="74"
              rx="10"
              fill="#18242C"
              fillOpacity="0.85"
              stroke="#F2CC8F"
              strokeOpacity="0.35"
            />
            <circle cx="30" cy="34" r="14" stroke="#81B29A" strokeOpacity="0.65" strokeWidth="2" fill="none" />
            <rect x="52" y="23" width="34" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.4" />
            <rect x="52" y="34" width="24" height="5" rx="2.5" fill="#F2CC8F" fillOpacity="0.55" />
          </g>

          {/* HUST Ginkgo leaf minimal motif */}
          <path
            d="M295 118 C295 98, 318 90, 324 104 C330 92, 346 105, 330 120 C318 130, 302 128, 295 118 Z"
            fill="#F2CC8F"
            fillOpacity="0.2"
          />
        </svg>
        <div className="absolute top-3.5 left-5 flex items-center gap-2 text-[11.5px] text-white/75 font-medium tracking-wide">
          <span className="w-1.5 h-1.5 rounded-full bg-[#81B29A]" />
          <span>亮胜楼 · 梧桐语协作舱</span>
          {shortCampus && <span className="text-white/45">· {shortCampus}</span>}
        </div>
      </div>
    );
  }

  if (scene === 'badminton') {
    return (
      <div
        className={`relative overflow-hidden select-none ${className}`}
        style={{
          background:
            variant === 0
              ? 'linear-gradient(135deg, #134E40 0%, #1B6B57 55%, #2D866E 100%)'
              : 'linear-gradient(135deg, #17464F 0%, #1F6865 58%, #34877B 100%)',
        }}
      >
        <svg viewBox="0 0 600 160" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid slice">
          {/* Sunbeam across gymnasium */}
          <polygon points="240,0 410,0 520,160 310,160" fill="#FFFFFF" fillOpacity="0.07" />

          {/* Perspective badminton court lines */}
          <g stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1.6" fill="none">
            <path d="M290 155 L385 38 L575 38 L525 155 Z" />
            <line x1="338" y1="96" x2="550" y2="96" />
            <line x1="436" y1="38" x2="408" y2="155" />
          </g>

          {/* Graceful shuttlecock trajectory arc */}
          <path
            d="M265 130 Q 385 18 492 74"
            stroke="#F7E3AF"
            strokeWidth="1.8"
            strokeDasharray="4 4"
            fill="none"
            strokeOpacity="0.75"
          />
          {/* Minimal shuttlecock icon at end of arc */}
          <g transform="translate(492, 74) rotate(28)">
            <circle cx="0" cy="0" r="4.5" fill="#FFFDF7" />
            <path d="M-4 -2 L-14 -8 L-12 0 L-14 8 L-4 2 Z" fill="#FFFDF7" fillOpacity="0.82" />
          </g>
        </svg>
        <div className="absolute top-3.5 left-5 flex items-center gap-2 text-[11.5px] text-white/85 font-medium tracking-wide">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F7E3AF]" />
          <span>西边体育馆 · 光谷球场</span>
          {shortCampus && <span className="text-white/55">· {shortCampus}</span>}
        </div>
      </div>
    );
  }

  if (scene === 'study') {
    return (
      <div
        className={`relative overflow-hidden select-none ${className}`}
        style={{
          background:
            variant === 0
              ? 'linear-gradient(135deg, #2B2623 0%, #3E352F 55%, #54473D 100%)'
              : 'linear-gradient(135deg, #232A27 0%, #323E38 58%, #46554C 100%)',
        }}
      >
        <svg viewBox="0 0 600 160" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id={`lamp-study-${seed}`} cx="72%" cy="38%" r="48%">
              <stop offset="0%" stopColor="#FAD691" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#FAD691" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="600" height="160" fill={`url(#lamp-study-${seed})`} />

          {/* Library bookshelf rhythm in background */}
          <g fill="#FFFFFF" fillOpacity="0.05">
            <rect x="290" y="22" width="10" height="52" rx="2" />
            <rect x="303" y="28" width="12" height="46" rx="2" />
            <rect x="318" y="18" width="9" height="56" rx="2" />
            <rect x="331" y="25" width="11" height="49" rx="2" transform="rotate(6 331 25)" />
          </g>

          {/* Iconic green library banker's lamp */}
          <g transform="translate(425, 22)">
            <path d="M36 96 L64 96" stroke="#D9B878" strokeWidth="3" strokeLinecap="round" />
            <path d="M50 96 L50 38" stroke="#D9B878" strokeWidth="2.4" />
            {/* Cone of warm light */}
            <polygon points="22,42 78,42 104,116 -4,116" fill="#FCE1A6" fillOpacity="0.14" />
            {/* Emerald shade */}
            <path d="M20 42 C24 24, 76 24, 80 42 Z" fill="#2E7D63" stroke="#D9B878" strokeWidth="1.5" />
          </g>

          {/* Open notebook pages on desk */}
          <g transform="translate(345, 112)">
            <path d="M0 14 Q 32 4 64 14 Q 96 4 128 14 L 122 28 Q 92 19 64 28 Q 36 19 6 28 Z" fill="#FAF6EE" fillOpacity="0.28" />
          </g>
        </svg>
        <div className="absolute top-3.5 left-5 flex items-center gap-2 text-[11.5px] text-amber-100/80 font-medium tracking-wide">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
          <span>东校区图书馆 · 静音自习席</span>
          {shortCampus && <span className="text-white/45">· {shortCampus}</span>}
        </div>
      </div>
    );
  }

  // casual: 喻家山日落与醉晚亭
  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{
        background: 'linear-gradient(135deg, #3D4E48 0%, #5B6B5E 50%, #9E7B66 100%)',
      }}
    >
      <svg viewBox="0 0 600 160" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid slice">
        {/* Warm dusk sun over Yujiashan */}
        <circle cx="468" cy="54" r="26" fill="#F9D5A7" fillOpacity="0.55" />
        <circle cx="468" cy="54" r="46" fill="#F9D5A7" fillOpacity="0.16" />

        {/* Layered Yujiashan forest hills */}
        <path
          d="M210 160 Q 330 78 445 118 T 600 92 L 600 160 Z"
          fill="#2B3A35"
          fillOpacity="0.45"
        />
        <path
          d="M280 160 Q 415 96 525 128 T 600 116 L 600 160 Z"
          fill="#1E2A26"
          fillOpacity="0.58"
        />
      </svg>
      <div className="absolute top-3.5 left-5 flex items-center gap-2 text-[11.5px] text-white/85 font-medium tracking-wide">
        <span className="w-1.5 h-1.5 rounded-full bg-[#F9D5A7]" />
        <span>喻家山麓 · 醉晚亭畔</span>
        {shortCampus && <span className="text-white/55">· {shortCampus}</span>}
      </div>
    </div>
  );
};

import { useMemo } from 'react';
import { buildAvatarSvg, type AvatarOptions } from '../lib/avatar';
import type { Portrait } from '../types';
import { API_BASE } from '../api';

/** 纸纹颗粒：一张 96px 的噪声贴图平铺，用正片叠底压在头像上，让平涂色块有版画质感。 */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.3 0 0 0 -0.35'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`,
)}")`;

interface GeneratedAvatarProps {
  seed: string;
  portrait?: Portrait | null;
  size?: number;
  className?: string;
  /** 传入后作为无障碍标签；不传则视为纯装饰。 */
  label?: string;
  /** 编辑器和样板页可传入尚未保存的换装选项。 */
  options?: AvatarOptions;
  grain?: boolean;
}

/** 使用名片照片或剪纸肖像，照片读取失败时显示同一名片的剪纸形象。 */
export function GeneratedAvatar({
  seed,
  portrait,
  size = 40,
  className = '',
  label,
  options,
  grain = true,
}: GeneratedAvatarProps) {
  // options 通常是内联对象：用序列化后的字符串做依赖，保证 useMemo 稳定
  const optionsKey = JSON.stringify(options ?? portrait?.options ?? {});
  const stableOptions = useMemo<AvatarOptions | undefined>(
    () => (optionsKey ? (JSON.parse(optionsKey) as AvatarOptions) : undefined),
    [optionsKey],
  );
  const displaySeed = portrait?.seed ?? seed;
  const svg = useMemo(() => buildAvatarSvg(displaySeed, stableOptions), [displaySeed, stableOptions]);
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`relative inline-block shrink-0 overflow-hidden rounded-full select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <span className="block w-full h-full" dangerouslySetInnerHTML={{ __html: svg }} />
      {grain && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12] mix-blend-multiply"
          style={{ backgroundImage: GRAIN, backgroundSize: '96px 96px' }}
        />
      )}
      {portrait?.photo_url && (
        <img key={portrait.photo_url} src={`${API_BASE}${portrait.photo_url}`} alt="" className="absolute inset-0 size-full object-cover"
          onError={(e) => { e.currentTarget.hidden = true; }} />
      )}
    </span>
  );
}

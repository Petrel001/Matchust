import type { SceneType } from '../types';

interface SceneImageProps {
  scene: SceneType;
  sizes: string;
  className: string;
}

export function SceneImage({ scene, sizes, className }: SceneImageProps) {
  const url = `${import.meta.env.BASE_URL}media/scene-${scene}`;

  return (
    <img
      src={`${url}.webp`}
      srcSet={`${url}-small.webp 384w, ${url}.webp 800w`}
      sizes={sizes}
      width={800}
      height={400}
      alt=""
      decoding="async"
      className={className}
    />
  );
}

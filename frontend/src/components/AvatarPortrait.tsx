import React from 'react';

interface AvatarPortraitProps {
  seed: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const AVATARS = [
  '/art/avatar-1.jpg',
  '/art/avatar-2.jpg',
  '/art/avatar-3.jpg',
  '/art/avatar-4.jpg',
  '/art/avatar-5.jpg',
];

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 33 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Studio-crafted editorial gouache student portraits (/art/avatar-1..5.jpg).
 */
export const AvatarPortrait: React.FC<AvatarPortraitProps> = ({
  seed,
  size = 'md',
  className = '',
}) => {
  const src =
    seed === 'MY_HUST' ? '/art/avatar-2.jpg' : AVATARS[hashSeed(seed) % AVATARS.length];

  const dims = {
    xs: 'w-7 h-7 rounded-full',
    sm: 'w-9 h-9 rounded-full',
    md: 'w-12 h-12 rounded-2xl',
    lg: 'w-16 h-16 rounded-[20px]',
    xl: 'w-20 h-20 rounded-[22px]',
  }[size];

  return (
    <div
      className={`overflow-hidden shrink-0 select-none bg-[#EFECE6] ring-1 ring-black/[0.06] ${dims} ${className}`}
    >
      <img
        src={src}
        alt="学生插画头像"
        className="w-full h-full object-cover object-top"
        draggable={false}
      />
    </div>
  );
};

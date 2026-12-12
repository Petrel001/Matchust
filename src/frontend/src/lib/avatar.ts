/**
 * 代码生成的剪纸风人物头像（纯 SVG，零外部资源）。
 *
 * 风格约定（保证整套头像统一）：
 * - 成人比例：脸型有下颌，眼睛在头部中线略偏下，睫毛线 + 瞳孔，眉毛、鼻、唇俱全。
 * - 剪纸语言：无描边、无渐变，只有层叠的平涂色块；发型是不对称的整块剪影。
 * - 海报式背景：低饱和底色 + 一个偏置的「日轮」圆。
 * - 配色从有限色板取：底色浅而灰、上衣深而灰、发色深、肤色三档。
 * - 同一个 seed 永远得到同一张图（纯函数）。
 */

export interface AvatarOptions {
  /** 0 寸头 1 侧分短发 2 齐刘海波波 3 中分长发 4 丸子头 5 高马尾 6 毛线帽 7 蓬松卷发 */
  hairStyle?: number;
  /** 0 无 1 圆框 2 方框 */
  glasses?: number;
  /** 0 圆领 1 卫衣 2 衬衫领 3 高领 4 V 领 */
  collar?: number;
  /** 0 抿嘴 1 微笑 */
  mouth?: number;
  brows?: boolean;
  blush?: boolean;
  bg?: string;
  top?: string;
}

interface Spec {
  bg: string;
  sun: string;
  skin: string;
  skinShade: string;
  neck: string;
  neckShade: string;
  hair: string;
  hairLight: string;
  top: string;
  topShade: string;
  lip: string;
  hairStyle: number;
  glasses: number;
  collar: number;
  mouth: number;
  brows: boolean;
  blush: boolean;
  sunDx: number;
}

const BG = ['#E9DCC8', '#D5E0CF', '#D6DBE6', '#EBD2C9', '#E7E0C4', '#CFE0E0', '#E0D3E0', '#E6E0D6'];
const TOP = ['#2E4A44', '#33476A', '#7B4B3A', '#474C59', '#6D3E4B', '#4D5C39', '#966A34', '#363B4F'];
const SKIN = [
  { base: '#F3D8C4', shade: '#E2BDA6' },
  { base: '#EBCDB2', shade: '#D5AE93' },
  { base: '#D9B190', shade: '#BF9673' },
];
const HAIR = ['#211F22', '#2C2623', '#3B2F29', '#54403A'];
const INK = '#2A2523';
const SHIRT = '#F4F1EA';

const n = (v: number) => Math.round(v * 10) / 10;

function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return (
    '#' +
    pa
      .map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function avatarSpec(seed: string, overrides: AvatarOptions = {}): Spec {
  const rnd = mulberry32(fnv1a(seed));
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
  const int = (k: number) => Math.floor(rnd() * k);

  const baseBg = pick(BG);
  const baseTop = pick(TOP);
  const bg = overrides.bg && /^#[0-9a-f]{6}$/i.test(overrides.bg) ? overrides.bg : baseBg;
  const top = overrides.top && /^#[0-9a-f]{6}$/i.test(overrides.top) ? overrides.top : baseTop;
  const skin = pick(SKIN);
  const hair = pick(HAIR);
  const hairStyle = int(8);
  const glasses = rnd() < 0.36 ? 1 + int(2) : 0;
  const collar = int(5);
  const mouth = rnd() < 0.55 ? 1 : 0;
  const brows = rnd() < 0.85;
  const blush = rnd() < 0.6;

  return {
    bg,
    sun: mix(bg, '#FFFFFF', 0.42),
    skin: skin.base,
    skinShade: skin.shade,
    neck: mix(skin.base, skin.shade, 0.7),
    neckShade: mix(skin.shade, '#7A4B3A', 0.16),
    hair,
    hairLight: mix(hair, '#FFFFFF', 0.13),
    top,
    topShade: mix(top, '#000000', 0.2),
    lip: mix(skin.shade, '#A3483F', 0.62),
    hairStyle: overrides.hairStyle ?? hairStyle,
    glasses: overrides.glasses ?? glasses,
    collar: overrides.collar ?? collar,
    mouth: overrides.mouth ?? mouth,
    brows: overrides.brows ?? brows,
    blush: overrides.blush ?? blush,
    sunDx: pick([-18, -9, 9, 18]),
  };
}

/** 沿椭圆取一段扇贝边（向外鼓的二次曲线），用于蓬松卷发的外轮廓。 */
function scallop(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps: number, bulge: number): string {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  let d = `M ${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const len = Math.hypot(mx - cx, my - cy) || 1;
    const qx = mx + ((mx - cx) / len) * bulge;
    const qy = my + ((my - cy) / len) * bulge;
    d += ` Q ${n(qx)} ${n(qy)} ${n(x1)} ${n(y1)}`;
  }
  return d;
}

interface Hair {
  /** 画在身体后面 */
  back: string;
  /** 画在脸上面 */
  front: string;
  /** 发丝高光（可选） */
  light?: string;
}

function hairParts(style: number, s: Spec): Hair {
  const H = s.hair;
  const L = s.hairLight;
  switch (style) {
    case 0: // 寸头
      return {
        back: '',
        front: `<path d="M 63.5 82 C 62 56, 78 39.5, 100 39.5 C 122 39.5, 138 56, 136.5 82 C 135 70, 128 60, 112 57.5 C 104 56.5, 96 56.5, 88 57.5 C 72 60, 65 70, 63.5 82 Z" fill="${H}"/>`,
      };
    case 1: // 侧分短发
      return {
        back: '',
        front: `<path d="M 59 96 C 54 62, 70 31, 100 31 C 130 31, 146 62, 141 96 C 140 82, 136 72, 127 66 C 114 60, 98 63, 84 72 C 74 78, 64 84, 59 96 Z" fill="${H}"/>`,
        light: `<path d="M 124 42 C 106 36, 82 46, 68 68 C 84 54, 106 48, 124 42 Z" fill="${L}"/>`,
      };
    case 2: // 齐刘海波波
      return {
        back: `<path d="M 53 90 C 48 54, 70 29, 100 29 C 130 29, 152 54, 147 90 L 149 124 C 149 137, 140 141, 130 137 L 70 137 C 60 141, 51 137, 51 124 Z" fill="${H}"/>`,
        front: `<path d="M 57 96 C 52 60, 70 31, 100 31 C 130 31, 148 60, 143 96 C 142 84, 138 76, 130 72 C 112 67, 88 67, 70 72 C 62 76, 58 84, 57 96 Z" fill="${H}"/>`,
        light: `<path d="M 78 48 C 92 42, 108 42, 122 48 C 108 46, 92 46, 78 48 Z" fill="${L}"/>`,
      };
    case 3: // 中分长发
      return {
        back: `<path d="M 52 92 C 46 54, 70 28, 100 28 C 130 28, 154 54, 148 92 L 154 168 C 154 180, 146 184, 138 180 L 62 180 C 54 184, 46 180, 46 168 Z" fill="${H}"/>`,
        front: `<path d="M 57 100 C 51 60, 70 30, 100 30 C 130 30, 149 60, 143 100 C 142 82, 132 66, 104 54 C 101.5 58, 98.5 58, 96 54 C 68 66, 58 82, 57 100 Z" fill="${H}"/>`,
        light: `<path d="M 92 40 C 78 44, 66 58, 62 78 C 70 62, 80 50, 92 40 Z M 108 40 C 122 44, 134 58, 138 78 C 130 62, 120 50, 108 40 Z" fill="${L}"/>`,
      };
    case 4: // 丸子头
      return {
        back: `<ellipse cx="100" cy="35" rx="15" ry="12" fill="${H}"/>`,
        front: `<path d="M 60 92 C 56 60, 72 33, 100 33 C 128 33, 144 60, 140 92 C 138 76, 126 62, 100 58 C 74 62, 62 76, 60 92 Z" fill="${H}"/>`,
        light: `<path d="M 74 46 C 88 38, 112 38, 126 46 C 112 42, 88 42, 74 46 Z" fill="${L}"/>`,
      };
    case 5: // 高马尾
      return {
        back: `<path d="M 130 40 C 158 34, 178 64, 168 108 C 164 124, 150 122, 148 106 C 146 86, 140 66, 126 56 Z" fill="${H}"/>`,
        front: `<path d="M 60 92 C 56 60, 72 33, 100 33 C 128 33, 144 60, 140 92 C 138 76, 126 62, 100 58 C 74 62, 62 76, 60 92 Z" fill="${H}"/>`,
        light: `<path d="M 74 46 C 88 38, 112 38, 126 46 C 112 42, 88 42, 74 46 Z" fill="${L}"/>`,
      };
    case 6: // 毛线帽
      return {
        back: '',
        front: `<path d="M 60 98 C 58 86, 60 78, 64 72 L 136 72 C 140 78, 142 86, 140 98 C 138 90, 134 84, 128 81 C 110 77, 90 77, 72 81 C 66 84, 62 90, 60 98 Z" fill="${H}"/>`,
      };
    default: // 蓬松卷发
      return {
        back: '',
        front: `<path d="${scallop(100, 78, 47, 45, 172, 368, 9, 9)} C 142 72, 126 63, 100 63 C 74 63, 58 72, 55.6 84 Z" fill="${H}"/>`,
        light: `<path d="M 80 44 C 92 38, 108 38, 120 44 C 108 42, 92 42, 80 44 Z" fill="${L}"/>`,
      };
  }
}

function collarParts(s: Spec): { behindNeck: string; overNeck: string } {
  switch (s.collar) {
    case 1: // 卫衣
      return {
        behindNeck: `<path d="M 62 168 C 60 150, 76 140, 100 140 C 124 140, 140 150, 138 168 C 136 178, 120 184, 100 184 C 80 184, 64 178, 62 168 Z" fill="${s.topShade}"/>`,
        overNeck: `<path d="M 82 159 C 88 171, 112 171, 118 159 Z" fill="${s.neck}"/><path d="M 92 172 L 92 190 M 108 172 L 108 190" stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
      };
    case 2: // 衬衫领
      return {
        behindNeck: '',
        overNeck: `<path d="M 80 158 L 100 176 L 120 158 Z" fill="${s.neck}"/><path d="M 78 157 L 100 178 L 122 157 L 116 150 L 100 166 L 84 150 Z" fill="${SHIRT}"/>`,
      };
    case 3: // 高领
      return {
        behindNeck: '',
        overNeck: `<path d="M 81 126 L 119 126 L 119 160 C 112 166, 88 166, 81 160 Z" fill="${s.top}"/><path d="M 81.5 139 C 90 144, 110 144, 118.5 139" stroke="${s.topShade}" stroke-width="2.5" fill="none"/>`,
      };
    case 4: // V 领
      return {
        behindNeck: '',
        overNeck: `<path d="M 78 159 L 100 184 L 122 159 Z" fill="${SHIRT}"/><path d="M 77 159 L 100 185.5 L 123 159" stroke="${s.topShade}" stroke-width="3.5" stroke-linejoin="round" fill="none"/>`,
      };
    default: // 圆领
      return {
        behindNeck: '',
        overNeck: `<path d="M 79 159 C 84 173, 116 173, 121 159 Z" fill="${s.neck}"/><path d="M 78 160 C 84 175.5, 116 175.5, 122 160" stroke="${s.topShade}" stroke-width="4" stroke-linecap="round" fill="none"/>`,
      };
  }
}

function glassesParts(kind: number): string {
  if (kind === 1) {
    return `<g fill="#FFFFFF" fill-opacity="0.1" stroke="${INK}" stroke-width="2.2"><circle cx="84" cy="91" r="10.5"/><circle cx="116" cy="91" r="10.5"/></g><path d="M 94.5 90 L 105.5 90 M 73.5 90 L 65.5 88.5 M 126.5 90 L 134.5 88.5" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
  }
  if (kind === 2) {
    return `<g fill="#FFFFFF" fill-opacity="0.1" stroke="${INK}" stroke-width="2.2"><rect x="73" y="82" width="22" height="18" rx="5"/><rect x="105" y="82" width="22" height="18" rx="5"/></g><path d="M 95 90 L 105 90 M 73 89 L 65.5 87.5 M 127 89 L 134.5 87.5" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
  }
  return '';
}

export function buildAvatarSvg(seed: string, overrides: AvatarOptions = {}): string {
  const s = avatarSpec(seed, overrides);
  const hair = hairParts(s.hairStyle, s);
  const collar = collarParts(s);

  const fig: string[] = [];
  if (hair.back) fig.push(hair.back);
  // 肩与上衣
  fig.push(`<g transform="translate(0 -12)"><path d="M 8 212 C 8 178, 36 164, 76 159 L 124 159 C 164 164, 192 178, 192 212 Z" fill="${s.top}"/>${collar.behindNeck}</g>`);
  // 脖子与下颌阴影
  fig.push(`<path d="M 84 120 L 84 141 C 84 146, 92 149, 100 149 C 108 149, 116 146, 116 141 L 116 120 Z" fill="${s.neck}"/>`);
  fig.push(`<path d="M 84 122 L 116 122 L 116 137 C 108 145, 92 145, 84 137 Z" fill="${s.neckShade}"/>`);
  fig.push(`<g transform="translate(0 -12)">${collar.overNeck}</g>`);
  // 耳朵
  fig.push(`<ellipse cx="64.5" cy="94" rx="5" ry="8" fill="${s.skinShade}"/><ellipse cx="135.5" cy="94" rx="5" ry="8" fill="${s.skinShade}"/>`);
  // 脸
  fig.push(`<path d="M 65 84 C 65 54, 80 42, 100 42 C 120 42, 135 54, 135 84 C 135 106, 128 124, 113 133 C 107 136.5, 93 136.5, 87 133 C 72 124, 65 106, 65 84 Z" fill="${s.skin}"/>`);
  if (s.blush) {
    fig.push(`<circle cx="77" cy="108" r="7.5" fill="#E8836F" fill-opacity="0.2"/><circle cx="123" cy="108" r="7.5" fill="#E8836F" fill-opacity="0.2"/>`);
  }
  if (s.brows) {
    fig.push(`<path d="M 76 81 Q 84 77 92 80 M 108 80 Q 116 77 124 81" stroke="${s.hair}" stroke-opacity="0.9" stroke-width="2.6" stroke-linecap="round" fill="none"/>`);
  }
  // 眼睛：上睫毛线 + 瞳孔
  fig.push(`<path d="M 76.5 90 Q 84 84.5 91.5 90 M 108.5 90 Q 116 84.5 123.5 90" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`);
  fig.push(`<ellipse cx="84" cy="91.2" rx="3.1" ry="3.4" fill="${INK}"/><ellipse cx="116" cy="91.2" rx="3.1" ry="3.4" fill="${INK}"/>`);
  // 鼻
  fig.push(`<path d="M 100.5 98 L 97.8 110.5 Q 100 113 103.5 111" stroke="${s.neckShade}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
  // 唇
  fig.push(
    s.mouth === 1
      ? `<path d="M 90.5 120 Q 100 127.5 109.5 120 Q 100 123.5 90.5 120 Z" fill="${s.lip}"/>`
      : `<path d="M 91.5 121 Q 96 118.6 100 120 Q 104 118.6 108.5 121 Q 100 126.2 91.5 121 Z" fill="${s.lip}"/>`,
  );
  const g = glassesParts(s.glasses);
  if (g) fig.push(g);
  // 前发与高光
  fig.push(hair.front);
  if (hair.light) fig.push(hair.light);
  if (s.hairStyle === 6) {
    fig.push(`<path d="M 58 78 C 54 44, 72 22, 100 22 C 128 22, 146 44, 142 78 Z" fill="${s.top}"/>`);
    fig.push(`<path d="M 55 66 C 55 60, 60 56, 66 56 L 134 56 C 140 56, 145 60, 145 66 L 145 78 C 145 83, 142 86, 137 86 L 63 86 C 58 86, 55 83, 55 78 Z" fill="${mix(s.top, '#FFFFFF', 0.2)}"/>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" style="display:block;width:100%;height:100%"><rect width="200" height="200" fill="${s.bg}"/><circle cx="${100 + s.sunDx}" cy="92" r="66" fill="${s.sun}"/><g transform="translate(100 200) scale(1.08) translate(-100 -200)">${fig.join('')}</g></svg>`;
}

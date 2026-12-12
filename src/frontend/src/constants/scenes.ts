import type { SceneType } from '../types';

export const SCENES: { id: SceneType; label: string }[] = [
  { id: 'team', label: '比赛组队' },
  { id: 'badminton', label: '运动打球' },
  { id: 'study', label: '期末自习' },
  { id: 'casual', label: '日常轻搭' },
];

export const SCENE_LABEL: Record<SceneType, string> = {
  team: '比赛组队',
  badminton: '运动打球',
  study: '期末自习',
  casual: '日常轻搭',
};

/**
 * 每个场景一组低饱和色：accent 用于文字与小图标，tint / deep 用于卡片顶部色带。
 * 绿色只留给「实名 / 成功」这类语义，不参与场景配色。
 */
export const SCENE_THEME: Record<SceneType, { accent: string; tint: string; deep: string }> = {
  team: { accent: '#33476A', tint: '#E4E8F0', deep: '#CBD3E1' },
  badminton: { accent: '#2E5D50', tint: '#E0EBE6', deep: '#C4D9D0' },
  study: { accent: '#8A6230', tint: '#F0E8D9', deep: '#E1D2B8' },
  casual: { accent: '#8A4A45', tint: '#F1E2DE', deep: '#E4CCC6' },
};

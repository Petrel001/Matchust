import { SCENES } from '../constants/scenes';
import type { CampusZone, SceneType, UserIntent } from '../types';

type ScenePreferences = Pick<
  UserIntent,
  'raw_query' | 'offer_tags' | 'seek_tags' | 'boundary_tags' | 'commitment_level' | 'social_style'
>;

const SCENE_DEFAULTS: Record<SceneType, ScenePreferences> = {
  team: {
    raw_query: '负责后端 Python 与模型算法，想找前端或 UI 设计队友一起参加比赛，节奏高效不拖延',
    offer_tags: ['后端开发', 'AI模型与算力', 'Python'],
    seek_tags: ['前端React', 'UI设计'],
    boundary_tags: ['目标一致', '异步高效', '准时不鸽'],
    commitment_level: '冲奖爆肝',
    social_style: '偏I安静高效',
  },
  badminton: {
    raw_query: '周四或周五下午在西体打养生羽毛球，新手水平，找不嫌弃失误的球友一起结伴进场',
    offer_tags: ['羽毛球新手', '养生出汗', '脾气好不嫌弃'],
    seek_tags: ['羽毛球新手', '结伴进局', '养生出汗'],
    boundary_tags: ['事完即散', 'AA制', '准时不鸽'],
    commitment_level: '适度认真',
    social_style: '偏I安静高效',
  },
  study: {
    raw_query: '期末复习信号与系统、计网，约图书馆静音自习互相监督，全程不闲聊',
    offer_tags: ['信号与系统', '静音自习', '准时到馆'],
    seek_tags: ['静音自习', '不闲聊', '互相监督'],
    boundary_tags: ['静音免聊', '事完即散', '准时不鸽'],
    commitment_level: '认真投入',
    social_style: '静音免聊',
  },
  casual: {
    raw_query: '周末下午约拼饭 AA 或爬喻家山散步放风，事完即散无负担',
    offer_tags: ['拼饭AA', '喻家山徒步'],
    seek_tags: ['拼饭AA', '事完即散', '好相处'],
    boundary_tags: ['事完即散', 'AA制', '准时不鸽'],
    commitment_level: '适度认真',
    social_style: '偏I安静高效',
  },
};

export const CAMPUSES: CampusZone[] = ['韵苑公寓（东校区）', '沁苑公寓（中校区）', '紫菘公寓（西校区）', '同济校区'];
export const DEFAULT_SLOTS = ['wed_pm', 'thu_pm', 'thu_eve', 'fri_pm', 'fri_eve', 'sat_pm', 'sun_pm'];
const STORAGE_KEY = 'matchust.preferences.v1';

interface Preferences {
  scene: SceneType;
  campus: CampusZone;
  manualSlots: string[] | null;
  scenes: Record<SceneType, ScenePreferences>;
}

export function scenePreferences({
  raw_query, offer_tags, seek_tags, boundary_tags, commitment_level, social_style,
}: ScenePreferences): ScenePreferences {
  return { raw_query, offer_tags, seek_tags, boundary_tags, commitment_level, social_style };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function isScenePreferences(value: unknown): value is ScenePreferences {
  return isRecord(value)
    && typeof value.raw_query === 'string'
    && typeof value.commitment_level === 'string'
    && typeof value.social_style === 'string'
    && isStringList(value.offer_tags)
    && isStringList(value.seek_tags)
    && isStringList(value.boundary_tags);
}

export function readPreferences(): Preferences {
  const prefs: Preferences = { scene: 'team', campus: CAMPUSES[0], manualSlots: null, scenes: { ...SCENE_DEFAULTS } };
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!isRecord(stored)) return prefs;
    prefs.campus = CAMPUSES.find((campus) => campus === stored.campus) ?? prefs.campus;
    if (isStringList(stored.manualSlots)) {
      prefs.manualSlots = stored.manualSlots.filter((slot) => /^(mon|tue|wed|thu|fri|sat|sun)_(am|pm|eve)$/.test(slot));
    }
    for (const { id } of SCENES) {
      if (stored.scene === id) prefs.scene = id;
      const saved = isRecord(stored.scenes) ? stored.scenes[id] : null;
      if (isScenePreferences(saved)) prefs.scenes[id] = scenePreferences(saved);
    }
  } catch {
    // Unavailable storage or an unreadable entry falls back to the scene defaults.
  }
  return prefs;
}

export function writePreferences(prefs: Preferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // The in-memory preferences still apply when storage is unavailable.
  }
}

export const isSampleQuery = (intent: UserIntent) => intent.raw_query === SCENE_DEFAULTS[intent.scene].raw_query;

/** "周四下午 (14:00-18:00)" → "周四下午" */
export const shortSlot = (s: string) => s.replace(/\s*[（(].*$/, '').trim();

/** "周四下午 (14:00-18:00)" → "周四下午 14:00–18:00" */
export const fullSlot = (s: string) =>
  s
    .replace(/\s*[（(]([^）)]*)[）)]\s*$/, ' $1')
    .replace(/(\d)-(\d)/g, '$1–$2')
    .trim();

/** "梧桐语问学中心（或线上 Git + 飞书同步）" → "梧桐语问学中心" */
export const shortPlace = (s: string) => s.split('（')[0].split(' / ')[0].trim();

const SLOT_SHORT: Record<string, string> = {
  mon_am: '周一上午', mon_pm: '周一下午', mon_eve: '周一晚上',
  tue_am: '周二上午', tue_pm: '周二下午', tue_eve: '周二晚上',
  wed_am: '周三上午', wed_pm: '周三下午', wed_eve: '周三晚上',
  thu_am: '周四上午', thu_pm: '周四下午', thu_eve: '周四晚上',
  fri_am: '周五上午', fri_pm: '周五下午', fri_eve: '周五晚上',
  sat_am: '周六上午', sat_pm: '周六下午', sat_eve: '周六晚上',
  sun_am: '周日上午', sun_pm: '周日下午', sun_eve: '周日晚上',
};

export const slotLabel = (key: string) => SLOT_SHORT[key] || key;

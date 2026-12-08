import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ExternalLink, X } from 'lucide-react';
import { AvatarPortrait } from './AvatarPortrait';
import { api } from '../api';
import type { BingyanStatusResponse, CampusZone, UserIntent } from '../types';

interface ProfileDrawerProps {
  open: boolean;
  onClose: () => void;
  intent: UserIntent;
  onUpdateIntent: (next: UserIntent) => void;
  bingyanStatus: BingyanStatusResponse | null;
  onBingyanStatusChange: (s: BingyanStatusResponse) => void;
}

const WEEK_DAYS = [
  { key: 'mon', label: '一' },
  { key: 'tue', label: '二' },
  { key: 'wed', label: '三' },
  { key: 'thu', label: '四' },
  { key: 'fri', label: '五' },
  { key: 'sat', label: '六' },
  { key: 'sun', label: '日' },
];

const PERIODS = [
  { key: 'am', label: '上午' },
  { key: 'pm', label: '下午' },
  { key: 'eve', label: '晚上' },
];

const CAMPUSES: CampusZone[] = [
  '韵苑公寓（东校区）',
  '沁苑公寓（中校区）',
  '紫菘公寓（西校区）',
  '同济校区',
];

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  open,
  onClose,
  intent,
  onUpdateIntent,
  bingyanStatus,
  onBingyanStatusChange,
}) => {
  const [draftQuery, setDraftQuery] = useState(intent.raw_query);
  const [campus, setCampus] = useState<CampusZone>(intent.campus);
  const [commitment, setCommitment] = useState(intent.commitment_level);
  const [social, setSocial] = useState(intent.social_style);
  const [slots, setSlots] = useState<string[]>(intent.free_slots);
  const [saving, setSaving] = useState(false);

  const [apiKey, setApiKey] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectErr, setConnectErr] = useState<string | null>(null);

  const toggleSlot = (key: string) => {
    setSlots((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSavePreferences = async () => {
    setSaving(true);
    try {
      if (draftQuery.trim()) {
        const parsed = await api.parseIntent(draftQuery, intent.scene);
        onUpdateIntent({
          ...intent,
          raw_query: draftQuery,
          offer_tags: parsed.offer_tags,
          seek_tags: parsed.seek_tags,
          boundary_tags: parsed.boundary_tags,
          campus,
          commitment_level: commitment,
          social_style: social,
          free_slots: slots,
        });
      } else {
        onUpdateIntent({
          ...intent,
          campus,
          commitment_level: commitment,
          social_style: social,
          free_slots: slots,
        });
      }
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleConnectBingyan = async () => {
    if (!apiKey.trim()) return;
    setConnecting(true);
    setConnectErr(null);
    try {
      const res = await api.bingyanConnect(apiKey.trim());
      onBingyanStatusChange(res);
      if (res.connected) {
        setSlots(res.free_slots);
        setApiKey('');
      } else if (res.error) {
        setConnectErr(res.error);
      }
    } catch (err) {
      setConnectErr(String(err));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectBingyan = async () => {
    setConnecting(true);
    try {
      const res = await api.bingyanDisconnect();
      onBingyanStatusChange(res);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] flex justify-end"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md h-full overflow-y-auto border-l border-[#E8E6E0] p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-2xl"
          >
            <div className="space-y-6">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <AvatarPortrait seed="MY_HUST" size="md" />
                  <div>
                    <h2 className="text-[17px] font-bold text-[#141517]">我的搭子名片</h2>
                    <p className="text-[12.5px] text-[#7A7F87]">随时调整你的推荐偏好与空闲时间</p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-full text-[#8A8F98] hover:bg-[#F4F3EF]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Seeking Description */}
              <div className="space-y-2">
                <label className="text-[13px] font-medium text-[#3C4043] block">
                  用日常话说说你的情况与想找的同伴
                </label>
                <textarea
                  value={draftQuery}
                  onChange={(e) => setDraftQuery(e.target.value)}
                  rows={3}
                  placeholder="例如：我是写后端的，想找个会前端和设计的队友一起参赛，偏安静高效..."
                  className="w-full rounded-2xl border border-[#E2DFD7] bg-[#FAF9F6] px-3.5 py-2.5 text-[13.5px] text-[#141517] leading-relaxed focus:outline-none focus:border-[#141517]"
                />
              </div>

              {/* Campus & Style Selectors */}
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="text-[12.5px] text-[#7A7F87] block mb-1">常驻校区</label>
                  <select
                    value={campus}
                    onChange={(e) => setCampus(e.target.value as CampusZone)}
                    className="w-full rounded-xl border border-[#E2DFD7] bg-white px-3 py-2 text-[13.5px] text-[#141517]"
                  >
                    {CAMPUSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12.5px] text-[#7A7F87] block mb-1">投入节奏</label>
                    <select
                      value={commitment}
                      onChange={(e) => setCommitment(e.target.value)}
                      className="w-full rounded-xl border border-[#E2DFD7] bg-white px-3 py-2 text-[13.5px] text-[#141517]"
                    >
                      {['佛系体验', '适度认真', '认真投入', '冲奖爆肝'].map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[12.5px] text-[#7A7F87] block mb-1">相处习惯</label>
                    <select
                      value={social}
                      onChange={(e) => setSocial(e.target.value)}
                      className="w-full rounded-xl border border-[#E2DFD7] bg-white px-3 py-2 text-[13.5px] text-[#141517]"
                    >
                      {['静音免聊', '偏I安静高效', '适度交流', '偏E活跃'].map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Weekly Free Time Picker */}
              <div className="pt-4 border-t border-[#EFECE6] space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-medium text-[#3C4043]">本周方便约的时间</span>
                  <span className="text-[12px] text-[#8A8F98]">仅用于匹配共同空档，不公开课表</span>
                </div>

                <div className="grid grid-cols-8 gap-1 text-center select-none">
                  <div />
                  {WEEK_DAYS.map((d) => (
                    <div key={d.key} className="text-[11px] text-[#8A8F98] py-1">
                      {d.label}
                    </div>
                  ))}
                  {PERIODS.map((p) => (
                    <React.Fragment key={p.key}>
                      <div className="text-[11px] text-[#8A8F98] flex items-center justify-center">
                        {p.label}
                      </div>
                      {WEEK_DAYS.map((d) => {
                        const key = `${d.key}_${p.key}`;
                        const active = slots.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleSlot(key)}
                            className={`h-7 rounded-lg text-[11px] transition-colors ${
                              active
                                ? 'bg-[#156A54] text-white font-medium'
                                : 'bg-[#F4F3EF] text-[#B0B4BA] hover:bg-[#EAE8E1]'
                            }`}
                          >
                            {active ? '空' : ''}
                          </button>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {/* Bingyan Open Platform Account Sync */}
              <div className="pt-4 border-t border-[#EFECE6] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#3C4043]">冰岩开放平台账号同步</span>
                  <a
                    href="https://open.bingyan.net/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[12px] text-[#156A54] hover:underline"
                  >
                    <span>获取凭据</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {bingyanStatus?.connected ? (
                  <div className="p-3.5 rounded-2xl bg-[#ECF5F2] space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-[12.5px] text-[#156A54] font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        已直连冰岩开放平台
                      </div>
                      <button
                        onClick={handleDisconnectBingyan}
                        disabled={connecting}
                        className="text-[12px] text-[#5F6368] hover:text-[#141517] shrink-0"
                      >
                        断开
                      </button>
                    </div>
                    <div className="text-[11.5px] text-[#2A5E4E] leading-relaxed">
                      空窗时段 {bingyanStatus.free_slots.length} 个 · 已修课程{' '}
                      {bingyanStatus.completed_courses_count} 门 · 实时羽球 {bingyanStatus.live_badminton_count} 场 ·
                      1037wiki {bingyanStatus.live_wiki_count} 份
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="粘贴 open.bingyan.net API Key"
                        className="flex-1 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] px-3 py-2 text-[13px] focus:outline-none focus:border-[#141517]"
                      />
                      <button
                        onClick={handleConnectBingyan}
                        disabled={connecting || !apiKey.trim()}
                        className="px-3.5 py-2 rounded-xl bg-[#F4F3EF] hover:bg-[#E8E6E0] text-[13px] font-medium text-[#141517] disabled:opacity-50"
                      >
                        {connecting ? '同步中' : '同步'}
                      </button>
                    </div>
                    {connectErr && <p className="text-[12px] text-rose-600">{connectErr}</p>}
                    <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                      同步后将自动导入你的无课时间并支持发送 Hustoday 手机提醒；课程名称与教室信息不会保存。
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Save Button */}
            <button
              onClick={handleSavePreferences}
              disabled={saving}
              className="w-full h-11 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[14px] font-medium transition-colors"
            >
              {saving ? '更新推荐中...' : '保存并刷新推荐'}
            </button>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

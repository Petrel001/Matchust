import React, { useEffect, useState } from 'react';
import { Check, Clock, MapPin, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AvatarPortrait } from './AvatarPortrait';
import { api } from '../api';
import type {
  CandidateProfile,
  ContractTicket,
  SceneType,
  UserIntent,
} from '../types';

interface PlazaGridViewProps {
  userIntent: UserIntent;
  refreshKey: number;
  onOpenPublishModal: () => void;
  onContractCreated: (ticket: ContractTicket) => void;
  onGoToContracts: () => void;
}

const SCENE_FILTERS: { id: 'all' | SceneType; label: string }[] = [
  { id: 'all', label: '全部动态' },
  { id: 'team', label: '比赛组队' },
  { id: 'badminton', label: '运动打球' },
  { id: 'study', label: '期末自习' },
  { id: 'casual', label: '日常轻搭' },
];

const SCENE_LABEL: Record<SceneType, string> = {
  team: '比赛组队',
  badminton: '运动打球',
  study: '期末自习',
  casual: '日常轻搭',
};

const SLOT_SHORT: Record<string, string> = {
  mon_am: '周一上午',
  mon_pm: '周一下午',
  mon_eve: '周一晚上',
  tue_am: '周二上午',
  tue_pm: '周二下午',
  tue_eve: '周二晚上',
  wed_am: '周三上午',
  wed_pm: '周三下午',
  wed_eve: '周三晚上',
  thu_am: '周四上午',
  thu_pm: '周四下午',
  thu_eve: '周四晚上',
  fri_am: '周五上午',
  fri_pm: '周五下午',
  fri_eve: '周五晚上',
  sat_am: '周六上午',
  sat_pm: '周六下午',
  sat_eve: '周六晚上',
  sun_am: '周日上午',
  sun_pm: '周日下午',
  sun_eve: '周日晚上',
};

export const PlazaGridView: React.FC<PlazaGridViewProps> = ({
  userIntent,
  refreshKey,
  onOpenPublishModal,
  onContractCreated,
  onGoToContracts,
}) => {
  const [posts, setPosts] = useState<CandidateProfile[]>([]);
  const [filter, setFilter] = useState<'all' | SceneType>('all');
  const [selected, setSelected] = useState<CandidateProfile | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    api.getPlaza().then(setPosts).catch(console.error);
  }, [refreshKey]);

  const filtered = filter === 'all' ? posts : posts.filter((p) => p.scene === filter);

  const handleJoin = async (cand: CandidateProfile) => {
    setJoining(true);
    try {
      const slot = cand.free_slots[0] ? SLOT_SHORT[cand.free_slots[0]] || '本周空闲时段' : '本周空闲时段';
      const defaultLoc: Record<SceneType, string> = {
        team: '梧桐语问学中心 / 线上同步',
        badminton: '西边体育馆 / 光谷体育馆',
        study: '主校区图书馆静音区',
        casual: '百景园 / 醉晚亭附近',
      };
      const ticket = await api.createContract({
        candidate_id: cand.id,
        user_intent: { ...userIntent, scene: cand.scene },
        slot_label: slot,
        midpoint_location: defaultLoc[cand.scene],
        overall_score: 0.91,
        relation_type: SCENE_LABEL[cand.scene],
        linked_resource: null,
      });
      onContractCreated(ticket);
      setSelected(null);
      onGoToContracts();
    } catch (err) {
      console.error(err);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-20 space-y-6">
      {/* Header & Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 overflow-x-auto">
          {SCENE_FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-[14px] whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#141517] text-white font-medium'
                    : 'text-[#666B73] hover:text-[#141517] hover:bg-black/[0.04]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <button
          onClick={onOpenPublishModal}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E2DFD7] hover:border-[#141517] text-[13px] font-medium text-[#141517] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>发布我的找搭子卡片</span>
        </button>
      </div>

      {/* Luma-style Clean 2-Column Activity Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => {
          const slotsText = item.free_slots
            .slice(0, 2)
            .map((s) => SLOT_SHORT[s] || s)
            .join('、');

          return (
            <div
              key={item.id}
              onClick={() => setSelected(item)}
              className="group cursor-pointer bg-white rounded-[22px] border border-[#E8E6E0] hover:border-[#CFCBC2] p-5 sm:p-6 shadow-[0_1px_4px_rgba(20,21,23,0.02)] hover:shadow-[0_8px_24px_rgba(20,21,23,0.05)] transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                {/* Subtle Meta Header */}
                <div className="flex items-center justify-between text-[12px] text-[#8A8F98]">
                  <span className="font-medium text-[#156A54] bg-[#ECF5F2] px-2.5 py-0.5 rounded-full">
                    {SCENE_LABEL[item.scene]}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {slotsText || '周末有空'}
                  </span>
                </div>

                {/* Human Title */}
                <h3 className="text-[16px] font-semibold text-[#141517] leading-[1.5] group-hover:text-[#156A54] transition-colors">
                  {item.headline}
                </h3>

                {/* Understated Tags */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {item.offer_tags.slice(0, 2).map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-0.5 rounded-full bg-[#F4F3EF] text-[#4A4E54] text-[12px]"
                    >
                      {t}
                    </span>
                  ))}
                  {item.seek_tags.slice(0, 2).map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-0.5 rounded-full border border-[#E2DFD7] text-[#5F6368] text-[12px]"
                    >
                      寻 {t}
                    </span>
                  ))}
                </div>
              </div>

              {/* Footer Author Strip */}
              <div className="pt-3.5 border-t border-[#F2F0EA] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarPortrait seed={item.id} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13.5px] font-medium text-[#141517] truncate">
                        {item.alias}
                      </span>
                      {item.verified_bingyan && (
                        <Check className="w-3.5 h-3.5 text-[#156A54] shrink-0" />
                      )}
                    </div>
                    <div className="text-[12px] text-[#8A8F98] truncate">
                      {item.major_group} · {item.campus.replace('公寓', '')}
                    </div>
                  </div>
                </div>

                <span className="shrink-0 text-[13px] font-medium text-[#5F6368] group-hover:text-[#141517] transition-colors">
                  查看详情 ›
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Clean Luma-style Detail Sheet */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-[26px] max-w-lg w-full p-6 sm:p-7 shadow-xl border border-[#E8E6E0] space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <AvatarPortrait seed={selected.id} size="lg" />
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-[18px] font-bold text-[#141517]">{selected.alias}</h3>
                      {selected.verified_bingyan && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#ECF5F2] text-[#156A54]">
                          华科实名
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-[#666B73] mt-0.5">
                      {selected.major_group} · {selected.grade} · {selected.campus.replace('公寓', '')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelected(null)}
                  className="p-1.5 rounded-full text-[#8A8F98] hover:bg-[#F4F3EF]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <blockquote className="font-editorial text-[18px] leading-[1.6] text-[#141517] py-3 border-y border-[#EFECE6]">
                “{selected.headline}”
              </blockquote>

              <div className="space-y-2.5 text-[13.5px]">
                <div className="flex gap-4">
                  <span className="text-[#8A8F98] w-16 shrink-0">擅长/提供</span>
                  <span className="text-[#141517]">{selected.offer_tags.join(' · ')}</span>
                </div>
                <div className="flex gap-4">
                  <span className="text-[#8A8F98] w-16 shrink-0">正在寻找</span>
                  <span className="text-[#156A54] font-medium">{selected.seek_tags.join(' · ')}</span>
                </div>
                <div className="flex gap-4">
                  <span className="text-[#8A8F98] w-16 shrink-0">相处边界</span>
                  <span className="text-[#4A4E54]">{selected.boundary_tags.join(' · ')}</span>
                </div>
                <div className="flex gap-4">
                  <span className="text-[#8A8F98] w-16 shrink-0">空闲时间</span>
                  <span className="text-[#4A4E54] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#8A8F98]" />
                    {selected.free_slots.map((s) => SLOT_SHORT[s] || s).join('、')}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  onClick={() => setSelected(null)}
                  className="flex-1 h-11 rounded-full border border-[#E2DFD7] text-[14px] font-medium text-[#4A4E54] hover:bg-[#F6F5F2]"
                >
                  再看看
                </button>
                <button
                  onClick={() => handleJoin(selected)}
                  disabled={joining}
                  className="flex-1 h-11 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[14px] font-medium transition-colors"
                >
                  {joining ? '建立约定中...' : '约这一场（单次轻契约）'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

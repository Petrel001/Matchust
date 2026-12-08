import React, { useEffect, useState } from 'react';
import { Check, Clock, MapPin, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AvatarPortrait } from './AvatarPortrait';
import { CampusCoverArt } from './CampusCoverArt';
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
  { id: 'all', label: '全部局' },
  { id: 'team', label: '比赛组队' },
  { id: 'badminton', label: '运动打球' },
  { id: 'study', label: '期末自习' },
  { id: 'casual', label: '日常轻搭' },
];

const CAMPUS_FILTERS = [
  { id: 'all', label: '全校' },
  { id: '东校区', label: '韵苑 · 东区' },
  { id: '中校区', label: '沁苑 · 中区' },
  { id: '西校区', label: '紫菘 · 西区' },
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
  const [sceneFilter, setSceneFilter] = useState<'all' | SceneType>('all');
  const [campusFilter, setCampusFilter] = useState<string>('all');
  const [selected, setSelected] = useState<CandidateProfile | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    api.getPlaza().then(setPosts).catch(console.error);
  }, [refreshKey]);

  const filtered = posts.filter((p) => {
    const okScene = sceneFilter === 'all' || p.scene === sceneFilter;
    const okCampus = campusFilter === 'all' || p.campus.includes(campusFilter);
    return okScene && okCampus;
  });

  const handleJoin = async (cand: CandidateProfile) => {
    setJoining(true);
    try {
      const slot = cand.free_slots[0]
        ? SLOT_SHORT[cand.free_slots[0]] || '本周空闲时段'
        : '本周空闲时段';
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
        overall_score: 0.92,
        relation_type: SCENE_LABEL[cand.scene],
        initial_message: `在搭子广场看到你发的「${cand.headline.slice(0, 20)}...」，时间刚好合适，我来认领这个空位！`,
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
      {/* Filter Bar: Scene + Campus Proximity */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-white p-1 rounded-full border border-[#E6E4DD]">
            {SCENE_FILTERS.map((f) => {
              const active = sceneFilter === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setSceneFilter(f.id)}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#141517] text-white font-medium'
                      : 'text-[#666B73] hover:text-[#141517]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {/* Campus Quick Filter */}
          <div className="flex items-center gap-1">
            {CAMPUS_FILTERS.map((cf) => {
              const active = campusFilter === cf.id;
              return (
                <button
                  key={cf.id}
                  onClick={() => setCampusFilter(cf.id)}
                  className={`px-3 py-1.5 rounded-full text-[12.5px] whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#ECF5F2] text-[#156A54] font-semibold'
                      : 'text-[#7A7F87] hover:text-[#141517] hover:bg-black/[0.03]'
                  }`}
                >
                  {cf.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          onClick={onOpenPublishModal}
          className="self-start md:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#141517] hover:bg-[#27292D] text-white text-[13px] font-medium shadow-2xs transition-all"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>发起新局</span>
        </button>
      </div>

      {/* Tactile 2-Column Activity Cards with Visual Empty Seat Hook */}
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
              className="group cursor-pointer bg-white rounded-[24px] border border-[#E6E4DD] hover:border-[#C5C0B6] overflow-hidden shadow-[0_2px_8px_rgba(20,21,23,0.025)] hover:shadow-[0_12px_28px_-8px_rgba(20,21,23,0.08)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between"
            >
              {/* Subtle Atmospheric Top Strip */}
              <CampusCoverArt
                scene={item.scene}
                seed={item.id}
                campus={item.campus}
                compact
                className="h-[92px] w-full"
              />

              <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[12px] text-[#7A7F87]">
                    <span className="font-medium text-[#141517]">
                      {SCENE_LABEL[item.scene]} · {item.commitment_level}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#9AA0A6]" />
                      {slotsText || '周末有空'}
                    </span>
                  </div>

                  <h3 className="text-[15.5px] font-semibold text-[#141517] leading-[1.52] group-hover:text-[#156A54] transition-colors">
                    “{item.headline}”
                  </h3>
                </div>

                {/* Visual Seat Completion Bar (Host + Dashed Open Seat!) */}
                <div className="pt-3 border-t border-[#F2F0EA] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarPortrait seed={item.id} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[13px] font-medium text-[#141517] truncate">
                          {item.alias}
                        </span>
                        {item.verified_bingyan && (
                          <Check className="w-3.5 h-3.5 text-[#156A54] shrink-0" />
                        )}
                      </div>
                      <div className="text-[11.5px] text-[#8A8F98] truncate">
                        {item.major_group} · {item.grade}
                      </div>
                    </div>
                  </div>

                  {/* Interactive Dashed Empty Seat Pill */}
                  <div className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-dashed border-[#9EC5B8] bg-[#F5FBF8] group-hover:bg-[#156A54] group-hover:border-[#156A54] group-hover:text-white text-[#156A54] text-[12px] font-medium transition-colors">
                    <Plus className="w-3.5 h-3.5" />
                    <span>寻 {item.seek_tags[0] || '搭子'}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Luma / Partiful Style Event Invite Modal */}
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
              className="bg-white rounded-[28px] max-w-lg w-full overflow-hidden shadow-2xl border border-[#E8E6E0]"
            >
              <div className="relative">
                <CampusCoverArt
                  scene={selected.scene}
                  seed={selected.id}
                  campus={selected.campus}
                  className="h-[108px] w-full"
                />
                <button
                  onClick={() => setSelected(null)}
                  className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center backdrop-blur-xs"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-6 sm:px-7 pb-6 space-y-4">
                <div className="flex items-end gap-3.5 -mt-8 relative z-10">
                  <div className="p-1 bg-white rounded-[20px] shadow-xs">
                    <AvatarPortrait seed={selected.id} size="lg" className="!rounded-[16px]" />
                  </div>
                  <div className="pb-0.5">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[18px] font-bold text-[#141517]">{selected.alias}</h3>
                      {selected.verified_bingyan && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#ECF5F2] text-[#156A54]">
                          华科实名
                        </span>
                      )}
                    </div>
                    <p className="text-[12.5px] text-[#666B73]">
                      {selected.major_group} · {selected.grade} · {selected.campus.replace('公寓', '')}
                    </p>
                  </div>
                </div>

                <blockquote className="font-editorial text-[18px] leading-[1.6] text-[#141517] py-3 border-y border-[#EFECE6]">
                  “{selected.headline}”
                </blockquote>

                <div className="space-y-2 text-[13.5px]">
                  <div className="flex gap-4">
                    <span className="text-[#8A8F98] w-16 shrink-0">发起人擅长</span>
                    <span className="text-[#141517]">{selected.offer_tags.join(' · ')}</span>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-[#8A8F98] w-16 shrink-0">空缺席位</span>
                    <span className="text-[#156A54] font-medium">{selected.seek_tags.join(' · ')}</span>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-[#8A8F98] w-16 shrink-0">相处约定</span>
                    <span className="text-[#4A4E54]">{selected.boundary_tags.join(' · ')}</span>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-[#8A8F98] w-16 shrink-0">方便时段</span>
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
                    返回广场
                  </button>
                  <button
                    onClick={() => handleJoin(selected)}
                    disabled={joining}
                    className="flex-1 h-11 rounded-full bg-[#156A54] hover:bg-[#115744] text-white text-[14px] font-medium transition-colors"
                  >
                    {joining ? '加入席位中...' : '认领席位 · 生成单次行程卡'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  X,
  MapPin,
  Clock,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  ArrowUpRight,
} from 'lucide-react';
import { AvatarPortrait } from './AvatarPortrait';
import { api } from '../api';
import type {
  ContractTicket,
  MatchRecommendation,
  SceneType,
  UserIntent,
} from '../types';

interface CuratedMatchViewProps {
  intent: UserIntent;
  onChangeScene: (scene: SceneType) => void;
  recommendations: MatchRecommendation[];
  loading: boolean;
  onOpenProfileDrawer: () => void;
  onContractCreated: (ticket: ContractTicket) => void;
  onGoToContracts: () => void;
}

const SCENE_TABS: { id: SceneType; label: string }[] = [
  { id: 'team', label: '比赛组队' },
  { id: 'badminton', label: '运动打球' },
  { id: 'study', label: '期末自习' },
  { id: 'casual', label: '日常轻搭' },
];

export const CuratedMatchView: React.FC<CuratedMatchViewProps> = ({
  intent,
  onChangeScene,
  recommendations,
  loading,
  onOpenProfileDrawer,
  onContractCreated,
  onGoToContracts,
}) => {
  const [index, setIndex] = useState(0);
  const [expandedWhy, setExpandedWhy] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [customNote, setCustomNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [direction, setDirection] = useState<'left' | 'right' | null>(null);

  // Filter out pure hard-conflict items from top curated feed unless pool is tiny,
  // or keep them sorted naturally at the end.
  const safeIndex = recommendations.length > 0 ? index % recommendations.length : 0;
  const current = recommendations[safeIndex];

  const handleSelectScene = (s: SceneType) => {
    setIndex(0);
    setExpandedWhy(false);
    onChangeScene(s);
  };

  const handleNext = () => {
    if (recommendations.length <= 1) return;
    setDirection('left');
    setTimeout(() => {
      setExpandedWhy(false);
      setIndex((prev) => (prev + 1) % recommendations.length);
      setDirection(null);
    }, 160);
  };

  const openInviteModal = () => {
    if (!current) return;
    const defaultNotes: Record<SceneType, string> = {
      team: `你好，我这边主要负责${intent.offer_tags.slice(0, 2).join('和')}，看到你在找这方面的队友，${current.recommended_slot_label.split(' ')[0]}我也有空，要不要先约 15 分钟对齐下想法？`,
      badminton: `哈喽，我也是${intent.offer_tags[0] || '羽球新手'}，${current.recommended_slot_label.split(' ')[0]}刚好没课，要不要一起报那场球？打完即散无压力。`,
      study: `你好，我最近也在复习相关科目，习惯全程静音自习不闲聊，${current.recommended_slot_label.split(' ')[0]}要不要约在${current.midpoint_location}各自刷题互相监督？`,
      casual: `哈喽，${current.recommended_slot_label.split(' ')[0]}我刚好也有空，可以一起在${current.midpoint_location}碰面，AA 制事完即散。`,
    };
    setCustomNote(defaultNotes[intent.scene]);
    setInviteOpen(true);
  };

  const handleConfirmInvite = async () => {
    if (!current) return;
    setSubmitting(true);
    try {
      const ticket = await api.createContract({
        candidate_id: current.candidate.id,
        user_intent: intent,
        slot_label: current.recommended_slot_label,
        midpoint_location: current.midpoint_location,
        overall_score: current.overall_score,
        relation_type: current.relation_type,
        linked_resource: current.linked_resource,
      });
      onContractCreated(ticket);
      setInviteOpen(false);
      onGoToContracts();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const cleanCampus = (c: string) => c.replace('公寓', '');

  return (
    <div className="max-w-[620px] mx-auto px-4 pt-5 pb-16">
      {/* Top Minimal Filter & Preference Strip */}
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {SCENE_TABS.map((t) => {
            const active = intent.scene === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleSelectScene(t.id)}
                className={`px-3.5 py-1.5 rounded-full text-[14px] whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#141517] text-white font-medium'
                    : 'text-[#666B73] hover:text-[#141517] hover:bg-black/[0.04]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <button
          onClick={onOpenProfileDrawer}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] text-[#5F6368] hover:text-[#141517] bg-white border border-[#E6E4DD] hover:border-[#CFCBC2] whitespace-nowrap transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>匹配偏好</span>
        </button>
      </div>

      {/* Subtle Current Seeking Context Line */}
      <div className="mb-4 px-1 flex items-center justify-between text-[13px] text-[#7A7F87]">
        <span className="truncate">
          当前按你的偏好推荐：提供{intent.offer_tags.slice(0, 2).join(' / ')} · 寻找
          {intent.seek_tags.slice(0, 2).join(' / ')}
        </span>
        {recommendations.length > 0 && (
          <span className="shrink-0 ml-3 font-normal tabular-nums">
            {safeIndex + 1} / {recommendations.length}
          </span>
        )}
      </div>

      {/* Main Editorial Profile Card */}
      {loading && !current ? (
        <div className="bg-white rounded-[28px] border border-[#E8E6E0] p-12 text-center text-[14px] text-[#8A8F98]">
          正在为你挑选合拍的同学...
        </div>
      ) : current ? (
        <div className="space-y-5">
          <AnimatePresence mode="wait">
            <motion.article
              key={current.candidate.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{
                opacity: direction ? 0.35 : 1,
                x: direction === 'left' ? -28 : 0,
                y: 0,
              }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white rounded-[28px] border border-[#E8E6E0] shadow-[0_2px_12px_rgba(20,21,23,0.03)] overflow-hidden"
            >
              {/* Subtle Progress Dots at Top */}
              <div className="px-7 pt-5 flex items-center gap-1.5">
                {recommendations.map((r, idx) => (
                  <button
                    key={r.candidate.id}
                    onClick={() => {
                      setIndex(idx);
                      setExpandedWhy(false);
                    }}
                    aria-label={`查看第 ${idx + 1} 位推荐`}
                    className={`h-1 rounded-full transition-all ${
                      idx === safeIndex ? 'w-7 bg-[#141517]' : 'w-2 bg-[#E5E3DC] hover:bg-[#CFCBC2]'
                    }`}
                  />
                ))}
              </div>

              {/* 1. Identity Header */}
              <div className="px-7 pt-5 pb-6 flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <AvatarPortrait seed={current.candidate.id} size="xl" />
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#141517]">
                        {current.candidate.alias}
                      </h1>
                      {current.candidate.verified_bingyan && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#ECF5F2] text-[#156A54]">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                          华科实名
                        </span>
                      )}
                    </div>
                    <p className="text-[14px] text-[#666B73]">
                      {current.candidate.major_group} · {current.candidate.grade} ·{' '}
                      {cleanCampus(current.candidate.campus)}
                    </p>
                    <p className="text-[12px] text-[#8A8F98]">
                      {current.candidate.commitment_level} · {current.candidate.social_style}
                    </p>
                  </div>
                </div>

                {/* Understated Affinity Pill */}
                <div className="text-right shrink-0 pt-1">
                  <div className="inline-flex items-baseline gap-0.5 text-[#156A54]">
                    <span className="text-[26px] font-bold tracking-tight tabular-nums leading-none">
                      {Math.round(current.overall_score * 100)}
                    </span>
                    <span className="text-[13px] font-semibold">%</span>
                  </div>
                  <div className="text-[12px] text-[#7A7F87] mt-0.5">
                    {current.relation_type === '存在预期冲突' ? '节奏有差异' : current.relation_type}
                  </div>
                </div>
              </div>

              {/* 2. Hinge-style Editorial Prompt Block */}
              <div className="mx-7 py-4.5 border-t border-[#EFECE6]">
                <div className="text-[12px] font-medium text-[#8A8F98] mb-1.5">
                  正在寻找什么样的搭子
                </div>
                <blockquote className="font-editorial text-[19px] sm:text-[20px] leading-[1.55] text-[#141517] font-normal">
                  “{current.candidate.headline}”
                </blockquote>
              </div>

              {/* 3. Clean Typographic Supply / Demand Rows (No Nested Gray Boxes) */}
              <div className="mx-7 py-4 border-t border-[#EFECE6] space-y-3 text-[14px]">
                <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-5">
                  <span className="text-[13px] text-[#8A8F98] w-16 whitespace-nowrap shrink-0">个人擅长</span>
                  <div className="flex flex-wrap gap-1.5">
                    {current.candidate.offer_tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full bg-[#F4F3EF] text-[#2C2E33] text-[13px]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-5">
                  <span className="text-[13px] text-[#8A8F98] w-16 whitespace-nowrap shrink-0">希望同伴</span>
                  <div className="flex flex-wrap gap-1.5">
                    {current.candidate.seek_tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full bg-[#ECF5F2] text-[#156A54] text-[13px] font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-5">
                  <span className="text-[13px] text-[#8A8F98] w-16 whitespace-nowrap shrink-0">相处约定</span>
                  <span className="text-[13.5px] text-[#4A4E54]">
                    {current.candidate.boundary_tags.join('  ·  ')}
                  </span>
                </div>
              </div>

              {/* 4. Luma-style Shared Time & Midpoint Strip */}
              <div className="mx-7 py-4 border-t border-[#EFECE6] grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#F4F3EF] flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4 text-[#4A4E54]" />
                  </div>
                  <div>
                    <div className="text-[12px] text-[#8A8F98]">双方共同空闲</div>
                    <div className="text-[14px] font-medium text-[#141517] mt-0.5">
                      {current.recommended_slot_label}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#F4F3EF] flex items-center justify-center shrink-0 mt-0.5">
                    <MapPin className="w-4 h-4 text-[#4A4E54]" />
                  </div>
                  <div>
                    <div className="text-[12px] text-[#8A8F98]">折中碰面地点</div>
                    <div className="text-[14px] font-medium text-[#141517] mt-0.5">
                      {current.midpoint_location}
                    </div>
                    <div className="text-[12px] text-[#8A8F98] mt-0.5">{current.midpoint_note}</div>
                  </div>
                </div>
              </div>

              {/* Optional Linked Campus Activity / Study Resource (Clean Luma Embed) */}
              {current.linked_resource && (
                <div className="mx-7 mb-5 p-4 rounded-2xl bg-[#F8F7F4] border border-[#EAE8E1] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-[#141517] truncate">
                      {current.linked_resource.title}
                    </div>
                    <div className="text-[12px] text-[#7A7F87] mt-0.5 truncate">
                      {current.linked_resource.subtitle}
                    </div>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-0.5 text-[12px] font-medium text-[#156A54]">
                    <span>成局可同步</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              )}

              {/* 5. Progressive Disclosure: Why You Match */}
              <div className="border-t border-[#EFECE6] bg-[#FAF9F6]">
                <button
                  onClick={() => setExpandedWhy((v) => !v)}
                  className="w-full px-7 py-3.5 flex items-center justify-between text-[13px] text-[#5F6368] hover:text-[#141517] transition-colors"
                >
                  <span>为什么推荐你们认识</span>
                  {expandedWhy ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>

                {expandedWhy && (
                  <div className="px-7 pb-6 pt-1 space-y-4 text-[13px] text-[#4A4E54]">
                    <div className="grid grid-cols-3 gap-3 py-2.5 px-3.5 rounded-xl bg-white border border-[#EAE8E1]">
                      <div>
                        <div className="text-[11px] text-[#8A8F98]">对方契合你</div>
                        <div className="text-[15px] font-semibold text-[#141517] mt-0.5 tabular-nums">
                          {Math.round(current.score_a_to_b * 100)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#8A8F98]">你契合对方</div>
                        <div className="text-[15px] font-semibold text-[#141517] mt-0.5 tabular-nums">
                          {Math.round(current.score_b_to_a * 100)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#8A8F98]">相处节奏</div>
                        <div className="text-[15px] font-semibold text-[#141517] mt-0.5 tabular-nums">
                          {Math.round(current.harmony_score * 100)}%
                        </div>
                      </div>
                    </div>

                    <ul className="space-y-1.5 leading-relaxed">
                      {current.why_match.map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-[#156A54] mt-0.5">·</span>
                          <span>{line}</span>
                        </li>
                      ))}
                      <li className="flex items-start gap-2 text-[#7A7F87]">
                        <span className="mt-0.5">·</span>
                        <span>{current.friction_warning}</span>
                      </li>
                    </ul>
                  </div>
                )}
              </div>
            </motion.article>
          </AnimatePresence>

          {/* Clean Floating Tactile Decision Controls (Hinge / Bumble BFF Inspired) */}
          <div className="sticky bottom-5 z-20 flex items-center justify-center gap-3 pt-1">
            <button
              onClick={handleNext}
              className="w-12 h-12 rounded-full bg-white/95 backdrop-blur-md border border-[#DFDCD3] hover:border-[#B8B4AA] text-[#5F6368] hover:text-[#141517] flex items-center justify-center shadow-[0_4px_16px_rgba(20,21,23,0.08)] transition-all active:scale-95"
              title="跳过，看下一位"
            >
              <X className="w-5 h-5" />
            </button>

            <button
              onClick={openInviteModal}
              className="h-12 px-7 rounded-full bg-[#141517] hover:bg-[#27292D] text-white text-[14.5px] font-medium shadow-[0_6px_20px_rgba(20,21,23,0.18)] transition-all active:scale-[0.99] flex items-center gap-2"
            >
              <span>打个招呼，约这一局</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-[28px] border border-[#E8E6E0] p-12 text-center text-[14px] text-[#8A8F98]">
          暂无符合该筛选条件的搭子
        </div>
      )}

      {/* Hinge-style Minimalist "Send First Note" Sheet */}
      <AnimatePresence>
        {inviteOpen && current && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInviteOpen(false)}
            className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-xl border border-[#E8E6E0] space-y-5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <AvatarPortrait seed={current.candidate.id} size="md" />
                  <div>
                    <div className="text-[15px] font-semibold text-[#141517]">
                      向 {current.candidate.alias} 发起单次约定
                    </div>
                    <div className="text-[12px] text-[#7A7F87]">
                      {current.recommended_slot_label} · {current.midpoint_location}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setInviteOpen(false)}
                  className="p-1.5 rounded-full text-[#8A8F98] hover:bg-[#F4F3EF]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-[12px] font-medium text-[#666B73] block">
                  附上一句开场白（已根据你们的交集预填，可直接发送）
                </label>
                <textarea
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  rows={3}
                  className="w-full rounded-2xl border border-[#E2DFD7] bg-[#FAF9F6] px-4 py-3 text-[14px] text-[#141517] leading-relaxed focus:outline-none focus:border-[#141517] transition-colors"
                />
              </div>

              <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                这是一份「单次轻约定」：无需交换私人微信，活动结束后自动归档，不留后续社交负担。
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  onClick={() => setInviteOpen(false)}
                  className="flex-1 h-11 rounded-full border border-[#E2DFD7] text-[14px] font-medium text-[#4A4E54] hover:bg-[#F6F5F2]"
                >
                  取消
                </button>
                <button
                  onClick={handleConfirmInvite}
                  disabled={submitting}
                  className="flex-1 h-11 rounded-full bg-[#156A54] hover:bg-[#115744] text-white text-[14px] font-medium transition-colors disabled:opacity-60"
                >
                  {submitting ? '发送中...' : '确认发起约定'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

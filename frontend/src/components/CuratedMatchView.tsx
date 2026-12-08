import React, { useCallback, useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import {
  Check,
  X,
  MapPin,
  Clock,
  ChevronRight,
  ChevronDown,
  RotateCcw,
  ArrowUpRight,
  Plus,
  MessageCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { AvatarPortrait } from './AvatarPortrait';
import { CampusCoverArt } from './CampusCoverArt';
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
  onQuickUpdateIntent: (patch: Partial<UserIntent>) => void;
  recommendations: MatchRecommendation[];
  allPoolPreview?: { id: string; scene: SceneType; alias: string; title: string; badge: string }[];
  loading: boolean;
  onOpenProfileDrawer: () => void;
  onContractCreated: (ticket: ContractTicket) => void;
  onGoToContracts: (contractId?: string) => void;
}

const SCENE_TABS: { id: SceneType; label: string; sub: string }[] = [
  { id: 'team', label: '比赛组队', sub: '黑客松 · 大创 · 数模' },
  { id: 'badminton', label: '运动打球', sub: '西体 · 光谷球场' },
  { id: 'study', label: '期末自习', sub: '东图 · 主图静音' },
  { id: 'casual', label: '日常轻搭', sub: '拼饭 · 喻家山' },
];

interface ReplyTopic {
  label: string;
  quote: string;
  prefill: string;
}

export const CuratedMatchView: React.FC<CuratedMatchViewProps> = ({
  intent,
  onChangeScene,
  onQuickUpdateIntent,
  recommendations,
  loading,
  onOpenProfileDrawer,
  onContractCreated,
  onGoToContracts,
}) => {
  const [index, setIndex] = useState(0);
  const [history, setHistory] = useState<number[]>([]);
  const [expandedWhy, setExpandedWhy] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [replyTopic, setReplyTopic] = useState<ReplyTopic | null>(null);
  const [customNote, setCustomNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [mintedTicket, setMintedTicket] = useState<ContractTicket | null>(null);
  const [exitDir, setExitDir] = useState<'left' | 'right' | null>(null);

  // Physical card drag motion values
  const dragX = useMotionValue(0);
  const cardRotate = useTransform(dragX, [-220, 0, 220], [-7.5, 0, 7.5]);
  const passStampOpacity = useTransform(dragX, [-130, -35], [1, 0]);
  const joinStampOpacity = useTransform(dragX, [35, 130], [0, 1]);

  const count = recommendations.length;
  const safeIndex = count > 0 ? ((index % count) + count) % count : 0;
  const current = recommendations[safeIndex];
  const nextCard1 = count > 1 ? recommendations[(safeIndex + 1) % count] : null;
  const nextCard2 = count > 2 ? recommendations[(safeIndex + 2) % count] : null;

  const handleSelectScene = (s: SceneType) => {
    setIndex(0);
    setHistory([]);
    setExpandedWhy(false);
    onChangeScene(s);
  };

  const handleSkip = useCallback(() => {
    if (count <= 1) return;
    setExitDir('left');
    setTimeout(() => {
      setHistory((h) => [...h, safeIndex]);
      setExpandedWhy(false);
      setIndex((prev) => (prev + 1) % count);
      setExitDir(null);
      dragX.set(0);
    }, 170);
  }, [count, dragX, safeIndex]);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prevIdx = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setExpandedWhy(false);
    setIndex(prevIdx);
    dragX.set(0);
  }, [dragX, history]);

  const openContextualInvite = useCallback(
    (topic?: ReplyTopic) => {
      if (!current) return;
      const dayPart = current.recommended_slot_label.split(' ')[0];
      if (topic) {
        setReplyTopic(topic);
        setCustomNote(topic.prefill);
      } else {
        const defaults: Record<SceneType, ReplyTopic> = {
          team: {
            label: '回应组队意向',
            quote: current.candidate.headline,
            prefill: `你好！我这边负责${intent.offer_tags.slice(0, 2).join('与')}，看到你在找${current.candidate.seek_tags.slice(0, 2).join('/')}搭档。${dayPart}我也没课，方便约在${current.midpoint_location.split(' ')[0]}聊 15 分钟对齐下想法吗？`,
          },
          badminton: {
            label: '回应约球邀约',
            quote: current.candidate.headline,
            prefill: `哈喽！我也是${intent.offer_tags[0] || '羽球新手'}，${dayPart}刚好空窗，一起结伴去${current.midpoint_location.split(' ')[0]}挥两拍？AA 球费打完即散。`,
          },
          study: {
            label: '回应静音自习',
            quote: current.candidate.headline,
            prefill: `你好，我最近也在刷相关科目，习惯全程静音不闲聊。${dayPart}要不要约在${current.midpoint_location}各自做题互相监督？`,
          },
          casual: {
            label: '回应同场轻搭',
            quote: current.candidate.headline,
            prefill: `哈喽，${dayPart}我刚好也有空，可以一起在${current.midpoint_location.split(' ')[0]}碰面，AA 制事完即散无负担。`,
          },
        };
        setReplyTopic(defaults[intent.scene]);
        setCustomNote(defaults[intent.scene].prefill);
      }
      setInviteOpen(true);
    },
    [current, intent.offer_tags, intent.scene],
  );

  // Keyboard shortcuts (Left = Skip, Right = Invite, Z = Undo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (inviteOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        openContextualInvite();
      } else if (e.key.toLowerCase() === 'z' && history.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSkip, handleUndo, history.length, inviteOpen, openContextualInvite]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -105) {
      handleSkip();
    } else if (info.offset.x > 105) {
      dragX.set(0);
      openContextualInvite();
    }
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
        initial_message: customNote,
        linked_resource: current.linked_resource,
      });
      onContractCreated(ticket);
      setInviteOpen(false);
      setMintedTicket(ticket);
      // Advance to next card smoothly so user can keep exploring or view pass
      if (count > 1) {
        setIndex((prev) => (prev + 1) % count);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const cleanCampus = (c: string) => c.replace('公寓', '');

  // Quick live campus pulse cards across HUST
  const livePulses: { scene: SceneType; dot: string; place: string; text: string }[] = [
    {
      scene: 'team',
      dot: 'bg-[#156A54]',
      place: '亮胜楼 · 黑客松组队',
      text: 'Figma + React 同学正在找后端与模型搭档',
    },
    {
      scene: 'badminton',
      dot: 'bg-amber-500',
      place: '西边体育馆 · 周四 16:30',
      text: '4 人新手养生羽毛球局 2/4，差结伴球友',
    },
    {
      scene: 'study',
      dot: 'bg-indigo-500',
      place: '东校区图书馆三楼',
      text: '《信号与系统》1037wiki 历年卷静音共刷',
    },
  ];

  return (
    <div className="max-w-[980px] mx-auto px-4 sm:px-6 pt-4 pb-16">
      {/* Top Scene Switcher Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          {SCENE_TABS.map((t) => {
            const active = intent.scene === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleSelectScene(t.id)}
                className={`group px-4 py-2 rounded-full text-left transition-all flex items-center gap-2 whitespace-nowrap ${
                  active
                    ? 'bg-[#141517] text-white shadow-xs'
                    : 'bg-white/80 hover:bg-white text-[#4A4E54] border border-[#E6E4DD]'
                }`}
              >
                <span className="text-[13.5px] font-semibold">{t.label}</span>
                <span
                  className={`text-[11.5px] hidden sm:inline ${
                    active ? 'text-white/65' : 'text-[#9AA0A6]'
                  }`}
                >
                  {t.sub}
                </span>
              </button>
            );
          })}
        </div>

        <button
          onClick={onOpenProfileDrawer}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium text-[#3C4043] bg-white border border-[#E6E4DD] hover:border-[#141517] transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>偏好与课表空档</span>
        </button>
      </div>

      {/* Minted Pass Toast Banner (Non-disruptive Delightful Confirmation) */}
      <AnimatePresence>
        {mintedTicket && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-5 p-3.5 pl-4 rounded-2xl bg-[#141517] text-white flex flex-wrap items-center justify-between gap-3 shadow-md"
          >
            <div className="flex items-center gap-3 text-[13.5px]">
              <span className="w-6 h-6 rounded-full bg-[#156A54] flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              </span>
              <span>
                已与 <b>{mintedTicket.partner_alias}</b> 生成单次行程卡（
                <span className="font-mono text-white/75">{mintedTicket.ticket_code}</span>）
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const cid = mintedTicket.id;
                  setMintedTicket(null);
                  onGoToContracts(cid);
                }}
                className="px-3.5 py-1.5 rounded-full bg-white text-[#141517] text-[12.5px] font-semibold hover:bg-[#F4F3EF] transition-colors"
              >
                进入临时沟通与提醒 →
              </button>
              <button
                onClick={() => setMintedTicket(null)}
                className="p-1 text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spatial 2-Column Composition: Center Stacked Postcard Deck + Right Campus Pass & Pulse */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* CENTER STAGE: 3D Physical Stacked Card Deck */}
        <div className="lg:col-span-7">
          {loading && !current ? (
            <div className="bg-white rounded-[28px] border border-[#E8E6E0] p-14 text-center text-[14px] text-[#8A8F98]">
              正在为你翻找合拍的华科同学...
            </div>
          ) : current ? (
            <div className="space-y-5">
              {/* Physical 3D Deck Container */}
              <div className="relative pb-6">
                {/* Peeking Card #3 */}
                {nextCard2 && (
                  <div
                    aria-hidden
                    className="absolute inset-x-6 -bottom-0.5 h-24 rounded-[28px] bg-white/75 border border-[#E6E4DD] shadow-xs pointer-events-none transition-transform duration-300"
                  />
                )}

                {/* Peeking Card #2 (Shows subtle hint of who's next!) */}
                {nextCard1 && (
                  <div
                    aria-hidden
                    className="absolute inset-x-3 bottom-2 h-28 rounded-[28px] bg-[#FDFCFA] border border-[#E4E1D8] shadow-[0_6px_20px_rgba(20,21,23,0.04)] pointer-events-none flex items-end justify-between px-6 pb-2.5 text-[11.5px] text-[#9AA0A6]"
                  >
                    <span>下一位：{nextCard1.candidate.alias}</span>
                    <span>{Math.round(nextCard1.overall_score * 100)}% 合拍</span>
                  </div>
                )}

                {/* Top Interactive Draggable Postcard */}
                <AnimatePresence mode="wait">
                  <motion.article
                    key={current.candidate.id}
                    drag="x"
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.65}
                    onDragEnd={handleDragEnd}
                    style={{ x: dragX, rotate: cardRotate }}
                    initial={{ opacity: 0, y: 14, scale: 0.98 }}
                    animate={{
                      opacity: exitDir ? 0 : 1,
                      x: exitDir === 'left' ? -240 : exitDir === 'right' ? 240 : 0,
                      y: 0,
                      scale: 1,
                    }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    className="relative z-10 bg-white rounded-[28px] border border-[#E4E1D8] shadow-[0_10px_30px_-10px_rgba(20,21,23,0.08),0_2px_6px_rgba(20,21,23,0.03)] overflow-hidden cursor-grab active:cursor-grabbing"
                  >
                    {/* Dynamic Physical Stamps During Drag */}
                    <motion.div
                      style={{ opacity: passStampOpacity }}
                      className="pointer-events-none absolute top-16 right-6 z-30 px-3.5 py-1 rounded-lg border-2 border-[#5F6368] text-[#5F6368] bg-white/90 font-bold text-[14px] tracking-wider rotate-12"
                    >
                      先跳过
                    </motion.div>
                    <motion.div
                      style={{ opacity: joinStampOpacity }}
                      className="pointer-events-none absolute top-16 left-6 z-30 px-3.5 py-1 rounded-lg border-2 border-[#156A54] text-[#156A54] bg-white/90 font-bold text-[14px] tracking-wider -rotate-12"
                    >
                      约同场 ✋
                    </motion.div>

                    {/* 1. Atmospheric HUST Landmark Cover Header */}
                    <div className="relative">
                      <CampusCoverArt
                        scene={current.candidate.scene}
                        seed={current.candidate.id}
                        campus={current.candidate.campus}
                        className="h-[132px] w-full"
                      />

                      {/* Frosted Glass Affinity Pill on Top-Right */}
                      <div className="absolute top-3 right-4 backdrop-blur-md bg-white/92 border border-white/60 rounded-full px-3 py-1 shadow-xs flex items-center gap-1.5">
                        <span className="text-[13px] font-bold text-[#156A54] tabular-nums">
                          {Math.round(current.overall_score * 100)}% 合拍
                        </span>
                        <span className="text-[#D0CEC7]">·</span>
                        <span className="text-[11.5px] font-medium text-[#3C4043]">
                          {current.relation_type === '存在预期冲突' ? '节奏有差异' : current.relation_type}
                        </span>
                      </div>
                    </div>

                    {/* Overlapping Framed Avatar + Identity Row */}
                    <div className="px-6 sm:px-7 pb-4">
                      <div className="flex items-end justify-between gap-3 -mt-9 mb-3 relative z-20">
                        <div className="p-1 bg-white rounded-[22px] shadow-sm">
                          <AvatarPortrait seed={current.candidate.id} size="lg" className="!rounded-[18px]" />
                        </div>

                        {/* Deck Pagination Pills */}
                        <div className="flex items-center gap-1 pb-1">
                          {recommendations.map((r, idx) => (
                            <button
                              key={r.candidate.id}
                              onClick={() => {
                                setIndex(idx);
                                setExpandedWhy(false);
                              }}
                              className={`h-1.5 rounded-full transition-all ${
                                idx === safeIndex
                                  ? 'w-6 bg-[#141517]'
                                  : 'w-1.5 bg-[#E2DFD7] hover:bg-[#BDB9AF]'
                              }`}
                              title={`第 ${idx + 1} 位`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[21px] font-bold tracking-[-0.02em] text-[#141517]">
                          {current.candidate.alias}
                        </h2>
                        {current.candidate.verified_bingyan && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#ECF5F2] text-[#156A54]">
                            <Check className="w-3 h-3 stroke-[2.5]" />
                            华科实名
                          </span>
                        )}
                      </div>
                      <p className="text-[13.5px] text-[#666B73] mt-0.5">
                        {current.candidate.major_group} · {current.candidate.grade} ·{' '}
                        {cleanCampus(current.candidate.campus)} ·{' '}
                        <span className="text-[#8A8F98]">{current.candidate.social_style}</span>
                      </p>
                    </div>

                    {/* 2. Hinge-style Interactive Prompt Block (Tap to Reply Specifically!) */}
                    <div className="mx-6 sm:mx-7 py-4 border-t border-[#F0EDE6] group/quote relative">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[12px] font-medium text-[#8A8F98]">
                          正在寻找什么样的搭子
                        </span>
                        <button
                          onClick={() =>
                            openContextualInvite({
                              label: '回应 TA 的招募动态',
                              quote: current.candidate.headline,
                              prefill: `看到你写“${current.candidate.headline.slice(0, 22)}...”，我这边刚好擅长${intent.offer_tags.slice(0, 2).join('/')}，${current.recommended_slot_label.split(' ')[0]}有空碰一下吗？`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium text-[#156A54] bg-[#ECF5F2] opacity-85 group-hover/quote:opacity-100 hover:bg-[#DCEEE8] transition-all"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>接这句话</span>
                        </button>
                      </div>
                      <blockquote className="font-editorial text-[19px] leading-[1.58] text-[#141517]">
                        “{current.candidate.headline}”
                      </blockquote>
                    </div>

                    {/* 3. Visual Seat Completion ("本局席位 · 虚位以待" — Huge Conversion Trigger!) */}
                    <div className="mx-6 sm:mx-7 py-4 border-t border-[#F0EDE6]">
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-[12px] font-medium text-[#8A8F98]">
                          当前席位（单次成局，事完自动归档）
                        </span>
                        <span className="text-[11.5px] text-[#156A54] font-medium">差你成局</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {/* Seat 1: The Host */}
                        <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#F8F7F4] border border-[#EAE8E1]">
                          <AvatarPortrait seed={current.candidate.id} size="sm" />
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-semibold text-[#141517] truncate">
                              {current.candidate.alias.slice(-3)}（发起人）
                            </div>
                            <div className="text-[11.5px] text-[#666B73] truncate">
                              负责 {current.candidate.offer_tags.slice(0, 2).join(' / ')}
                            </div>
                          </div>
                        </div>

                        {/* Seat 2: Interactive Empty Seat Waiting for YOU! */}
                        <button
                          onClick={() =>
                            openContextualInvite({
                              label: `认领席位：${current.candidate.seek_tags.slice(0, 2).join(' / ')}`,
                              quote: `空缺席位：需要 ${current.candidate.seek_tags.join('、')}`,
                              prefill: `我来认领「${current.candidate.seek_tags.slice(0, 2).join('/')}」这个位置！我熟悉${intent.offer_tags.slice(0, 2).join('和')}，${current.recommended_slot_label.split(' ')[0]}准时到。`,
                            })
                          }
                          className="group/seat flex items-center gap-2.5 p-2.5 rounded-2xl border border-dashed border-[#9EC5B8] bg-[#F4FAF7]/70 hover:bg-[#ECF5F2] hover:border-[#156A54] text-left transition-all"
                        >
                          <div className="w-9 h-9 rounded-full bg-white border border-dashed border-[#156A54] text-[#156A54] flex items-center justify-center shrink-0 group-hover/seat:scale-105 transition-transform">
                            <Plus className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-semibold text-[#156A54] flex items-center gap-1">
                              <span>虚位以待 · 点此加入</span>
                            </div>
                            <div className="text-[11.5px] text-[#4A6B60] truncate">
                              寻 {current.candidate.seek_tags.slice(0, 2).join(' / ')}
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* 4. Shared Time, Fair Midpoint & Etiquette */}
                    <div className="mx-6 sm:mx-7 py-4 border-t border-[#F0EDE6] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                        <div className="flex items-start gap-2.5">
                          <Clock className="w-4 h-4 text-[#8A8F98] mt-0.5 shrink-0" />
                          <div>
                            <div className="text-[11.5px] text-[#8A8F98]">共同无课空档</div>
                            <div className="font-medium text-[#141517]">
                              {current.recommended_slot_label}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <MapPin className="w-4 h-4 text-[#8A8F98] mt-0.5 shrink-0" />
                          <div>
                            <div className="text-[11.5px] text-[#8A8F98]">双方折中地点</div>
                            <div className="font-medium text-[#141517]">
                              {current.midpoint_location}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {current.candidate.boundary_tags.map((b) => (
                          <span
                            key={b}
                            className="px-2.5 py-0.5 rounded-full bg-[#F4F3EF] text-[#5F6368] text-[12px]"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Optional Linked Bingyan Activity Embed (Clickable!) */}
                    {current.linked_resource && (
                      <div className="mx-6 sm:mx-7 mb-4">
                        <button
                          onClick={() =>
                            openContextualInvite({
                              label: `同报活动：${current.linked_resource!.title}`,
                              quote: current.linked_resource!.subtitle,
                              prefill: `看到你也适合这场「${current.linked_resource!.title}」，要不要一起报名结伴过去？`,
                            })
                          }
                          className="w-full p-3.5 rounded-2xl bg-[#F8F7F4] hover:bg-[#F2F0EA] border border-[#EAE8E1] flex items-center justify-between gap-3 text-left transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-[#141517] truncate">
                              {current.linked_resource.title}
                            </div>
                            <div className="text-[11.5px] text-[#7A7F87] mt-0.5 truncate">
                              {current.linked_resource.subtitle}
                            </div>
                          </div>
                          <span className="shrink-0 inline-flex items-center gap-0.5 text-[12px] font-medium text-[#156A54]">
                            <span>同报此局</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      </div>
                    )}

                    {/* 5. Collapsible Match Rationale */}
                    <div className="border-t border-[#EFECE6] bg-[#FAF9F6]">
                      <button
                        onClick={() => setExpandedWhy((v) => !v)}
                        className="w-full px-6 sm:px-7 py-3 flex items-center justify-between text-[12.5px] text-[#666B73] hover:text-[#141517] transition-colors"
                      >
                        <span>为什么推荐你们认识（双向匹配详情）</span>
                        {expandedWhy ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>

                      {expandedWhy && (
                        <div className="px-6 sm:px-7 pb-5 pt-1 space-y-3 text-[12.5px] text-[#4A4E54]">
                          <div className="grid grid-cols-3 gap-2.5 py-2.5 px-3 rounded-xl bg-white border border-[#EAE8E1]">
                            <div>
                              <div className="text-[11px] text-[#8A8F98]">对方契合你</div>
                              <div className="text-[14px] font-semibold text-[#141517] tabular-nums">
                                {Math.round(current.score_a_to_b * 100)}%
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-[#8A8F98]">你契合对方</div>
                              <div className="text-[14px] font-semibold text-[#141517] tabular-nums">
                                {Math.round(current.score_b_to_a * 100)}%
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-[#8A8F98]">相处节奏</div>
                              <div className="text-[14px] font-semibold text-[#141517] tabular-nums">
                                {Math.round(current.harmony_score * 100)}%
                              </div>
                            </div>
                          </div>
                          <ul className="space-y-1 leading-relaxed">
                            {current.why_match.map((line, i) => (
                              <li key={i}>· {line}</li>
                            ))}
                            <li className="text-[#8A8F98]">· {current.friction_warning}</li>
                          </ul>
                        </div>
                      )}
                    </div>
                  </motion.article>
                </AnimatePresence>
              </div>

              {/* Tactile Control Dock + Undo + Micro-Gesture Hint (Clean normal flow, zero text overlap) */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={handleUndo}
                    disabled={history.length === 0}
                    className="w-10 h-10 rounded-full bg-white border border-[#E2DFD7] hover:border-[#B8B4AA] text-[#666B73] hover:text-[#141517] flex items-center justify-center shadow-[0_3px_10px_rgba(20,21,23,0.06)] transition-all disabled:opacity-35 disabled:pointer-events-none"
                    title="撤回上一位 (快捷键 Z)"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    onClick={handleSkip}
                    className="w-11 h-11 rounded-full bg-white border border-[#DFDCD3] hover:border-[#141517] text-[#5F6368] hover:text-[#141517] flex items-center justify-center shadow-[0_3px_10px_rgba(20,21,23,0.06)] transition-all active:scale-95"
                    title="跳过 (快捷键 ← 或向左拖拽卡片)"
                  >
                    <X className="w-5 h-5" />
                  </button>

                  <button
                    onClick={() => openContextualInvite()}
                    className="h-11 px-7 rounded-full bg-[#141517] hover:bg-[#27292D] text-white text-[14px] font-medium shadow-[0_6px_18px_rgba(20,21,23,0.16)] transition-all active:scale-[0.98] flex items-center gap-2"
                  >
                    <span>打个招呼，约这一局</span>
                  </button>
                </div>

                <p className="text-center text-[11.5px] text-[#9AA0A6] select-none">
                  可左右拖拽卡片，或按键盘 <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E2DFD7] text-[10.5px]">←</kbd> 跳过 ·{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E2DFD7] text-[10.5px]">→</kbd> 发起约定
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-[28px] border border-[#E8E6E0] p-14 text-center text-[14px] text-[#8A8F98]">
              暂无符合该筛选条件的搭子
            </div>
          )}
        </div>

        {/* RIGHT COMPANION RAIL: Personal Campus Pass + Live 1037 Pulse */}
        <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-21">
          {/* 1. Tactile Personal Campus Pass (Like a Physical HUST Badge / Luggage Tag!) */}
          <div className="bg-white rounded-[24px] border border-[#E6E4DD] p-5 shadow-[0_2px_10px_rgba(20,21,23,0.02)] space-y-4">
            {/* Subtle Lanyard Slot Aesthetic */}
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#156A54]">
                <motion.span
                  animate={{ opacity: [1, 0.35, 1] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-2 h-2 rounded-full bg-[#156A54]"
                />
                <span>我的今日搭子通行证</span>
              </div>
              <button
                onClick={onOpenProfileDrawer}
                className="text-[12px] text-[#7A7F87] hover:text-[#141517] transition-colors"
              >
                编辑名片 ›
              </button>
            </div>

            <div className="flex items-center gap-3">
              <AvatarPortrait seed="MY_HUST" size="md" />
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold text-[#141517] truncate">
                  {intent.campus.replace('公寓', '')} · {intent.major_group}
                </div>
                <div className="text-[12.5px] text-[#666B73] leading-snug mt-0.5">
                  擅长 {intent.offer_tags.slice(0, 2).join(' / ')} · 寻 {intent.seek_tags.slice(0, 2).join(' / ')}
                </div>
              </div>
            </div>

            {/* Instant Tactile Vibe Toggle Pills (Flip your mood in 1 click & watch deck adapt!) */}
            <div className="pt-3 border-t border-[#F2F0EA] space-y-2.5">
              <div className="text-[11.5px] text-[#8A8F98]">点选切换你今天的相处状态（实时重排卡片）</div>
              <div className="flex flex-wrap gap-1.5">
                {['冲奖爆肝', '认真投入', '适度认真'].map((c) => {
                  const active = intent.commitment_level === c;
                  return (
                    <button
                      key={c}
                      onClick={() => onQuickUpdateIntent({ commitment_level: c })}
                      className={`px-2.5 py-1 rounded-full text-[12px] transition-all ${
                        active
                          ? 'bg-[#141517] text-white font-medium'
                          : 'bg-[#F4F3EF] text-[#5F6368] hover:text-[#141517]'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
                {['静音免聊', '偏I安静高效', '适度交流'].map((s) => {
                  const active = intent.social_style === s;
                  return (
                    <button
                      key={s}
                      onClick={() => onQuickUpdateIntent({ social_style: s })}
                      className={`px-2.5 py-1 rounded-full text-[12px] transition-all ${
                        active
                          ? 'bg-[#ECF5F2] text-[#156A54] font-medium border border-[#B8DFD2]'
                          : 'bg-[#F4F3EF] text-[#5F6368] hover:text-[#141517]'
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Live 1037 Campus Pulse (Makes the Platform Feel Alive & Populated!) */}
          <div className="bg-white rounded-[24px] border border-[#E6E4DD] p-5 shadow-[0_2px_10px_rgba(20,21,23,0.02)] space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#141517]">此刻华科正在组局</span>
              <span className="text-[11.5px] text-[#9AA0A6]">点击直达</span>
            </div>

            <div className="space-y-2.5">
              {livePulses.map((p, i) => {
                const isCurrScene = intent.scene === p.scene;
                return (
                  <button
                    key={i}
                    onClick={() => handleSelectScene(p.scene)}
                    className={`w-full p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                      isCurrScene
                        ? 'bg-[#FAF9F6] border-[#CFCBC2]'
                        : 'bg-white border-[#EFECE6] hover:border-[#D5D1C8]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${p.dot}`} />
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#7A7F87]">{p.place}</div>
                      <div className="text-[13px] font-medium text-[#141517] leading-snug mt-0.5">
                        {p.text}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Hinge-style Contextual Prompt-Reply Sheet */}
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
              className="bg-white rounded-[26px] max-w-md w-full p-6 shadow-xl border border-[#E8E6E0] space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <AvatarPortrait seed={current.candidate.id} size="md" />
                  <div>
                    <div className="text-[15.5px] font-semibold text-[#141517]">
                      约 {current.candidate.alias} 同场
                    </div>
                    <div className="text-[12px] text-[#7A7F87]">
                      {current.recommended_slot_label} · {current.midpoint_location.split(' ')[0]}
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

              {/* Pinned Prompt Context Quote (Hinge's signature UX!) */}
              {replyTopic && (
                <div className="p-3.5 rounded-2xl bg-[#F8F7F4] border border-[#EAE8E1] space-y-1">
                  <div className="text-[11px] font-medium text-[#156A54]">{replyTopic.label}</div>
                  <div className="text-[13px] text-[#4A4E54] line-clamp-2">“{replyTopic.quote}”</div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[#666B73] block">
                  发送一句开场招呼（可直接修改）
                </label>
                <textarea
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  rows={3}
                  className="w-full rounded-2xl border border-[#E2DFD7] bg-[#FAF9F6] px-4 py-3 text-[14px] text-[#141517] leading-relaxed focus:outline-none focus:border-[#141517] transition-colors"
                />
              </div>

              <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                仅生成本次单次行程卡，无需交换私人微信，活动结束自动完结归档。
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
                  {submitting ? '生成行程卡...' : '发送并生成行程卡'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

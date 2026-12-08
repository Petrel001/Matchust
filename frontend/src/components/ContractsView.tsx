import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  MapPin,
  Send,
  ShieldCheck,
  Star,
  CheckCircle2,
  MessageSquare,
  Lock,
} from 'lucide-react';
import { AvatarPortrait } from './AvatarPortrait';
import { CampusCoverArt } from './CampusCoverArt';
import { api } from '../api';
import type { ContractTicket } from '../types';

interface ContractsViewProps {
  contracts: ContractTicket[];
  selectedContractId?: string | null;
  onUpdateContract: (ticket: ContractTicket) => void;
  onGoDiscover: () => void;
}

const SCENE_NAME: Record<string, string> = {
  team: '比赛组队',
  badminton: '运动打球',
  study: '期末自习',
  casual: '日常轻搭',
};

const QUICK_REPLIES = [
  '我已出发，大约 8 分钟到门口',
  '我到了，穿深色外套在正门等你',
  '稍微堵一下，顺延 15 分钟可以吗？',
  '球拍/资料都带齐啦',
];

const FEEDBACK_TAGS = ['准时不鸽', '边界舒服', '节奏合拍', '高效靠谱', '值得再约'];

export const ContractsView: React.FC<ContractsViewProps> = ({
  contracts,
  selectedContractId,
  onUpdateContract,
  onGoDiscover,
}) => {
  const [activeId, setActiveId] = useState<string | null>(
    selectedContractId || contracts[0]?.id || null,
  );
  const [draftMsg, setDraftMsg] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const [showCheckIn, setShowCheckIn] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [checkInErr, setCheckInErr] = useState<string | null>(null);

  const [showFeedback, setShowFeedback] = useState(false);
  const [rating, setRating] = useState(5);
  const [pickedTags, setPickedTags] = useState<string[]>(['准时不鸽', '边界舒服']);

  const [busyAction, setBusyAction] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (selectedContractId) {
      setActiveId(selectedContractId);
    } else if (!activeId && contracts.length > 0) {
      setActiveId(contracts[0].id);
    }
  }, [selectedContractId, contracts, activeId]);

  const activeTicket = contracts.find((c) => c.id === activeId) || contracts[0] || null;

  useEffect(() => {
    setShowCheckIn(false);
    setShowFeedback(false);
    setCheckInErr(null);
    setStatusNotice(null);
    setPinInput('');
  }, [activeTicket?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeTicket?.messages.length]);

  const handleSendMessage = async (textOverride?: string) => {
    if (!activeTicket || activeTicket.status === 'archived') return;
    const text = (textOverride ?? draftMsg).trim();
    if (!text) return;
    setSendingMsg(true);
    try {
      const updated = await api.sendMessage(activeTicket.id, text);
      onUpdateContract(updated);
      if (!textOverride) setDraftMsg('');
    } catch (err) {
      setStatusNotice(`发送失败：${String(err)}`);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSchedulePush = async () => {
    if (!activeTicket) return;
    setBusyAction(true);
    try {
      const res = await api.schedulePush(activeTicket.id);
      onUpdateContract(res.ticket);
      setStatusNotice(res.message);
    } catch (err) {
      setStatusNotice(`推送失败：${String(err)}`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleApplyBadminton = async () => {
    if (!activeTicket) return;
    setBusyAction(true);
    try {
      const res = await api.applyBadminton(activeTicket.id);
      onUpdateContract(res.ticket);
      setStatusNotice(res.message);
    } catch (err) {
      setStatusNotice(`报名失败：${String(err)}`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket) return;
    setCheckInErr(null);
    setBusyAction(true);
    try {
      const updated = await api.checkInContract(activeTicket.id, pinInput);
      onUpdateContract(updated);
      setShowCheckIn(false);
      setPinInput('');
      setStatusNotice('✓ 碰面暗号核销成功！活动结束后记得给对方点个靠谱评价并归档。');
    } catch (err) {
      setCheckInErr(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitFeedback = async () => {
    if (!activeTicket) return;
    setBusyAction(true);
    try {
      const updated = await api.submitFeedback(activeTicket.id, rating, pickedTags);
      onUpdateContract(updated);
      setShowFeedback(false);
      setStatusNotice('✓ 已记录履约评价并归档本次单次约定，对方信用分已同步更新。');
    } catch (err) {
      setStatusNotice(`提交评价失败：${String(err)}`);
    } finally {
      setBusyAction(false);
    }
  };

  const toggleFeedbackTag = (tag: string) => {
    setPickedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  if (contracts.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 pt-12 pb-20">
        <div className="bg-white rounded-[28px] border border-[#E6E4DD] overflow-hidden shadow-[0_10px_30px_-10px_rgba(20,21,23,0.06)]">
          <CampusCoverArt scene="casual" className="h-[150px] w-full" />
          <div className="px-8 py-10 text-center space-y-3.5">
            <h2 className="text-[19px] font-bold text-[#141517]">票夹里还没有待赴约的行程</h2>
            <p className="text-[13.5px] text-[#7A7F87] leading-relaxed max-w-sm mx-auto">
              去「今日推荐」认领空缺席位，或在「搭子广场」发起新局，即可生成带临时沟通窗与碰面暗号的单次行程票。
            </p>
            <div className="pt-2">
              <button
                onClick={onGoDiscover}
                className="px-6 py-2.5 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[13.5px] font-medium transition-colors"
              >
                去翻看今日推荐
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const archived = activeTicket?.status === 'archived';
  const passPin = activeTicket ? activeTicket.ticket_code.slice(-4) : '';
  const stepStage = !activeTicket
    ? 1
    : activeTicket.status === 'archived'
      ? 4
      : activeTicket.checked_in
        ? 3
        : activeTicket.messages.length >= 2
          ? 2
          : 1;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-20">
      <div className="flex items-baseline justify-between mb-5">
        <div>
          <h1 className="text-[21px] font-bold tracking-[-0.02em] text-[#141517]">我的单次行程票夹</h1>
          <p className="text-[13px] text-[#7A7F87] mt-0.5">
            成局 → 临时沟通 → 冰岩联动提醒 → 暗号现场签到 → 靠谱评价自动归档，全链路闭环。
          </p>
        </div>
        <span className="text-[12.5px] text-[#8A8F98]">SQLite 持久化 · 共 {contracts.length} 张</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT RAIL: Pass Stack Selector */}
        <div className="lg:col-span-4 space-y-2.5">
          {contracts.map((t) => {
            const isSel = activeTicket?.id === t.id;
            const isArch = t.status === 'archived';
            const statusText = isArch
              ? '已归档'
              : t.checked_in
                ? '已现场签到'
                : '待赴约';
            const statusTone = isArch
              ? 'bg-[#F4F3EF] text-[#8A8F98]'
              : t.checked_in
                ? 'bg-[#ECF5F2] text-[#156A54]'
                : 'bg-amber-50 text-amber-800';

            return (
              <button
                key={t.id}
                onClick={() => setActiveId(t.id)}
                className={`w-full text-left rounded-[22px] border overflow-hidden transition-all ${
                  isSel
                    ? 'bg-white border-[#141517] shadow-[0_8px_22px_-8px_rgba(20,21,23,0.12)]'
                    : 'bg-white/85 border-[#E6E4DD] hover:border-[#CFCBC2]'
                } ${isArch ? 'opacity-70' : ''}`}
              >
                <CampusCoverArt scene={t.scene} campus={t.partner_campus} compact className="h-[52px] w-full" />
                <div className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AvatarPortrait seed={t.candidate_id || t.partner_alias} size="xs" />
                      <span className="text-[13.5px] font-semibold text-[#141517] truncate">
                        {t.partner_alias}
                      </span>
                    </div>
                    <span className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full ${statusTone}`}>
                      {statusText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11.5px] text-[#7A7F87]">
                    <span className="truncate">{t.slot_label.split(' ')[0]} · {t.location.split('（')[0].split('/')[0]}</span>
                    <span className="font-mono text-[#156A54] font-semibold shrink-0 ml-2">
                      #{t.ticket_code.slice(-4)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* RIGHT WORKSPACE: Active Pass Detail + Live Ephemeral Chat + Check-in & Feedback */}
        {activeTicket && (
          <div className="lg:col-span-8 bg-white rounded-[28px] border border-[#E4E1D8] shadow-[0_12px_32px_-12px_rgba(20,21,23,0.08)] overflow-hidden">
            {/* Editorial Art Banner */}
            <div className="relative">
              <CampusCoverArt
                scene={activeTicket.scene}
                campus={activeTicket.partner_campus}
                className="h-[132px] w-full"
              />
              <div className="absolute bottom-3.5 left-6 right-6 flex items-end justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-0.5 bg-white rounded-[18px] shadow-sm">
                    <AvatarPortrait
                      seed={activeTicket.candidate_id || activeTicket.partner_alias}
                      size="md"
                      className="!rounded-[15px]"
                    />
                  </div>
                  <div className="text-white drop-shadow-xs">
                    <div className="text-[17px] font-bold leading-tight">
                      {activeTicket.partner_alias}
                    </div>
                    <div className="text-[12px] text-white/85">
                      {activeTicket.partner_major} · {SCENE_NAME[activeTicket.scene]}
                    </div>
                  </div>
                </div>

                {/* Passphrase Pin Card */}
                <div className="backdrop-blur-md bg-white/94 rounded-2xl px-3.5 py-1.5 text-right shadow-sm border border-white/70">
                  <div className="text-[10px] font-medium text-[#7A7F87]">现场碰面暗号</div>
                  <div className="font-mono text-[16px] font-bold tracking-wider text-[#156A54] leading-tight">
                    #{passPin}
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Step Full Closed-Loop Lifecycle Stepper */}
            <div className="px-6 py-3.5 bg-[#FAF9F6] border-b border-[#EFECE6] flex items-center justify-between text-[12px]">
              {[
                { n: 1, label: '双向成局' },
                { n: 2, label: '临时沟通' },
                { n: 3, label: '暗号签到' },
                { n: 4, label: '靠谱归档' },
              ].map((s, idx) => {
                const done = stepStage >= s.n;
                return (
                  <React.Fragment key={s.n}>
                    <div className={`flex items-center gap-1.5 ${done ? 'text-[#156A54] font-semibold' : 'text-[#9AA0A6]'}`}>
                      <span
                        className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${
                          done ? 'bg-[#156A54] text-white' : 'bg-[#EAE8E1] text-[#8A8F98]'
                        }`}
                      >
                        {done ? <Check className="w-3 h-3 stroke-[2.5]" /> : s.n}
                      </span>
                      <span className="hidden sm:inline">{s.label}</span>
                    </div>
                    {idx < 3 && (
                      <div className={`flex-1 h-[1.5px] mx-2 ${stepStage > s.n ? 'bg-[#156A54]' : 'bg-[#E6E4DD]'}`} />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Meetup Essentials Strip */}
            <div className="px-6 py-4 border-b border-[#F0EDE6] flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[#3C4043]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Clock className="w-4 h-4 text-[#8A8F98]" />
                  {activeTicket.slot_label}
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MapPin className="w-4 h-4 text-[#8A8F98]" />
                  {activeTicket.location}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeTicket.boundary_agreements.slice(0, 3).map((b) => (
                  <span
                    key={b}
                    className="px-2.5 py-0.5 rounded-full bg-[#F4F3EF] text-[#5F6368] text-[11.5px]"
                  >
                    {b}
                  </span>
                ))}
              </div>
            </div>

            {/* LIVE EPHEMERAL PRE-MEETUP CHAT ROOM */}
            <div className="px-6 py-4 space-y-3 bg-[#FCFBF9]">
              <div className="flex items-center justify-between text-[12px] text-[#7A7F87]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#3C4043]">
                  <MessageSquare className="w-3.5 h-3.5 text-[#156A54]" />
                  单次临时沟通窗（仅限本局碰头，无需加微信）
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#9AA0A6]">
                  <Lock className="w-3 h-3" />
                  {archived ? '已自动锁定归档' : '活动结束 2h 自动销毁'}
                </span>
              </div>

              <div className="max-h-[210px] overflow-y-auto space-y-2.5 pr-1 py-1">
                {activeTicket.messages.map((m) => {
                  if (m.sender === 'system') {
                    return (
                      <div key={m.id} className="text-center text-[11.5px] text-[#156A54] bg-[#ECF5F2]/80 py-1.5 px-3 rounded-xl">
                        {m.content}
                      </div>
                    );
                  }
                  const isMe = m.sender === 'me';
                  return (
                    <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-[13px] leading-relaxed ${
                          isMe
                            ? 'bg-[#141517] text-white rounded-tr-xs'
                            : 'bg-white border border-[#E6E4DD] text-[#141517] rounded-tl-xs shadow-2xs'
                        }`}
                      >
                        {m.content}
                      </div>
                      <span className="text-[10px] text-[#9AA0A6] mt-0.5 px-1">{m.created_at}</span>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Chips + Message Input */}
              {!archived && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {QUICK_REPLIES.map((q) => (
                      <button
                        key={q}
                        disabled={sendingMsg}
                        onClick={() => handleSendMessage(q)}
                        className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-[#E6E4DD] hover:border-[#156A54] hover:text-[#156A54] text-[11.5px] text-[#5F6368] transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendMessage();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      value={draftMsg}
                      onChange={(e) => setDraftMsg(e.target.value)}
                      placeholder="发一句碰头消息（例如：我在西体南门穿白外套）..."
                      className="flex-1 rounded-full border border-[#E2DFD7] bg-white px-4 py-2 text-[13px] text-[#141517] focus:outline-none focus:border-[#141517]"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !draftMsg.trim()}
                      className="w-9 h-9 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white flex items-center justify-center shrink-0 disabled:opacity-40 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Physical Perforated Tear Seam */}
            <div className="relative flex items-center bg-[#FCFBF9]">
              <div className="w-5 h-5 rounded-full bg-[#F6F5F2] border border-[#E4E1D8] -ml-2.5 shrink-0" />
              <div className="flex-1 border-t border-dashed border-[#DFDCD3]" />
              <div className="w-5 h-5 rounded-full bg-[#F6F5F2] border border-[#E4E1D8] -mr-2.5 shrink-0" />
            </div>

            {/* Bottom Execution & Closing Loop Bar */}
            <div className="px-6 py-4 bg-white space-y-3">
              {statusNotice && (
                <div className="text-[12.5px] text-[#156A54] bg-[#ECF5F2] px-3.5 py-2 rounded-xl">
                  {statusNotice}
                </div>
              )}

              {/* Inline Passphrase Check-in Drawer */}
              {showCheckIn && !activeTicket.checked_in && !archived && (
                <form
                  onSubmit={handleCheckIn}
                  className="p-3.5 rounded-2xl bg-[#FAF9F6] border border-[#EAE8E1] space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-semibold text-[#141517]">输入双方现场碰面暗号完成核销签到</span>
                    <button
                      type="button"
                      onClick={() => setPinInput(passPin)}
                      className="text-[11.5px] text-[#156A54] hover:underline"
                    >
                      一键填入演示暗号 #{passPin}
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder={`输入 4 位暗号（如 ${passPin}）`}
                      className="flex-1 rounded-xl border border-[#DFDCD3] bg-white px-3 py-2 text-[13px] font-mono uppercase focus:outline-none focus:border-[#156A54]"
                    />
                    <button
                      type="submit"
                      disabled={busyAction || !pinInput.trim()}
                      className="px-4 py-2 rounded-xl bg-[#156A54] hover:bg-[#115744] text-white text-[13px] font-medium"
                    >
                      核销签到
                    </button>
                  </div>
                  {checkInErr && <p className="text-[12px] text-rose-600">{checkInErr}</p>}
                </form>
              )}

              {/* Inline Reliability Review & Graceful Archive Drawer */}
              {showFeedback && !archived && (
                <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#EAE8E1] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[#141517]">
                      本次搭子体验如何？（匿名更新对方靠谱分并归档）
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button key={s} type="button" onClick={() => setRating(s)}>
                          <Star
                            className={`w-4 h-4 ${
                              s <= rating ? 'fill-amber-400 text-amber-400' : 'text-[#D6D3CB]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {FEEDBACK_TAGS.map((tag) => {
                      const on = pickedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleFeedbackTag(tag)}
                          className={`px-3 py-1 rounded-full text-[12px] transition-colors ${
                            on
                              ? 'bg-[#156A54] text-white font-medium'
                              : 'bg-white border border-[#E2DFD7] text-[#5F6368]'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setShowFeedback(false)}
                      className="px-3.5 py-1.5 rounded-full text-[12.5px] text-[#666B73]"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleSubmitFeedback}
                      disabled={busyAction}
                      className="px-4 py-1.5 rounded-full bg-[#141517] text-white text-[12.5px] font-medium"
                    >
                      提交靠谱评价并归档
                    </button>
                  </div>
                </div>
              )}

              {/* Main Action Buttons */}
              {archived ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#7A7F87]">
                  <span className="inline-flex items-center gap-1.5 text-[#156A54] font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    本次单次约定已圆满完结并归档
                  </span>
                  {activeTicket.feedback_tags.length > 0 && (
                    <span>评价标签：{activeTicket.feedback_tags.join(' · ')}</span>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      disabled={busyAction}
                      onClick={handleSchedulePush}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-medium transition-colors ${
                        activeTicket.push_scheduled
                          ? 'bg-[#ECF5F2] text-[#156A54]'
                          : 'bg-[#141517] hover:bg-[#2A2C30] text-white'
                      }`}
                    >
                      {activeTicket.push_scheduled ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>已设 Hustoday 提醒</span>
                        </>
                      ) : (
                        <>
                          <Bell className="w-3.5 h-3.5" />
                          <span>Hustoday 手机提醒</span>
                        </>
                      )}
                    </button>

                    {activeTicket.linked_resource?.kind === 'badminton' && (
                      <button
                        disabled={activeTicket.badminton_applied || busyAction}
                        onClick={handleApplyBadminton}
                        className={`px-3.5 py-2 rounded-full text-[12.5px] font-medium border transition-colors ${
                          activeTicket.badminton_applied
                            ? 'bg-[#ECF5F2] border-transparent text-[#156A54]'
                            : 'bg-white border-[#E2DFD7] hover:border-[#141517] text-[#141517]'
                        }`}
                      >
                        {activeTicket.badminton_applied ? '已同报冰岩羽球' : '同报冰岩羽球'}
                      </button>
                    )}

                    {!activeTicket.checked_in ? (
                      <button
                        onClick={() => {
                          setShowCheckIn((v) => !v);
                          setShowFeedback(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-medium bg-[#ECF5F2] hover:bg-[#DCEEE8] text-[#156A54] transition-colors"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>碰面暗号签到</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-medium bg-[#ECF5F2] text-[#156A54]">
                        <Check className="w-3.5 h-3.5" />
                        已签到 {activeTicket.checked_in_at}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      setShowFeedback((v) => !v);
                      setShowCheckIn(false);
                    }}
                    className="px-3.5 py-2 rounded-full border border-[#E2DFD7] hover:border-[#141517] text-[12.5px] font-medium text-[#3C4043] transition-colors"
                  >
                    完结评价与归档
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

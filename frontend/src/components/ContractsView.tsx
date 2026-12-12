import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { InvitationPanel } from './InvitationPanel';
import { GeneratedAvatar } from './GeneratedAvatar';
import { ProfileSource } from './ProfileSource';
import { Button } from './ui/Button';
import { SCENE_LABEL } from '../constants/scenes';
import { shortPlace, shortSlot } from '../lib/format';
import { api } from '../api';
import type { ContractTicket } from '../types';

interface ContractsViewProps {
  contracts: ContractTicket[];
  selectedContractId?: string | null;
  onSelectContract: (id: string) => void;
  onUpdateContract: (ticket: ContractTicket) => void;
  onGoDiscover: () => void;
}

const QUICK_REPLIES = [
  '我已出发，大约 8 分钟到门口',
  '我到了，穿深色外套在正门等你',
  '稍微堵一下，顺延 15 分钟可以吗？',
  '球拍/资料都带齐啦',
];

const FEEDBACK_TAGS = ['准时不鸽', '边界舒服', '节奏合拍', '高效靠谱', '值得再约'];

const STEPS = [
  { n: 1, label: '双向成局' },
  { n: 2, label: '临时沟通' },
  { n: 3, label: '暗号签到' },
  { n: 4, label: '靠谱归档' },
];

function ticketStatus(t: ContractTicket): { text: string; tone: string } {
  if (t.status === 'pending') return t.direction === 'incoming'
    ? { text: '待我回复', tone: 'bg-brand-soft text-brand' }
    : { text: '已发送', tone: 'bg-[#FBF1DF] text-[#8A6230]' };
  if (t.status === 'declined' || t.status === 'withdrawn') {
    return { text: t.status === 'declined' ? '已婉拒' : '已撤回', tone: 'bg-fill text-ink-2' };
  }
  if (t.status === 'archived') return { text: '已归档', tone: 'bg-fill text-ink-3' };
  if (t.checked_in) return { text: '已签到', tone: 'bg-brand-soft text-brand' };
  return { text: '待赴约', tone: 'bg-[#FBF1DF] text-[#8A6230]' };
}

const avatarSeed = (t: ContractTicket) => t.candidate_id || t.partner_alias;

/** 「我的约定」：行程卡列表 + 当前卡的沟通、签到、评价。 */
export function ContractsView({
  contracts,
  selectedContractId,
  onSelectContract,
  onUpdateContract,
  onGoDiscover,
}: ContractsViewProps) {
  const incoming = contracts.filter(t => t.status === 'pending' && t.direction === 'incoming');
  const activeTicket = contracts.find((ticket) => ticket.id === selectedContractId) ?? incoming[0] ?? contracts[0];

  if (contracts.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 pt-12 pb-20">
        <div className="bg-surface border border-line rounded-2xl px-8 py-12 text-center">
          <h1 className="text-[18px] font-semibold text-ink">还没有待赴约的行程</h1>
          <p className="mt-2 text-[13px] text-ink-2 leading-relaxed max-w-sm mx-auto">
            从推荐或广场发出邀请。对方接受后，你们就能沟通时间和地点。
          </p>
          <Button className="mt-6" onClick={onGoDiscover}>
            去今日推荐
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-16">
      <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-ink">我的约定</h1>
      <p className="mt-1 text-[13px] text-ink-2">
        {incoming.length} 份邀请待回复 · {contracts.filter(t => t.status === 'confirmed').length} 场待赴约
      </p>

      {/* 移动端：横向选择行程卡 */}
      <div className="lg:hidden mt-4 flex items-center gap-2 overflow-x-auto pb-1">
        {contracts.map((t) => {
          const isSel = activeTicket?.id === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onSelectContract(t.id)}
              aria-pressed={isSel}
              className={`shrink-0 inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full border text-[13px] transition-colors ${
                isSel ? 'border-ink text-ink font-medium' : 'border-line text-ink-2'
              }`}
            >
              <GeneratedAvatar seed={avatarSeed(t)} portrait={t.partner_avatar} size={28} />
              {t.partner_alias} <span className="text-xs text-brand">{ticketStatus(t).text}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 桌面端：行程卡列表 */}
        <div className="hidden lg:block lg:col-span-4 space-y-2">
          {contracts.map((t) => {
            const isSel = activeTicket?.id === t.id;
            const status = ticketStatus(t);
            return (
              <button
                key={t.id}
                onClick={() => onSelectContract(t.id)}
                aria-pressed={isSel}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                  isSel ? 'border-brand/40 bg-brand-soft' : 'border-line hover:border-[#C9CDD4]'
                } ${t.status === 'archived' ? 'opacity-70' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <GeneratedAvatar seed={avatarSeed(t)} portrait={t.partner_avatar} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-ink truncate">{t.partner_alias}</span>
                      <span className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded ${status.tone}`}>
                        {status.text}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-ink-3">
                      <span className="truncate">
                        {shortSlot(t.slot_label)} · {shortPlace(t.location)}
                      </span>
                      {t.ticket_code && <span className="font-mono text-ink-2 shrink-0">#{t.ticket_code.slice(-4)}</span>}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* 当前行程卡 */}
        {!activeTicket.ticket_code ? (
          <InvitationPanel key={activeTicket.id} ticket={activeTicket} onUpdate={(updated) => {
            onSelectContract(updated.id);
            onUpdateContract(updated);
          }} />
        ) : (
          <ContractDetails key={activeTicket.id} activeTicket={activeTicket} onUpdateContract={onUpdateContract} />
        )}
      </div>
    </div>
  );
}

function ContractDetails({
  activeTicket,
  onUpdateContract,
}: {
  activeTicket: ContractTicket;
  onUpdateContract: ContractsViewProps['onUpdateContract'];
}) {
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
    const chat = chatEndRef.current?.parentElement;
    if (chat) chat.scrollTop = chat.scrollHeight;
  }, [activeTicket.messages.length]);

  const handleSendMessage = async (textOverride?: string) => {
    if (activeTicket.status === 'archived') return;
    const text = (textOverride ?? draftMsg).trim();
    if (!text) return;
    setSendingMsg(true);
    try {
      const updated = await api.sendMessage(activeTicket.id, text);
      onUpdateContract(updated);
      if (!textOverride) setDraftMsg('');
    } catch (err) {
      setStatusNotice(`发送失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSchedulePush = async () => {
    setBusyAction(true);
    try {
      const res = await api.schedulePush(activeTicket.id);
      onUpdateContract(res.ticket);
      setStatusNotice(res.message);
    } catch (err) {
      setStatusNotice(`推送失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleApplyBadminton = async () => {
    setBusyAction(true);
    try {
      const res = await api.applyBadminton(activeTicket.id);
      onUpdateContract(res.ticket);
      setStatusNotice(res.message);
    } catch (err) {
      setStatusNotice(`报名失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckInErr(null);
    setBusyAction(true);
    try {
      const updated = await api.checkInContract(activeTicket.id, pinInput);
      onUpdateContract(updated);
      setShowCheckIn(false);
      setPinInput('');
      setStatusNotice('暗号核销成功。活动结束后记得给对方一个评价并归档。');
    } catch (err) {
      setCheckInErr(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitFeedback = async () => {
    setBusyAction(true);
    try {
      const updated = await api.submitFeedback(activeTicket.id, rating, pickedTags);
      onUpdateContract(updated);
      setShowFeedback(false);
      setStatusNotice('已记录评价并归档本次约定，对方的靠谱分已同步更新。');
    } catch (err) {
      setStatusNotice(`提交评价失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyAction(false);
    }
  };

  const toggleFeedbackTag = (tag: string) => {
    setPickedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const archived = activeTicket.status === 'archived';
  const passPin = activeTicket.ticket_code.slice(-4);
  const stepStage = archived ? 4 : activeTicket.checked_in ? 3 : activeTicket.messages.length >= 2 ? 2 : 1;

  return (
    <section className="lg:col-span-8 bg-surface border border-line rounded-2xl overflow-hidden">
      <header className="p-5 sm:p-6 flex items-start justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <GeneratedAvatar seed={avatarSeed(activeTicket)} portrait={activeTicket.partner_avatar} size={56} label={activeTicket.partner_alias} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[17px] font-semibold text-ink truncate">{activeTicket.partner_alias}</h2>
              {activeTicket.direction === 'demo' ? <span className="shrink-0 rounded bg-fill px-1.5 py-0.5 text-xs text-ink-2">演示约定</span>
                : activeTicket.direction === 'outgoing' && <ProfileSource sandbox={activeTicket.partner_is_sandbox} />}
            </div>
            <p className="text-[13px] text-ink-2 mt-0.5 truncate">
              {activeTicket.partner_major} · {SCENE_LABEL[activeTicket.scene]}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] text-ink-3">现场碰面暗号</div>
          <div className="font-mono text-[18px] font-semibold tracking-wider text-brand leading-tight">
            #{passPin}
          </div>
        </div>
      </header>

      {/* 进度 */}
      <div className="px-5 sm:px-6 py-3 bg-canvas border-y border-line-soft flex items-center justify-between text-[12px]">
        {STEPS.map((s, idx) => {
          const done = stepStage >= s.n;
          return (
            <div key={s.n} className="contents">
              <div className={`flex items-center gap-1.5 ${done ? 'text-brand font-medium' : 'text-ink-3'}`}>
                <span
                  className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${
                    done ? 'bg-brand text-white' : 'bg-line text-ink-3'
                  }`}
                >
                  {done ? <Check className="w-3 h-3" strokeWidth={2.5} /> : s.n}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </div>
              {idx < STEPS.length - 1 && (
                <div className={`flex-1 h-[1.5px] mx-2 ${stepStage > s.n ? 'bg-brand' : 'bg-line'}`} />
              )}
            </div>
          );
        })}
      </div>

      {/* 时间地点与约定 */}
      <div className="px-5 sm:px-6 py-3.5 border-b border-line-soft flex flex-wrap items-center justify-between gap-3 text-[13px]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-ink">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-ink-3" />
            {activeTicket.slot_label}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-ink-3" />
            {activeTicket.location}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {activeTicket.boundary_agreements.slice(0, 3).map((b) => (
            <span key={b} className="px-2.5 py-0.5 rounded bg-fill text-ink-2 text-[12px]">
              {b}
            </span>
          ))}
        </div>
      </div>

      {/* 临时沟通 */}
      <div className="px-5 sm:px-6 py-4 space-y-3">
        <div className="flex items-center justify-between gap-3 text-[12px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-2">
            <MessageSquare className="w-3.5 h-3.5 text-brand" />
            临时沟通（仅限本局碰头，无需加微信）
          </span>
          <span className="inline-flex items-center gap-1 text-ink-3 shrink-0">
            <Lock className="w-3 h-3" />
            {archived ? '已锁定归档' : '归档后锁定'}
          </span>
        </div>

        <div className="max-h-[240px] overflow-y-auto space-y-2.5 pr-1 py-1">
          {activeTicket.messages.map((m) => {
            if (m.sender === 'system') {
              return (
                <div
                  key={m.id}
                  className="text-center text-[12px] text-brand bg-brand-soft py-1.5 px-3 rounded-lg"
                >
                  {m.content}
                </div>
              );
            }
            const isMe = m.sender === 'me';
            return (
              <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[82%] break-words px-3.5 py-2 rounded-2xl text-[13px] leading-relaxed ${
                    isMe
                      ? 'bg-ink text-white rounded-tr-sm'
                      : 'bg-surface border border-line text-ink rounded-tl-sm'
                  }`}
                >
                  {m.content}
                </div>
                <span className="text-[10px] text-ink-3 mt-0.5 px-1">
                  {!isMe && activeTicket.direction === 'demo' && '模拟回复 · '}{m.created_at}
                </span>
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        {!archived && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_REPLIES.map((q) => (
                <button
                  key={q}
                  disabled={sendingMsg}
                  onClick={() => handleSendMessage(q)}
                  className="shrink-0 px-2.5 py-1 rounded-full border border-line text-[12px] text-ink-2 hover:border-ink hover:text-ink transition-colors disabled:opacity-50"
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
                placeholder="发一句碰头消息（例如：我在西体南门穿白外套）"
                aria-label="消息内容"
                className="min-w-0 flex-1 h-9 rounded-lg border border-line px-3 text-[13px] text-ink focus:outline-none focus:border-ink"
              />
              <Button type="submit" size="sm" disabled={sendingMsg || !draftMsg.trim()} aria-label="发送">
                <Send className="w-3.5 h-3.5" />
                发送
              </Button>
            </form>
          </div>
        )}
      </div>

      {/* 签到、评价与归档 */}
      <div className="px-5 sm:px-6 py-4 border-t border-line-soft space-y-3">
        {statusNotice && (
          <div className="text-[12px] text-brand bg-brand-soft px-3.5 py-2 rounded-lg">{statusNotice}</div>
        )}

        {showCheckIn && !activeTicket.checked_in && !archived && (
          <form onSubmit={handleCheckIn} className="p-3.5 rounded-xl bg-canvas border border-line space-y-2.5">
            <div className="flex items-center justify-between gap-3 text-[12px]">
              <span className="font-medium text-ink">输入双方现场碰面暗号完成签到</span>
              {activeTicket.direction === 'demo' && <button
                type="button"
                onClick={() => setPinInput(passPin)}
                className="text-brand hover:underline shrink-0"
              >
                填入演示暗号 #{passPin}
              </button>}
            </div>
            <div className="flex gap-2">
              <input
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder={`输入 4 位暗号（如 ${passPin}）`}
                aria-label="碰面暗号"
                className="min-w-0 flex-1 h-9 rounded-lg border border-line bg-surface px-3 text-[13px] font-mono uppercase text-ink focus:outline-none focus:border-ink"
              />
              <Button type="submit" size="sm" disabled={busyAction || !pinInput.trim()}>
                签到
              </Button>
            </div>
            {checkInErr && <p className="text-[12px] text-danger break-all">{checkInErr}</p>}
          </form>
        )}

        {showFeedback && !archived && (
          <div className="p-4 rounded-xl bg-canvas border border-line space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-ink">这次搭子体验如何？</span>
              <div className="flex items-center gap-1" role="radiogroup" aria-label="评分">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={rating === s}
                    aria-label={`${s} 分`}
                    onClick={() => setRating(s)}
                    className="p-0.5"
                  >
                    <Star
                      className={`w-4 h-4 ${s <= rating ? 'fill-[#E0A33A] text-[#E0A33A]' : 'text-line'}`}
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
                    aria-pressed={on}
                    className={`px-3 py-1 rounded-full text-[12px] border transition-colors ${
                      on
                        ? 'bg-brand text-white border-brand font-medium'
                        : 'bg-surface text-ink-2 border-line hover:text-ink'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setShowFeedback(false)}>
                取消
              </Button>
              <Button size="sm" onClick={handleSubmitFeedback} disabled={busyAction}>
                提交评价并归档
              </Button>
            </div>
          </div>
        )}

        {archived ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-2">
            <span className="inline-flex items-center gap-1.5 text-brand font-medium">
              <CheckCircle2 className="w-4 h-4" />
              本次约定已完结并归档
            </span>
            {activeTicket.feedback_tags.length > 0 && (
              <span>评价：{activeTicket.feedback_tags.join(' · ')}</span>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {activeTicket.direction === 'demo' && <Button
                size="sm"
                variant={activeTicket.push_scheduled ? 'secondary' : 'primary'}
                disabled={busyAction || activeTicket.push_scheduled}
                onClick={handleSchedulePush}
                className={activeTicket.push_scheduled ? 'text-brand border-brand/30 bg-brand-soft' : ''}
              >
                {activeTicket.push_scheduled ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    已设手机提醒
                  </>
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5" />
                    手机提醒
                  </>
                )}
              </Button>}

              {activeTicket.linked_resource?.kind === 'badminton' && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={activeTicket.badminton_applied || busyAction}
                  onClick={handleApplyBadminton}
                >
                  {activeTicket.badminton_applied ? '已同报冰岩羽球' : '同报冰岩羽球'}
                </Button>
              )}

              {!activeTicket.checked_in ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setShowCheckIn((v) => !v);
                    setShowFeedback(false);
                  }}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  暗号签到
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-[12px] text-brand">
                  <Check className="w-3.5 h-3.5" />
                  已签到 {activeTicket.checked_in_at}
                </span>
              )}
            </div>

            {activeTicket.direction === 'incoming' ? <span className="text-xs text-ink-2">由邀请人评价并归档</span> : <Button
              size="sm"
              variant="secondary"
              disabled={!activeTicket.checked_in || busyAction}
              onClick={() => {
                setShowFeedback((v) => !v);
                setShowCheckIn(false);
              }}
            >
              完结评价与归档
            </Button>}
          </div>
        )}
      </div>
    </section>
  );
}

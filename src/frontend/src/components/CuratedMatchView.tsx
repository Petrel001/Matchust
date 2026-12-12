import { useCallback, useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { MatchQuery } from './MatchQuery';
import { RecommendationCard } from './RecommendationCard';
import { InviteDialog, type InviteTarget } from './InviteDialog';
import { SceneTabs } from './SceneTabs';
import { Button } from './ui/Button';
import { api } from '../api';
import { shortPlace, shortSlot } from '../lib/format';
import type { ContractTicket, MatchRecommendation, SceneType, UserIntent } from '../types';

interface CuratedMatchViewProps {
  intent: UserIntent;
  engine?: string;
  onApply: (next: UserIntent) => void;
  onChangeScene: (scene: SceneType) => void;
  recommendations: MatchRecommendation[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenProfileDrawer: () => void;
  onContractCreated: (ticket: ContractTicket) => void;
  onGoToContracts: (contractId?: string) => void;
}

function defaultMessage(rec: MatchRecommendation, intent: UserIntent): string {
  const c = rec.candidate;
  const day = shortSlot(rec.recommended_slot_label);
  const place = shortPlace(rec.midpoint_location);
  if (rec.linked_resource) {
    return `看到你也适合「${rec.linked_resource.title}」，要不要一起报名结伴过去？`;
  }
  if (rec.common_slots.length === 0) {
    return '你好，看到你的需求和我的想法很合拍，方便先对一下时间吗？';
  }
  switch (intent.scene) {
    case 'team':
      if (!intent.offer_tags.length || !c.seek_tags.length) return `你好，看到你的组队需求，${day}方便聊聊分工吗？`;
      return `你好，我这边做${intent.offer_tags.slice(0, 2).join('和')}，看到你在找${c.seek_tags.slice(0, 2).join('、')}。${day}我也有空，方便在${place}聊 15 分钟对齐一下想法吗？`;
    case 'badminton':
      return `你好，${day}刚好有空，一起去${place}运动吗？`;
    case 'study':
      return `你好，我最近也在复习，${day}要不要约在${place}各自做题、互相监督？`;
    default:
      return `你好，${day}我刚好有空，可以一起在${place}碰面吗？`;
  }
}

function CardSkeleton() {
  return (
    <div className="@container bg-surface border border-line rounded-2xl overflow-hidden animate-pulse" aria-hidden="true">
      <div className="h-[104px] bg-fill @sm:h-32" />
      <div className="px-5 pb-5 @sm:px-6 @sm:pb-6">
        <div className="relative -mt-4 flex items-end gap-3.5">
          <div className="w-[72px] h-[72px] rounded-full bg-fill ring-4 ring-surface shrink-0" />
          <div className="space-y-2 pb-1">
            <div className="h-4 w-36 rounded bg-fill" />
            <div className="h-3 w-48 rounded bg-fill" />
          </div>
        </div>
        <div className="mt-5 space-y-2">
          <div className="h-4 w-full rounded bg-fill" />
          <div className="h-4 w-4/5 rounded bg-fill" />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <div className="h-3 w-12 rounded bg-fill" />
              <div className="h-3 w-full rounded bg-fill" />
            </div>
          ))}
        </div>
        <div className="mt-5 h-16 rounded-xl bg-fill" />
        <div className="mt-5 h-10 w-full rounded-lg bg-fill" />
      </div>
    </div>
  );
}

/** 「今日推荐」：一次精读一位同学。 */
export function CuratedMatchView({
  intent,
  engine,
  onApply,
  onChangeScene,
  recommendations,
  loading,
  error,
  onRetry,
  onOpenProfileDrawer,
  onContractCreated,
  onGoToContracts,
}: CuratedMatchViewProps) {
  const [index, setIndex] = useState(0);
  const [invite, setInvite] = useState<{
    target: InviteTarget;
    recommendation: MatchRecommendation;
    intent: UserIntent;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [minted, setMinted] = useState<ContractTicket | null>(null);

  const count = recommendations.length;
  const safeIndex = count > 0 ? index % count : 0;
  const current = recommendations[safeIndex];

  const handleSkip = useCallback(() => {
    if (count > 1) setIndex((i) => (i + 1) % count);
  }, [count]);

  const openInvite = useCallback(() => {
    if (!current || error) return;
    setSubmitError(null);
    setInvite({
      recommendation: current,
      intent,
      target: {
        alias: current.candidate.alias,
        live: !!current.candidate.avatar,
        slotLabel: current.common_slots.length ? shortSlot(current.recommended_slot_label) : '时间待商量',
        location: shortPlace(current.midpoint_location),
        defaultMessage: defaultMessage(current, intent),
      },
    });
  }, [current, error, intent]);

  // 键盘：← 跳过，→ 发起约定（不展示提示）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (invite || e.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        openInvite();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSkip, invite, openInvite]);

  const handleSubmit = async (message: string) => {
    if (!invite) return;
    const { recommendation, intent: inviteIntent } = invite;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const ticket = await api.createContract({
        candidate_id: recommendation.candidate.id,
        user_intent: inviteIntent,
        slot_label: recommendation.common_slots.length ? recommendation.recommended_slot_label : invite.target.slotLabel,
        midpoint_location: recommendation.midpoint_location,
        overall_score: recommendation.overall_score,
        relation_type: recommendation.relation_type,
        initial_message: message,
        linked_resource: recommendation.linked_resource,
      });
      onContractCreated(ticket);
      setInvite(null);
      if (ticket.status === 'pending') { onGoToContracts(ticket.id); return; }
      setMinted(ticket);
      handleSkip();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pb-12 pt-5 sm:px-6 md:pt-8">
      <header className="mb-5 flex items-center justify-between gap-3 md:mb-7">
        <div>
          <h1 className="text-[23px] font-semibold tracking-tight text-ink md:text-[28px]">今日推荐</h1>
          <p className="mt-1 text-[13px] text-ink-2 md:text-sm" aria-live="polite">
            {loading ? '正在查找合适的同学…' : error ? '暂时无法读取推荐' : `${count} 位候选人 · ${recommendations.filter(r => r.common_slots.length > 0).length} 位与你有共同空档`}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onOpenProfileDrawer}><SlidersHorizontal className="size-3.5" />调整偏好</Button>
      </header>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(186px,1fr)_minmax(0,3fr)] md:gap-8 lg:gap-12">
        <SceneTabs intent={intent} onChange={onChangeScene} onEdit={onOpenProfileDrawer} />
        <div className="min-w-0 space-y-4">
          <MatchQuery key={intent.raw_query} intent={intent} engine={engine} onApply={next => { setIndex(0); onApply(next); }} />
      {minted && (
        <div className="mt-4 rounded-xl bg-ink text-white px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-[13px] min-w-0">
            已与 <b>{minted.partner_alias}</b> 生成行程卡
            <span className="font-mono text-white/70 ml-1.5">#{minted.ticket_code.slice(-4)}</span>
          </p>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => {
                const id = minted.id;
                setMinted(null);
                onGoToContracts(id);
              }}
              className="h-8 px-3 rounded-lg bg-white text-ink text-[13px] font-medium hover:bg-fill transition-colors"
            >
              查看行程
            </button>
            <button
              onClick={() => setMinted(null)}
              aria-label="关闭"
              className="p-1.5 rounded-md text-white/60 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div>
        {error ? (
          <div className="bg-surface border border-line rounded-xl p-8 text-center">
            <p className="text-[15px] font-medium text-ink">推荐暂时加载不出来</p>
            <p className="mt-1 text-[13px] text-ink-2">请确认后端服务已启动后再试。</p>
            <p className="mt-1 text-[12px] text-ink-3 break-all">{error}</p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
              重试
            </Button>
          </div>
        ) : loading && !current ? (
          <CardSkeleton />
        ) : current ? (
          <RecommendationCard key={current.candidate.id}
            rec={current}
            intent={intent}
            index={safeIndex}
            total={count}
            onInvite={openInvite}
            onSkip={handleSkip}
          />
        ) : (
          <div className="bg-surface border border-line rounded-xl p-8 text-center">
            <p className="text-[15px] font-medium text-ink">这个场景下暂时没有合适的搭子</p>
            <p className="mt-1 text-[13px] text-ink-2">可以换个场景，或者去搭子广场发起一个新局。</p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={onOpenProfileDrawer}>
              调整偏好
            </Button>
          </div>
        )}
      </div>

        </div>
      </div>
      <InviteDialog
        target={invite?.target ?? null}
        submitting={submitting}
        error={submitError}
        onClose={() => setInvite(null)}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

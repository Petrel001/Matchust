import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Clock, Link2, MapPin } from 'lucide-react';
import { GeneratedAvatar } from './GeneratedAvatar';
import { ProfileSource } from './ProfileSource';
import { SceneImage } from './SceneImage';
import { SCENE_LABEL, SCENE_THEME } from '../constants/scenes';
import { fullSlot, shortSlot } from '../lib/format';
import type { MatchRecommendation, UserIntent } from '../types';

interface RecommendationCardProps {
  rec: MatchRecommendation;
  /** 当前用户的偏好，用来推导「为什么推荐」的陈述句 */
  intent: UserIntent;
  /** 从 0 开始 */
  index: number;
  total: number;
  onInvite: (rec: MatchRecommendation) => void;
  onSkip: () => void;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * 卡面上的推荐理由：从结构化字段推导的陈述句。
 * 后端 why_match 是给「匹配详情」看的算法依据，不直接当文案用。
 */
function buildReasons(rec: MatchRecommendation, intent: UserIntent): string[] {
  const c = rec.candidate;
  const out: string[] = [];
  const theyOffer = intent.seek_tags.filter((t) => c.offer_tags.includes(t));
  const theySeek = intent.offer_tags.filter((t) => c.seek_tags.includes(t));
  if (theyOffer.length) out.push(`对方能提供你在找的「${theyOffer.slice(0, 2).join('、')}」`);
  if (theySeek.length) out.push(`对方在找「${theySeek.slice(0, 2).join('、')}」，你正好能提供`);
  if (!out.length && rec.semantic_similarity != null && rec.semantic_similarity >= 0.60) {
    out.push(intent.scene === 'team' ? '按双方描述交叉比较，需求和对方提供的内容相关' : '你们描述的活动主题相近');
  }
  if (rec.common_slots.length) out.push(`你们${rec.common_slots.slice(0, 2).map(shortSlot).join('、')}都有空`);
  if (c.commitment_level === intent.commitment_level && c.social_style === intent.social_style) {
    out.push('投入节奏和相处方式一致');
  }
  return out;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3 @sm:block">
      <dt className="w-12 @sm:w-auto shrink-0 text-[12px] text-ink-3">{label}</dt>
      <dd className="text-ink @sm:mt-0.5">{value}</dd>
    </div>
  );
}

/**
 * 今日推荐的单张卡片。
 * 顶部呈现场景与相处方式，分数收在「匹配详情」里。
 */
export function RecommendationCard({ rec, intent, index, total, onInvite, onSkip }: RecommendationCardProps) {
  const [showDetail, setShowDetail] = useState(false);
  const c = rec.candidate;
  const theme = SCENE_THEME[c.scene];
  const reasons = buildReasons(rec, intent);
  const hasCommon = rec.common_slots.length > 0;
  const otherSlots = rec.common_slots.filter((s) => shortSlot(s) !== shortSlot(rec.recommended_slot_label));

  return (
    <article className="@container bg-surface border border-line rounded-2xl overflow-clip shadow-[0_8px_30px_-16px_rgba(30,55,44,0.16)]">
      <div className="relative isolate h-[104px] @sm:h-[118px]" style={{ backgroundColor: theme.tint }}>
        <SceneImage
          scene={c.scene}
          sizes="(min-width: 640px) 476px, 68vw"
          className="absolute inset-y-0 right-0 -z-10 h-full w-[74%] object-cover object-[right_60%] [mask-image:linear-gradient(to_right,transparent,black_55%)] @sm:w-[68%] @sm:[mask-image:linear-gradient(to_right,transparent,black_44%)]"
        />
        <div
          className="absolute top-4 left-5 @sm:top-5 @sm:left-6"
          style={{ color: theme.accent }}
        >
          <span className="block text-[14px] font-semibold">{SCENE_LABEL[c.scene]}</span>
          <span className="mt-1 block text-[11px] @sm:text-[12px]">
            {c.commitment_level} · {c.social_style}
          </span>
        </div>
      </div>

      <div className="px-5 @sm:px-6">
        {/* 身份区的头像压在封面下沿 */}
        <header className="relative z-10 -mt-4 flex items-end gap-3.5">
          <GeneratedAvatar seed={c.avatar_seed || c.id} portrait={c.avatar} size={72} label={c.alias} className="ring-4 ring-surface" />
          <div className="min-w-0 pb-0.5">
            <div className="flex items-center gap-2">
              <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-ink truncate">{c.alias}</h2>
              <ProfileSource sandbox={c.is_sandbox} />
            </div>
            <p className="text-[13px] text-ink-2 mt-0.5 truncate">
              {c.major_group} · {c.grade} · {c.campus.replace('公寓', '')}
            </p>
          </div>
        </header>

        {/* 对方的原话 */}
        <p className="mt-4 pl-3.5 break-words border-l-2 text-[16px] leading-[1.75] text-ink" style={{ borderColor: theme.deep }}>
          {c.headline}
        </p>

        {c.public_bio && <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-canvas p-3 text-[13px] leading-6 text-ink-2"><strong className="mr-2 text-ink">自我介绍</strong>{c.public_bio}</p>}

        {/* 事实 */}
        {!!(c.offer_tags.length || c.seek_tags.length || c.boundary_tags.length) && <dl className="mt-5 grid grid-cols-1 @sm:grid-cols-3 gap-y-2 @sm:gap-x-5 text-[13px]">
          <Fact label="能提供" value={c.offer_tags.join(' · ') || '待沟通'} />
          <Fact label="想找" value={c.seek_tags.join(' · ') || '待沟通'} />
          <Fact label="约定" value={c.boundary_tags.join(' · ') || '待沟通'} />
        </dl>}

        {/* 时间地点：决定能不能成的关键信息 */}
        <div className="mt-4 rounded-xl bg-canvas px-3.5 py-3 grid grid-cols-1 @sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[13px]">
          <div className="flex items-start gap-2">
            <Clock className="w-4 h-4 text-ink-3 mt-0.5 shrink-0" />
            <div>
              <div className="text-[12px] text-ink-3">共同空档</div>
              <div className="text-ink">
                {hasCommon ? fullSlot(rec.recommended_slot_label) : rec.recommended_slot_label}
              </div>
              {hasCommon && otherSlots.length > 0 && (
                <div className="text-[12px] text-ink-3 mt-0.5">
                  另有 {otherSlots.length} 个：{otherSlots.map(shortSlot).join('、')}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-ink-3 mt-0.5 shrink-0" />
            <div>
              <div className="text-[12px] text-ink-3">建议地点</div>
              <div className="text-ink">{rec.midpoint_location}</div>
              {rec.midpoint_note && <div className="text-[12px] text-ink-3 mt-0.5">{rec.midpoint_note}</div>}
            </div>
          </div>
          {rec.linked_resource && (
            <button
              onClick={() => onInvite(rec)}
              className="flex items-start gap-2 text-left @sm:col-span-2 hover:opacity-80 transition-opacity"
            >
              <Link2 className="w-4 h-4 text-ink-3 mt-0.5 shrink-0" />
              <span>
                <span className="text-[12px] text-ink-3 block">关联活动</span>
                <span className="text-ink">{rec.linked_resource.title}</span>
                <span className="text-ink-3"> · {rec.linked_resource.action_label}</span>
              </span>
            </button>
          )}
        </div>

        {/* 为什么推荐：陈述句，不用分数 */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <div className="text-[12px] text-ink-3">为什么推荐</div>
            <button
              onClick={() => setShowDetail((v) => !v)}
              aria-expanded={showDetail}
              className="inline-flex items-center gap-1 text-[12px] text-ink-2 hover:text-ink transition-colors"
            >
              {showDetail ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              匹配详情
            </button>
          </div>

          {reasons.length ? (
            <ul className="mt-2 space-y-1.5 text-[13px] text-ink">
              {reasons.slice(0, showDetail ? 3 : 2).map((line, i) => (
                <li key={i} className="flex gap-2">
                  <Check className="w-3.5 h-3.5 mt-1 shrink-0" style={{ color: theme.accent }} strokeWidth={2.5} />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[13px] text-ink-2">你们的时间或技能暂时没有明显重合，可以先聊聊看。</p>
          )}

          {showDetail && (
            <div className="mt-3">
              <dl className="grid grid-cols-3 gap-3 rounded-lg border border-line px-3.5 py-2.5 text-[13px]">
                <div>
                  <dt className="text-[12px] text-ink-3">对方契合你</dt>
                  <dd className="font-medium tabular-nums text-ink">{intent.seek_tags.length && c.offer_tags.length ? pct(rec.score_a_to_b) : '待确认'}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-ink-3">你契合对方</dt>
                  <dd className="font-medium tabular-nums text-ink">{c.seek_tags.length && intent.offer_tags.length ? pct(rec.score_b_to_a) : '待确认'}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-ink-3">相处节奏</dt>
                  <dd className="font-medium tabular-nums text-ink">{pct(rec.harmony_score)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-[12px] text-ink-2">需要注意：{rec.friction_warning}</p>
              <div className="mt-3">
                <div className="text-[12px] text-ink-3">系统依据</div>
                <ul className="mt-1 space-y-1 text-[12px] text-ink-3">
                  {rec.why_match.map((line, i) => (
                    <li key={i}>· {line}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 操作：一主一次；卡片超出一屏时吸底 */}
      <footer className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-0 mt-5 px-5 @sm:px-6 py-3.5 bg-surface border-t border-line-soft flex items-center gap-2">
        <button
          onClick={() => onInvite(rec)}
          className="h-10 px-5 rounded-lg bg-brand hover:bg-[#10503F] text-white text-[14px] font-medium transition-colors"
        >
          发起约定
        </button>
        <button
          onClick={onSkip}
          disabled={total <= 1}
          className="h-10 px-3 rounded-lg text-[14px] text-ink-2 hover:text-ink hover:bg-fill transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          换一位
        </button>
        <span className="ml-auto text-[13px] text-ink-3 tabular-nums">
          {index + 1} / {total}
        </span>
      </footer>
    </article>
  );
}

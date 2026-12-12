import { slotLabel } from '../lib/format';
import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { AvatarEditor } from './AvatarEditor';
import { GeneratedAvatar } from './GeneratedAvatar';
import { ProfileSource } from './ProfileSource';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { SCENES } from '../constants/scenes';
import { api } from '../api';
import type {
  CandidateProfile,
  CampusZone,
  ContractTicket,
  MatchRecommendation,
  MemberProfile,
  SceneType,
  UserIntent,
} from '../types';

interface PublishModalProps {
  open: boolean;
  onClose: () => void;
  defaultCampus: CampusZone;
  defaultFreeSlots: string[];
  profile: MemberProfile | null;
  profileLoading: boolean;
  onProfileChange: (profile: MemberProfile) => void;
  userIntent: UserIntent;
  onPublished: () => void;
  onInstantContract: (ticket: ContractTicket) => void;
}

const CAMPUSES: { value: CampusZone; label: string }[] = [
  { value: '韵苑公寓（东校区）', label: '韵苑（东校区）' },
  { value: '沁苑公寓（中校区）', label: '沁苑（中校区）' },
  { value: '紫菘公寓（西校区）', label: '紫菘（西校区）' },
  { value: '同济校区', label: '同济校区' },
];

const GRADES = ['大一', '大二', '大三', '大四', '研一', '研二'];

const FIELD =
  'w-full h-9 rounded-lg border border-line bg-surface px-3 text-[13px] text-ink focus:outline-none focus:border-ink';
const LABEL = 'block text-[12px] text-ink-2 mb-1';

/** 发布找搭子卡片；发布成功后立刻展示匹配到的几位同学，可一步发起约定。 */
export function PublishModal({
  open,
  onClose,
  defaultCampus,
  defaultFreeSlots,
  profile,
  profileLoading,
  onProfileChange,
  userIntent,
  onPublished,
  onInstantContract,
}: PublishModalProps) {
  const [registering, setRegistering] = useState(false);
  const [aliasDraft, setAliasDraft] = useState<string | null>(null);
  const alias = aliasDraft ?? profile?.nickname ?? '东九写代码的同学';
  const [scene, setScene] = useState<SceneType>(userIntent.scene);
  const [campus, setCampus] = useState<CampusZone>(defaultCampus);
  const [major, setMajor] = useState('计算机学院');
  const [grade, setGrade] = useState('大三');
  const [headline, setHeadline] = useState('');
  const [offer, setOffer] = useState('');
  const [seek, setSeek] = useState('');
  const tags = (text: string) => text.split(/[,，、]/).map(t => t.trim()).filter(Boolean);
  const [chosen, setChosen] = useState<string[]>([]);
  const shared = defaultFreeSlots.filter(slot => chosen.includes(slot));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [posted, setPosted] = useState<CandidateProfile | null>(null);
  const [instantMatches, setInstantMatches] = useState<MatchRecommendation[] | null>(null);
  const [invitingId, setInvitingId] = useState<string | null>(null);

  const resetAndClose = () => {
    setInstantMatches(null);
    setOffer(''); setSeek(''); setChosen([]);
    setHeadline('');
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!headline.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createPlazaPost({
        alias,
        scene,
        campus,
        major_group: major,
        grade,
        headline: headline.trim(),
        offer_tags: tags(offer), seek_tags: tags(seek),
        free_slots: shared,
      });
      onPublished();
      setPosted(res.post);
      setInstantMatches(res.instant_matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickInvite = async (rec: MatchRecommendation) => {
    if (!posted) return;
    setInvitingId(rec.candidate.id);
    setError(null);
    try {
      const ticket = await api.createContract({
        candidate_id: rec.candidate.id,
        user_intent: {
          scene: posted.scene, campus: posted.campus, major_group: posted.major_group, raw_query: posted.headline,
          free_slots: posted.free_slots, offer_tags: posted.offer_tags, seek_tags: posted.seek_tags,
          boundary_tags: posted.boundary_tags, commitment_level: posted.commitment_level, social_style: posted.social_style,
        },
        slot_label: rec.common_slots.length ? rec.recommended_slot_label : '时间待商量',
        midpoint_location: rec.midpoint_location,
        overall_score: rec.overall_score,
        relation_type: rec.relation_type,
        initial_message: !rec.common_slots.length ? '你好，想一起约个方便的时间，可以吗？' : `刚发完需求就匹配到了你。${rec.recommended_slot_label.split(' ')[0]}方便一起吗？`,
        linked_resource: rec.linked_resource,
      });
      setInstantMatches(null);
      setOffer(''); setSeek(''); setChosen([]);
      setHeadline('');
      onInstantContract(ticket);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setInvitingId(null);
    }
  };

  if (open && registering) {
    return <AvatarEditor profile={profile} onChange={onProfileChange} onBack={() => setRegistering(false)} />;
  }

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={instantMatches ? '发布成功' : '发布找搭子卡片'}
      subtitle={
        instantMatches
          ? instantMatches.length ? `为你找到 ${instantMatches.length} 位可能合适的人，可以直接发起约定` : '暂时没有合适的搭子，需求已在广场展示。'
          : '写清楚你想找什么样的人，会同步到搭子广场'
      }
    >
      {instantMatches ? (
        <div className="space-y-2.5">
          {instantMatches.map((rec) => (
            <div
              key={rec.candidate.id}
              className="p-3 rounded-xl border border-line flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <GeneratedAvatar seed={rec.candidate.avatar_seed || rec.candidate.id} portrait={rec.candidate.avatar} size={36} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium text-ink">{rec.candidate.alias}</span>
                    <ProfileSource sandbox={rec.candidate.is_sandbox} />
                  </div>
                  <div className="text-[12px] text-ink-3 truncate">
                    {rec.relation_type} · {rec.recommended_slot_label.split(' ')[0]}
                  </div>
                </div>
              </div>
              <Button
                size="sm"
                disabled={invitingId !== null}
                onClick={() => handleQuickInvite(rec)}
              >
                {invitingId === rec.candidate.id ? '发送中' : rec.candidate.avatar ? '发送邀请' : '演示约定'}
                <ArrowRight className="w-3 h-3" />
              </Button>
            </div>
          ))}

          {error && <p className="text-[12px] text-danger break-all">操作失败：{error}</p>}

          <Button variant="secondary" className="w-full mt-2" onClick={resetAndClose}>
            <Check className="w-3.5 h-3.5" />
            回到搭子广场
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {!profile && !profileLoading && <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-soft p-3 text-xs leading-5 text-brand">
            <span>访客发帖仅供演示。注册后发布，才能收到同学的邀请。</span>
            <Button size="sm" variant="secondary" onClick={() => setRegistering(true)}>注册名片</Button>
          </div>}
          <div className="grid grid-cols-4 gap-1.5">
            {SCENES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => { setScene(s.id); setOffer(''); setSeek(''); }}
                aria-pressed={scene === s.id}
                className={`h-9 rounded-lg text-[13px] transition-colors ${
                  scene === s.id ? 'bg-ink text-white font-medium' : 'bg-fill text-ink-2 hover:text-ink'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div>
            <label className={LABEL} htmlFor="pub-headline">
              你想找什么样的搭子？
            </label>
            <textarea
              id="pub-headline"
              required
              rows={3}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder={scene === 'team' ? '例如，我会 React，想找一位后端同学一起做校园地图' : '写下活动、时间和对搭档的期待'}
              className="w-full rounded-lg border border-line px-3 py-2 text-[14px] leading-relaxed text-ink focus:outline-none focus:border-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className={LABEL}>我能提供<input className={FIELD} value={offer} maxLength={100} onChange={e => setOffer(e.target.value)} placeholder={scene === 'team' ? '如 React、设计' : '填写关键词'} /></label>
            <label className={LABEL}>希望对方提供<input className={FIELD} value={seek} maxLength={100} onChange={e => setSeek(e.target.value)} placeholder={scene === 'team' ? '如 Python、算法' : '填写关键词'} /></label>
            <p className="col-span-2 text-xs text-ink-2">用顿号分隔，留空时从描述中提取。{scene === 'team' && '注册名片发布后，队长可以邀请你入队。'}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL} htmlFor="pub-alias">
                展示昵称
              </label>
              <input id="pub-alias" value={alias} onChange={(e) => setAliasDraft(e.target.value)} className={FIELD} />
            </div>
            <div>
              <label className={LABEL} htmlFor="pub-major">
                所在院系
              </label>
              <input id="pub-major" value={major} onChange={(e) => setMajor(e.target.value)} className={FIELD} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL} htmlFor="pub-campus">
                所在校区
              </label>
              <select
                id="pub-campus"
                value={campus}
                onChange={(e) => setCampus(e.target.value as CampusZone)}
                className={FIELD}
              >
                {CAMPUSES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="pub-grade">
                年级
              </label>
              <select id="pub-grade" value={grade} onChange={(e) => setGrade(e.target.value)} className={FIELD}>
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="rounded-xl border border-line px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-ink" id="post-slots">公开空档</span>
              {shared.length > 0 && <button type="button" className="text-xs text-brand" onClick={() => setChosen([])}>清空</button>}
            </div>
            <p className="mt-1 text-xs text-ink-2" aria-live="polite">
              {shared.length ? `广场将展示选中的 ${shared.length} 个时段` : '不选则显示「时间待商量」，其他空档不会随帖公开。'}
            </p>
            {defaultFreeSlots.length > 0 && <div role="group" aria-labelledby="post-slots" className="mt-2 flex flex-wrap gap-1.5">
              {defaultFreeSlots.map(slot => {
                const selected = shared.includes(slot);
                return <button key={slot} type="button" aria-pressed={selected}
                  onClick={() => setChosen(prev => prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot])}
                  className={`rounded-lg border px-2 py-1.5 text-xs ${selected ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-2 hover:bg-fill'}`}>
                  {slotLabel(slot)}
                </button>;
              })}
            </div>}
          </fieldset>

          {error && <p className="text-[12px] text-danger break-all">发布失败：{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={resetAndClose}>
              取消
            </Button>
            <Button type="submit" disabled={profileLoading || submitting || !headline.trim()}>
              {submitting ? '发布中…' : '发布并匹配'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

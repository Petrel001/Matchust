import { slotLabel } from '../lib/format';
import { useEffect, useMemo, useState } from 'react';
import { Clock, Plus } from 'lucide-react';
import { GeneratedAvatar } from './GeneratedAvatar';
import { ProfileSource } from './ProfileSource';
import { SceneImage } from './SceneImage';
import { InviteDialog, type InviteTarget } from './InviteDialog';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { SCENES, SCENE_LABEL, SCENE_THEME } from '../constants/scenes';
import { api } from '../api';
import type { CandidateProfile, ContractTicket, SceneType, UserIntent } from '../types';

interface PlazaGridViewProps {
  userIntent: UserIntent;
  myAvatarSeed?: string;
  refreshKey: number;
  onEditAvailability: () => void;
  onOpenPublishModal: () => void;
  onContractCreated: (ticket: ContractTicket) => void;
  onGoToContracts: () => void;
}

const SCENE_FILTERS: { id: 'all' | SceneType; label: string }[] = [
  { id: 'all', label: '全部' },
  ...SCENES,
];

const CAMPUS_FILTERS = [
  { id: 'all', label: '全校' },
  { id: '东校区', label: '韵苑 · 东区' },
  { id: '中校区', label: '沁苑 · 中区' },
  { id: '西校区', label: '紫菘 · 西区' },
  { id: '同济校区', label: '同济' },
];

function sharedSlots(post: CandidateProfile, mySlots: string[]) {
  return post.free_slots.filter((slot) => mySlots.includes(slot));
}

const DEFAULT_LOCATION: Record<SceneType, string> = {
  team: '梧桐语问学中心',
  badminton: '西边体育馆',
  study: '主校区图书馆静音区',
  casual: '百景园',
};

const HERO_IMAGE_CLASS = 'absolute inset-y-0 right-0 -z-10 h-full w-[56%] object-cover [mask-image:linear-gradient(to_right,transparent,black_45%)] sm:w-[54%] sm:[mask-image:linear-gradient(to_right,transparent,black_32%)]';

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-14 shrink-0 text-ink-3">{label}</dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}

/** 「搭子广场」：公开贴出的需求，点开看详情后可直接发起约定。 */
export function PlazaGridView({
  userIntent,
  myAvatarSeed,
  refreshKey,
  onEditAvailability,
  onOpenPublishModal,
  onContractCreated,
  onGoToContracts,
}: PlazaGridViewProps) {
  const [state, setState] = useState<{ key: number; posts: CandidateProfile[]; error: string | null }>({
    key: -1,
    posts: [],
    error: null,
  });
  const { posts, error: loadError } = state;
  // 数据对应的轮次落后于当前 refreshKey 即视为加载中
  const loading = state.key !== refreshKey;
  const [sceneFilter, setSceneFilter] = useState<'all' | SceneType>('all');
  const [campusFilter, setCampusFilter] = useState<string>('all');
  const [sharedOnly, setSharedOnly] = useState(false);
  const [selected, setSelected] = useState<CandidateProfile | null>(null);
  const [pending, setPending] = useState<CandidateProfile | null>(null);
  const [inviteTarget, setInviteTarget] = useState<InviteTarget | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .getPlaza()
      .then((list) => {
        if (alive) setState({ key: refreshKey, posts: list, error: null });
      })
      .catch((err) => {
        if (alive)
          setState({ key: refreshKey, posts: [], error: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const filtered = useMemo(
    () =>
      posts.filter((p) => {
        const okScene = sceneFilter === 'all' || p.scene === sceneFilter;
        const okCampus = campusFilter === 'all' || p.campus.includes(campusFilter);
        return okScene && okCampus && (!sharedOnly || sharedSlots(p, userIntent.free_slots).length > 0);
      }),
    [posts, sceneFilter, campusFilter, sharedOnly, userIntent.free_slots],
  );
  const selectedShared = selected ? sharedSlots(selected, userIntent.free_slots) : [];

  const openInvite = (cand: CandidateProfile) => {
    const [shared] = sharedSlots(cand, userIntent.free_slots);
    const slot = shared ? slotLabel(shared) : '时间待商量';
    const location = DEFAULT_LOCATION[cand.scene];
    setPending(cand);
    setSelected(null);
    setSubmitError(null);
    setInviteTarget({
      alias: cand.alias,
      live: !!cand.avatar,
      slotLabel: slot,
      location,
      defaultMessage: shared
        ? `你好，我在广场看到了你的需求，${slot}我也有空，要不要一起约？`
        : '你好，我在广场看到了你的需求，想和你先对一下方便的时间。',
    });
  };

  const handleSubmit = async (message: string) => {
    if (!pending || !inviteTarget) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const ticket = await api.createContract({
        candidate_id: pending.id,
        user_intent: { ...userIntent, scene: pending.scene },
        slot_label: inviteTarget.slotLabel,
        midpoint_location: inviteTarget.location,
        // 广场直约没有经过双向打分，不填分数
        overall_score: 0,
        relation_type: '',
        initial_message: message,
        linked_resource: null,
      });
      onContractCreated(ticket);
      setInviteTarget(null);
      setPending(null);
      onGoToContracts();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-16">
      <header
        className="relative isolate grid min-h-36 overflow-hidden rounded-2xl border border-line bg-brand-soft sm:min-h-44"
        style={sceneFilter === 'all' ? undefined : { backgroundColor: SCENE_THEME[sceneFilter].tint }}
      >
        {sceneFilter === 'all' ? (
          <img
            src={`${import.meta.env.BASE_URL}media/hust-campus-lane.webp`}
            alt=""
            width={920}
            height={375}
            className={`${HERO_IMAGE_CLASS} object-[center_48%]`}
          />
        ) : (
          <SceneImage
            scene={sceneFilter}
            sizes="(min-width: 1024px) 525px, 54vw"
            className={`${HERO_IMAGE_CLASS} object-[right_58%]`}
          />
        )}
        <div className="w-3/5 min-w-44 self-center px-4 py-5 sm:px-7 sm:py-6">
          <h1 className="text-[24px] font-semibold tracking-tight text-ink sm:text-[28px]">搭子广场</h1>
          <p className="mt-1 max-w-52 text-[13px] leading-relaxed text-ink-2 sm:max-w-none">
            浏览校内的组队和搭子需求。
          </p>
          <Button size="sm" className="mt-3 sm:mt-4" onClick={onOpenPublishModal}>
            <Plus className="w-3.5 h-3.5" />
            发起新局
          </Button>
        </div>
      </header>

      {/* 筛选 */}
      <div className="mt-5 flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div
          role="tablist"
          aria-label="按场景筛选"
          className="inline-flex max-w-full overflow-x-auto p-1 rounded-lg bg-surface border border-line"
        >
          {SCENE_FILTERS.map((s) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={sceneFilter === s.id}
              onClick={() => setSceneFilter(s.id)}
              className={`h-8 px-3 rounded-md text-[13px] whitespace-nowrap transition-colors ${
                sceneFilter === s.id ? 'bg-fill text-ink font-medium' : 'text-ink-2 hover:text-ink'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          {CAMPUS_FILTERS.map((cf) => (
            <button
              key={cf.id}
              onClick={() => setCampusFilter(cf.id)}
              aria-pressed={campusFilter === cf.id}
              className={`h-8 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors ${
                campusFilter === cf.id ? 'text-brand font-medium bg-brand-soft' : 'text-ink-2 hover:text-ink hover:bg-fill'
              }`}
            >
              {cf.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 text-[13px]">
        <label className="inline-flex items-center gap-2 py-1 text-ink-2 cursor-pointer">
          <input
            type="checkbox"
            checked={sharedOnly}
            onChange={(event) => setSharedOnly(event.target.checked)}
            className="size-4 accent-brand"
          />
          只看有共同空档的搭子
        </label>
        <span aria-live="polite" className="text-[12px] text-ink-2">
          {!loading && !loadError && `${filtered.length} 条需求`}
        </span>
      </div>

      {/* 列表 */}
      {loadError ? (
        <div className="mt-4 bg-surface border border-line rounded-xl p-8 text-center">
          <p className="text-[15px] font-medium text-ink">广场暂时加载不出来</p>
          <p className="mt-1 text-[12px] text-ink-3 break-all">{loadError}</p>
        </div>
      ) : loading ? (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="bg-surface border border-line rounded-xl p-4 space-y-3 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-fill shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-3.5 w-32 rounded bg-fill" />
                  <div className="h-3 w-44 rounded bg-fill" />
                </div>
              </div>
              <div className="h-4 w-full rounded bg-fill" />
              <div className="h-4 w-2/3 rounded bg-fill" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-4 bg-surface border border-line rounded-xl p-10 text-center">
          {sharedOnly ? (
            <>
              <p className="text-[15px] font-medium text-ink">
                {userIntent.free_slots.length ? '当前范围内暂时没有共同空档' : '先选一下你方便的时间'}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button variant="secondary" size="sm" onClick={onEditAvailability}>调整我的空档</Button>
                <Button variant="ghost" size="sm" onClick={() => setSharedOnly(false)}>查看全部时段</Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[15px] font-medium text-ink">这个筛选下还没有搭子</p>
              <p className="mt-1 text-[13px] text-ink-2">换个筛选条件，或者第一个发起新局。</p>
              <Button variant="secondary" size="sm" className="mt-4" onClick={onOpenPublishModal}>发起新局</Button>
            </>
          )}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => {
            const [shared] = sharedSlots(item, userIntent.free_slots);
            return (
              <button
                key={item.id}
                onClick={() => setSelected(item)}
                className="text-left bg-surface border border-line hover:border-[#C9CDD4] rounded-xl p-4 transition-colors flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <GeneratedAvatar seed={item.avatar_seed || item.id} portrait={item.avatar} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14px] font-medium text-ink truncate">{item.alias}</span>
                      <ProfileSource sandbox={item.is_sandbox} />
                    </div>
                    <div className="text-[12px] text-ink-3 truncate">
                      {item.major_group} · {item.grade} · {item.campus.replace('公寓', '')}
                    </div>
                  </div>
                  <span className="shrink-0 text-[12px] text-ink-2 border border-line rounded px-2 py-0.5">
                    {SCENE_LABEL[item.scene]}
                  </span>
                </div>

                <p className="text-[14px] leading-[1.65] text-ink line-clamp-3">{item.headline}</p>

                <div className="pt-3 border-t border-line-soft flex items-center justify-between gap-3 text-[12px]">
                  <span className="text-ink-2 truncate">
                    <span className="text-ink-3">想找</span> {item.seek_tags.slice(0, 2).join(' · ') || '搭子'}
                  </span>
                  <span className={`shrink-0 inline-flex items-center gap-1 ${shared ? 'text-brand' : 'text-ink-2'}`}>
                    <Clock className="w-3.5 h-3.5" />
                    {shared ? `都有空 · ${slotLabel(shared)}` : '时间待商量'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 详情 */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.alias ?? ''}
        subtitle={
          selected
            ? `${selected.is_sandbox ? '示例名片 · ' : ''}${selected.major_group} · ${selected.grade} · ${selected.campus.replace('公寓', '')}`
            : undefined
        }
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              返回
            </Button>
            {selected && (selected.avatar_seed === myAvatarSeed
              ? <span className="self-center text-[13px] text-ink-2">这是我发布的需求</span>
              : <Button onClick={() => openInvite(selected)}>发起约定</Button>)}
          </>
        }
      >
        {selected && (
          <>
            <p className="text-[16px] leading-[1.75] text-ink">{selected.headline}</p>
            {selected.public_bio && <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-canvas p-3 text-[13px] leading-6 text-ink-2"><strong className="mr-2 text-ink">自我介绍</strong>{selected.public_bio}</p>}
            <dl className="mt-4 space-y-2 text-[13px]">
              <FactRow label="能提供" value={selected.offer_tags.join(' · ') || '—'} />
              <FactRow label="想找" value={selected.seek_tags.join(' · ') || '—'} />
              <FactRow label="约定" value={selected.boundary_tags.join(' · ') || '—'} />
              <FactRow label="共同空档" value={selectedShared.map(slotLabel).join('、') || '时间待商量'} />
              <FactRow
                label="对方空档"
                value={selected.free_slots.map(slotLabel).join('、') || '时间待定'}
              />
            </dl>
            <p className="mt-4 text-[12px] text-ink-3">
              {selected.commitment_level} · {selected.social_style}
            </p>
          </>
        )}
      </Modal>

      <InviteDialog
        target={inviteTarget}
        submitting={submitting}
        error={submitError}
        onClose={() => {
          setInviteTarget(null);
          setPending(null);
        }}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

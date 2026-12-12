import { useState } from 'react';
import { Check, ExternalLink } from 'lucide-react';
import { GeneratedAvatar } from './GeneratedAvatar';
import { DeviceLogin } from './DeviceLogin';
import { IntroSummary, IntroductionEditor } from './IntroductionEditor';
import { AvatarEditor } from './AvatarEditor';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { api } from '../api';
import { CAMPUSES } from '../lib/preferences';
import { SCENE_LABEL } from '../constants/scenes';
import type { BingyanStatusResponse, CampusZone, MemberProfile, UserIntent } from '../types';

interface ProfileDrawerProps {
  open: boolean;
  profile: MemberProfile | null;
  profileLoading: boolean;
  profileError: boolean;
  onProfileChange: (profile: MemberProfile) => void;
  onRetryProfile: () => void;
  onClose: () => void;
  intent: UserIntent;
  onUpdateIntent: (next: UserIntent, slotsEdited: boolean) => void;
  bingyanStatus: BingyanStatusResponse | null;
  onBingyanStatusChange: (s: BingyanStatusResponse) => void;
  onOpenLab: () => void;
}

const WEEK_DAYS = [
  { key: 'mon', label: '一' },
  { key: 'tue', label: '二' },
  { key: 'wed', label: '三' },
  { key: 'thu', label: '四' },
  { key: 'fri', label: '五' },
  { key: 'sat', label: '六' },
  { key: 'sun', label: '日' },
];

const PERIODS = [
  { key: 'am', label: '上午' },
  { key: 'pm', label: '下午' },
  { key: 'eve', label: '晚上' },
];

const COMMITMENTS = ['佛系体验', '适度认真', '认真投入', '冲奖爆肝'];
const SOCIALS = ['静音免聊', '偏I安静高效', '适度交流', '偏E活跃'];

const FIELD =
  'w-full h-9 rounded-lg border border-line bg-surface px-3 text-[13px] text-ink focus:outline-none focus:border-ink';
const LABEL = 'block text-[12px] text-ink-2 mb-1';

const REVEAL_KEY = 'matchust.reveal_hustoday_avatar';

// 浏览器禁用本地存储时 localStorage 访问会抛错，这里降级为仅本次会话生效
const readReveal = () => {
  try {
    return localStorage.getItem(REVEAL_KEY) !== '0';
  } catch {
    return true;
  }
};
const writeReveal = (next: boolean) => {
  try {
    localStorage.setItem(REVEAL_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
};

/** 「我的名片」：推荐偏好、空闲时段与冰岩账号同步。 */
export function ProfileDrawer({
  open,
  profile,
  profileLoading,
  profileError,
  onProfileChange,
  onRetryProfile,
  onClose,
  intent,
  onUpdateIntent,
  bingyanStatus,
  onBingyanStatusChange,
  onOpenLab,
}: ProfileDrawerProps) {
  const [editingIntro, setEditingIntro] = useState(false);
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [draftQuery, setDraftQuery] = useState(intent.raw_query);
  const [campus, setCampus] = useState<CampusZone>(intent.campus);
  const [commitment, setCommitment] = useState(intent.commitment_level);
  const [social, setSocial] = useState(intent.social_style);
  const [slotDraft, setSlotDraft] = useState<string[] | null>(null);
  const slots = slotDraft ?? intent.free_slots;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [apiKey, setApiKey] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectErr, setConnectErr] = useState<string | null>(null);

  const [revealAvatar, setRevealAvatar] = useState(readReveal);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const hustodayAvatar =
    typeof bingyanStatus?.profile?.avatar === 'string' ? bingyanStatus.profile.avatar : null;

  const toggleSlot = (key: string) => {
    setSlotDraft((draft) => {
      const current = draft ?? intent.free_slots;
      return current.includes(key) ? current.filter((slot) => slot !== key) : [...current, key];
    });
  };

  const handleSavePreferences = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const query = draftQuery.trim();
      const tags = query === intent.raw_query ? intent
        : query ? await api.parseIntent(query, intent.scene)
        : { offer_tags: [], seek_tags: [], boundary_tags: [] };
      onUpdateIntent({
        ...intent,
        raw_query: query,
        offer_tags: tags.offer_tags,
        seek_tags: tags.seek_tags,
        boundary_tags: tags.boundary_tags,
        campus,
        commitment_level: commitment,
        social_style: social,
        free_slots: slots,
      }, slotDraft !== null);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConnectBingyan = async () => {
    if (!apiKey.trim()) return;
    setConnecting(true);
    setConnectErr(null);
    try {
      const res = await api.bingyanConnect(apiKey.trim());
      onBingyanStatusChange(res);
      if (res.connected) {
        if (res.schedule_synced) setSlotDraft(null);
        setApiKey('');
      } else if (res.error) {
        setConnectErr(res.error);
      }
    } catch (err) {
      setConnectErr(err instanceof Error ? err.message : String(err));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectBingyan = async () => {
    setConnecting(true);
    try {
      const res = await api.bingyanDisconnect();
      onBingyanStatusChange(res);
    } catch (err) {
      setConnectErr(err instanceof Error ? err.message : String(err));
    } finally {
      setConnecting(false);
    }
  };

  const toggleReveal = (next: boolean) => {
    setRevealAvatar(next);
    writeReveal(next);
  };

  if (open && profile && editingIntro) {
    return <IntroductionEditor profile={profile} onBack={() => setEditingIntro(false)}
      onDone={next => { onProfileChange(next); setEditingIntro(false); }} />;
  }
  if (open && editingAvatar) {
    return <AvatarEditor profile={profile} onChange={onProfileChange} onBack={() => setEditingAvatar(false)} />;
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="right"
      title="我的名片"
      subtitle={`${SCENE_LABEL[intent.scene]}的偏好保存在当前浏览器，校区和手动空档在四个场景间共用。`}
      footerClassName="sticky bottom-0 -mx-6 -mb-6 px-6 py-4 bg-surface border-t border-line"
      footer={
        <Button className="w-full" onClick={handleSavePreferences} disabled={saving}>
          {saving ? '更新推荐中…' : '保存并刷新推荐'}
        </Button>
      }
    >
      <div className="space-y-6">
        {/* 头像 */}
        <div className="flex items-center gap-3">
          <GeneratedAvatar seed="MY_HUST" portrait={profile?.avatar} size={48} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-medium text-ink" title={profile?.nickname}>
              {profile?.nickname ?? '访客名片'}
            </div>
            <div className="text-[12px] text-ink-3 mt-0.5">
              {campus.replace('公寓', '')} · {intent.major_group}
            </div>
          </div>
          <Button variant="secondary" size="sm" disabled={profileLoading}
            onClick={profileError ? onRetryProfile : () => setEditingAvatar(true)}>
            {profileLoading ? '读取中…' : profileError ? '重新读取名片' : profile ? '编辑头像' : '注册名片'}
          </Button>
        </div>

        {!profileLoading && !profileError && <DeviceLogin registered={!!profile} />}

        {profile && <IntroSummary profile={profile} edit={() => setEditingIntro(true)} />}

        {/* 情况描述 */}
        <div>
          <label className={LABEL} htmlFor="pf-query">
            用日常话说说你的情况与想找的同伴
          </label>
          <textarea
            id="pf-query"
            value={draftQuery}
            onChange={(e) => setDraftQuery(e.target.value)}
            rows={3}
            placeholder="例如：我是写后端的，想找个会前端和设计的队友一起参赛，偏安静高效…"
            className="w-full rounded-lg border border-line px-3 py-2 text-[14px] leading-relaxed text-ink focus:outline-none focus:border-ink"
          />
        </div>

        {/* 校区与风格 */}
        <div className="space-y-3">
          <div>
            <label className={LABEL} htmlFor="pf-campus">
              常驻校区
            </label>
            <select
              id="pf-campus"
              value={campus}
              onChange={(e) => setCampus(e.target.value as CampusZone)}
              className={FIELD}
            >
              {CAMPUSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL} htmlFor="pf-commitment">
                投入节奏
              </label>
              <select
                id="pf-commitment"
                value={commitment}
                onChange={(e) => setCommitment(e.target.value)}
                className={FIELD}
              >
                {COMMITMENTS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="pf-social">
                相处习惯
              </label>
              <select id="pf-social" value={social} onChange={(e) => setSocial(e.target.value)} className={FIELD}>
                {SOCIALS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 空闲时段 */}
        <div className="pt-4 border-t border-line-soft">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[13px] font-medium text-ink">方便约的时段</span>
            <span className="text-[12px] text-ink-3">只用于匹配共同空档，不公开课表</span>
          </div>

          <div className="mt-2.5 grid grid-cols-8 gap-1 text-center select-none">
            <div />
            {WEEK_DAYS.map((d) => (
              <div key={d.key} className="text-[11px] text-ink-3 py-1">
                {d.label}
              </div>
            ))}
            {PERIODS.map((p) => (
              <div key={p.key} className="contents">
                <div className="text-[11px] text-ink-3 flex items-center justify-center">{p.label}</div>
                {WEEK_DAYS.map((d) => {
                  const key = `${d.key}_${p.key}`;
                  const active = slots.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleSlot(key)}
                      aria-pressed={active}
                      aria-label={`${d.label}${p.label}`}
                      className={`h-7 rounded-md text-[11px] transition-colors ${
                        active ? 'bg-brand text-white font-medium' : 'bg-fill text-ink-3 hover:bg-line'
                      }`}
                    >
                      {active ? '空' : ''}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* 冰岩账号 */}
        <div className="pt-4 border-t border-line-soft space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink">冰岩开放平台账号同步</span>
            <a
              href="https://open.bingyan.net/keys"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[12px] text-brand hover:underline"
            >
              获取凭据
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {!profile ? (
            <p className="text-[13px] text-ink-2">注册名片后可单独同步你的课表和冰岩账号。</p>
          ) : bingyanStatus?.connected ? (
            <div className="p-3.5 rounded-xl bg-brand-soft space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[12px] text-brand font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  已直连冰岩开放平台
                </div>
                <button
                  onClick={handleDisconnectBingyan}
                  disabled={connecting}
                  className="text-[12px] text-ink-2 hover:text-ink shrink-0"
                >
                  断开
                </button>
              </div>
              <div className="text-[12px] text-[#2A5E4E] leading-relaxed">
                {bingyanStatus.schedule_synced && `空窗时段 ${bingyanStatus.free_slots.length} 个 · `}
                已修课程 {bingyanStatus.completed_courses_count} 门 ·
                实时羽球 {bingyanStatus.live_badminton_count} 场 · 1037wiki {bingyanStatus.live_wiki_count} 份
              </div>
              <p className="text-[12px] leading-relaxed text-ink-2">{bingyanStatus.free_slots_note}</p>

              {hustodayAvatar && !avatarFailed && (
                <label className="pt-2 border-t border-brand/15 flex items-center justify-between gap-3 cursor-pointer">
                  <span className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={hustodayAvatar}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-8 h-8 rounded-full object-cover shrink-0 bg-surface"
                    />
                    <span className="text-[12px] text-[#2A5E4E] leading-snug">
                      成局后互看 Hustoday 头像（当前只记录偏好）
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={revealAvatar}
                    onChange={(e) => toggleReveal(e.target.checked)}
                    className="accent-[#156A54] w-4 h-4 shrink-0"
                  />
                </label>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="粘贴 open.bingyan.net API Key"
                  aria-label="冰岩开放平台 API Key"
                  className="flex-1 h-9 rounded-lg border border-line px-3 text-[13px] text-ink focus:outline-none focus:border-ink"
                />
                <Button variant="secondary" size="sm" onClick={handleConnectBingyan} disabled={connecting || !apiKey.trim()}>
                  {connecting ? '同步中' : '同步'}
                </Button>
              </div>
              {connectErr && <p className="text-[12px] text-danger break-all">{connectErr}</p>}
              <p className="text-[12px] text-ink-3 leading-relaxed">
                密钥仅在服务内存中使用，断开或重启后需要重新连接。同步后可在发帖时选择公开哪些空档。
              </p>
            </div>
          )}
        </div>

        {saveError && <p className="text-[12px] text-danger break-all">保存失败：{saveError}</p>}

        <button
          onClick={onOpenLab}
          className="text-[13px] text-ink-2 hover:text-ink underline underline-offset-4"
        >
          算法评测
        </button>
      </div>
    </Modal>
  );
}

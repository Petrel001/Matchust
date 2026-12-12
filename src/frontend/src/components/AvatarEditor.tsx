import { useState } from 'react';
import { Check } from 'lucide-react';
import { api, API_BASE } from '../api';
import { avatarSpec, type AvatarOptions } from '../lib/avatar';
import type { MemberProfile } from '../types';
import { IntroductionEditor } from './IntroductionEditor';
import { GeneratedAvatar } from './GeneratedAvatar';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

const PRESETS = [
  { name: '青松', hairStyle: 1, collar: 2, glasses: 1, bg: '#D5E0CF', top: '#2E4A44' },
  { name: '晴蓝', hairStyle: 2, collar: 0, glasses: 0, bg: '#D6DBE6', top: '#33476A' },
  { name: '秋栗', hairStyle: 7, collar: 3, glasses: 0, bg: '#E9DCC8', top: '#7B4B3A' },
  { name: '莓果', hairStyle: 4, collar: 1, glasses: 2, bg: '#EBD2C9', top: '#6D3E4B' },
  { name: '海盐', hairStyle: 6, collar: 1, glasses: 0, bg: '#CFE0E0', top: '#474C59' },
  { name: '麦穗', hairStyle: 5, collar: 4, glasses: 0, bg: '#E7E0C4', top: '#966A34' },
];
const HAIR = ['寸头', '侧分短发', '齐刘海短发', '中分长发', '丸子头', '高马尾', '毛线帽', '蓬松卷发'];
const COLLARS = ['圆领', '连帽卫衣', '衬衫领', '高领', 'V 领'];
const GLASSES = ['无眼镜', '圆框', '方框'];
const TABS = ['预制头像', '自由换装', '上传照片'] as const;
type Tab = typeof TABS[number];

async function squarePhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error('请选择 8 MB 以内的 JPG、PNG 或 WebP 图片');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx || !side) throw new Error('无法读取图片');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    const photo = canvas.toDataURL('image/webp', 0.86);
    if (!photo.startsWith('data:image/webp;base64,')) throw new Error('当前浏览器无法转换 WebP 头像');
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function StyleSelect({ label, value, items, onChange }: {
  label: string; value: number; items: string[]; onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 text-[13px] text-ink-2">
      {label}
      <select className="h-9 w-3/5 rounded-lg border border-line px-2 text-ink" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {items.map((item, i) => <option key={item} value={i}>{item}</option>)}
      </select>
    </label>
  );
}

export function AvatarEditor({ profile, onChange, onBack }: {
  profile: MemberProfile | null; onChange: (profile: MemberProfile) => void; onBack: () => void;
}) {
  const [introducing, setIntroducing] = useState(false);
  const [nickname, setNickname] = useState('');
  const [tab, setTab] = useState<Tab>(profile?.avatar.photo_url ? '上传照片' : '预制头像');
  const [options, setOptions] = useState<AvatarOptions>(profile?.avatar.options ?? {});
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seed = profile?.avatar.seed ?? 'MY_HUST';
  const spec = avatarSpec(seed, options);
  const previewPhoto = photo ?? (profile?.avatar.photo_url ? `${API_BASE}${profile.avatar.photo_url}` : null);
  const update = (next: AvatarOptions) => setOptions((current) => ({ ...current, ...next }));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (!profile) {
        const registered = await api.registerProfile(nickname.trim());
        setIntroducing(true);
        onChange(registered);
      } else {
        onChange(await api.saveAvatar(tab === '上传照片' ? 'photo' : 'portrait', options,
          tab === '上传照片' && photo ? photo.split(',')[1] : null));
        onBack();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败，请重试');
    } finally {
      setBusy(false);
    }
  }

  if (profile && introducing) {
    return <IntroductionEditor onboarding profile={profile} onBack={() => setIntroducing(false)}
      onDone={updated => { onChange(updated); setIntroducing(false); }} />;
  }

  return (
    <Modal open variant="right" title={profile ? '编辑头像' : '注册名片'} onClose={() => { if (!busy) onBack(); }}
      subtitle={profile ? '保存后，你发布的需求和相关约定都会显示这个头像。' : '填写昵称后，可以介绍自己、了解协作风格，再选一张头像。'}
      footer={<>
        <Button variant="ghost" disabled={busy} onClick={onBack}>{profile ? '返回名片' : '取消'}</Button>
        <Button type="submit" form="avatar-editor" disabled={busy || (!profile && !nickname.trim()) || (tab === '上传照片' && !previewPhoto)}>
          {busy ? '处理中…' : profile ? '保存头像' : '注册并完善名片'}
        </Button>
      </>}>
      <form id="avatar-editor" onSubmit={(event) => { event.preventDefault(); if (!busy) void submit(); }}>
        {!profile ? (
          <label className="grid gap-2 text-[13px] text-ink-2">昵称
            <input required maxLength={32} autoComplete="nickname" className="h-10 rounded-lg border border-line px-3 text-ink"
              value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </label>
        ) : (
          <fieldset disabled={busy} className="min-w-0 space-y-5">
            <div className="flex items-center gap-4 rounded-xl bg-canvas p-4">
              {tab === '上传照片' && previewPhoto
                ? <img src={previewPhoto} alt="头像预览" className="size-24 rounded-full object-cover" />
                : <GeneratedAvatar seed={seed} options={options} size={96} label="头像预览" />}
              <span className="min-w-0 truncate font-medium text-ink">{profile.nickname}</span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-fill p-1">
              {TABS.map((item) => <button type="button" key={item} aria-pressed={item === tab} onClick={() => { setTab(item); setError(null); }}
                className={`h-9 rounded-md text-[13px] ${item === tab ? 'bg-surface font-medium text-ink shadow-sm' : 'text-ink-2'}`}>{item}</button>)}
            </div>
            {tab === '预制头像' && (
              <div className="grid grid-cols-3 gap-2">
                {PRESETS.map(({ name, ...preset }) => {
                  const selected = spec.hairStyle === preset.hairStyle && spec.collar === preset.collar && spec.glasses === preset.glasses
                    && spec.bg === preset.bg && spec.top === preset.top;
                  return <button key={name} type="button" aria-pressed={selected} onClick={() => setOptions(preset)}
                    className={`flex flex-col items-center gap-2 rounded-xl border py-3 text-[12px] ${selected ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-2'}`}>
                    <GeneratedAvatar seed={seed} options={preset} size={48} />{name}
                  </button>;
                })}
              </div>
            )}
            {tab === '自由换装' && (
              <div className="space-y-3">
                <StyleSelect label="发型" value={spec.hairStyle} items={HAIR} onChange={(hairStyle) => update({ hairStyle })} />
                <StyleSelect label="衣领" value={spec.collar} items={COLLARS} onChange={(collar) => update({ collar })} />
                <StyleSelect label="眼镜" value={spec.glasses} items={GLASSES} onChange={(glasses) => update({ glasses })} />
                {(['top', 'bg'] as const).map((field) => (
                  <fieldset key={field}>
                    <legend className="pb-1 text-[13px] text-ink-2">{field === 'top' ? '上衣颜色' : '背景颜色'}</legend>
                    <div className="flex flex-wrap gap-2">
                      {PRESETS.map((preset) => <button key={preset.name} type="button" aria-label={preset.name} aria-pressed={spec[field] === preset[field]}
                        className="grid size-8 place-items-center rounded-full border border-line" style={{ backgroundColor: preset[field] }}
                        onClick={() => update({ [field]: preset[field] })}>
                        {spec[field] === preset[field] && <Check className={`size-4 ${field === 'top' ? 'text-white' : 'text-ink'}`} />}
                      </button>)}
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
            {tab === '上传照片' && (
              <label className="grid gap-2 text-[13px] text-ink-2">
                选择照片（JPG、PNG 或 WebP，最大 8 MB，居中裁切）
                <input type="file" accept="image/jpeg,image/png,image/webp" className="w-full rounded-lg border border-line p-2"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setBusy(true); setError(null);
                    try { setPhoto(await squarePhoto(file)); }
                    catch (err) { setError(err instanceof Error ? err.message : '读图失败'); }
                    finally { setBusy(false); }
                  }} />
              </label>
            )}
          </fieldset>
        )}
        {error && <p role="alert" className="mt-3 break-words text-[13px] text-danger">{error}</p>}
      </form>
    </Modal>
  );
}

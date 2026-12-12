import { useState } from 'react';
import { Clock, MapPin } from 'lucide-react';
import { api } from '../api';
import { SCENE_LABEL, SCENE_THEME } from '../constants/scenes';
import type { ContractTicket } from '../types';
import { GeneratedAvatar } from './GeneratedAvatar';
import { SceneImage } from './SceneImage';
import { Button } from './ui/Button';

export function InvitationPanel({ ticket, onUpdate }: {
  ticket: ContractTicket;
  onUpdate: (ticket: ContractTicket) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const incoming = ticket.direction === 'incoming';
  const pending = ticket.status === 'pending';
  const theme = SCENE_THEME[ticket.scene];
  async function decide(action: 'accept' | 'decline' | 'withdraw') {
    setBusy(true);
    try {
      onUpdate(await api.decideInvite(ticket.id, action));
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败，请重试');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm lg:col-span-8">
      <div className="relative isolate px-5 py-7 sm:px-7" style={{ background: theme.tint, color: theme.accent }}>
        <SceneImage scene={ticket.scene} sizes="380px" className="absolute inset-y-0 right-0 -z-10 h-full w-[58%] object-cover object-right [mask-image:linear-gradient(90deg,transparent,black)]" />
        <p className="text-xs font-medium">{SCENE_LABEL[ticket.scene]} · {incoming ? '收到的邀请' : '发出的邀请'}</p>
        <h2 className="mt-2 text-xl font-semibold">{pending ? incoming ? '要一起参加吗？' : '等待对方回复' : ticket.status === 'declined' ? '邀请已婉拒' : '邀请已撤回'}</h2>
      </div>
      <div className="space-y-5 p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <GeneratedAvatar seed={ticket.partner_alias} portrait={ticket.partner_avatar} size={48} />
          <div className="min-w-0">
            <h3 className="break-all font-semibold">{ticket.partner_alias}</h3>
            <p className="mt-1 text-xs text-ink-2">{ticket.partner_major} · {ticket.partner_campus}</p>
          </div>
        </div>
        {ticket.post_headline && <div className="break-words text-sm leading-6">
          <p className="mb-1 text-xs text-ink-2">{incoming ? '你发布的需求' : '对方发布的需求'}</p>
          {ticket.post_headline}
        </div>}
        <blockquote className="whitespace-pre-wrap break-words rounded-xl bg-canvas p-4 text-sm leading-7">
          <span className="block text-xs text-ink-2">{incoming ? '对方的留言' : '你的留言'}</span>
          {ticket.messages[0]?.content}
        </blockquote>
        <div className="grid gap-3 text-sm">
          <p className="flex gap-2"><Clock className="size-4 shrink-0 text-brand" />{ticket.slot_label}</p>
          <p className="flex gap-2"><MapPin className="size-4 shrink-0 text-brand" />{ticket.location}</p>
        </div>
        {pending && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          <span className="mr-auto text-xs text-ink-2">接受后开启聊天和碰面暗号</span>
          {incoming ? <>
            <Button disabled={busy} variant="secondary" onClick={() => decide('decline')}>婉拒</Button>
            <Button disabled={busy} onClick={() => decide('accept')}>接受邀请</Button>
          </> : <Button disabled={busy} variant="secondary" onClick={() => decide('withdraw')}>撤回邀请</Button>}
        </div>}
        {pending && error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </section>
  );
}

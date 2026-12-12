import { useState } from 'react';
import { Bell, MessagesSquare, Users } from 'lucide-react';
import { community } from '../api';
import type { Notice } from '../types';
import type { useInbox } from '../lib/useInbox';
import { Modal } from './ui/Modal';

export function NoticeCenter({ live, onVisit }: {
  live: ReturnType<typeof useInbox>;
  onVisit: (notice: Notice) => void;
}) {
  const { inbox, connected, toast } = live;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  async function read(notice?: Notice) {
    setError(false);
    try { await community.read(inbox.revision, notice); }
    catch { setError(true); return; }
    if (notice) { setOpen(false); onVisit(notice); }
  }
  return <>
    <button aria-label="消息通知" onClick={() => setOpen(true)} className="relative grid size-8 place-items-center rounded-full hover:bg-fill">
      <Bell className="size-[18px]" />
      {inbox.unread > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-brand px-1 text-[11px] text-white">{inbox.unread > 99 ? '99+' : inbox.unread}</span>}
    </button>
    {toast && !open && <button role="status" className="fixed inset-x-4 top-[68px] z-40 mx-auto max-w-sm truncate rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-lg" onClick={() => setOpen(true)}>{toast}</button>}
    <Modal open={open} onClose={() => setOpen(false)} title="消息通知" variant="right">
      <div className="flex justify-between text-xs text-ink-2">
        <span>{connected ? '实时接收中' : '正在连接'} · 最近 40 条</span>
        <button disabled={!inbox.unread} className="text-brand disabled:text-ink-3" onClick={() => read()}>全部已读</button>
      </div>
      {error && <p role="alert">更新失败，请重试</p>}
      {!inbox.items.length && <p className="py-12 text-center text-sm text-ink-2">新的入队申请、约定和消息会出现在这里。</p>}
      {inbox.items.map(item => {
        const Icon = item.kind === 'team' ? Users : MessagesSquare;
        return <button key={item.id} onClick={() => read(item)} className="flex w-full items-center gap-3 border-b border-line py-4 text-left hover:bg-canvas">
          <Icon className="size-5 shrink-0 text-brand" />
          <span className="min-w-0 flex-1 break-words text-sm">{item.title}<span className="mt-1 block text-xs text-ink-2">{new Date(item.created * 1000).toLocaleString('zh-CN')}</span></span>
          {!!item.unread && <span aria-label="未读" className="size-2 shrink-0 rounded-full bg-brand" />}
        </button>;
      })}
    </Modal>
  </>;
}

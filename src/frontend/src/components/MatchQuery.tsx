import { useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../api';
import { isSampleQuery } from '../lib/preferences';
import type { UserIntent } from '../types';

const prompts = {
  team: '例如，我会写小程序，想找做服务器接口的同学',
  study: '例如，想找人互改雅思作文，周五图书馆见',
  badminton: '例如，刚学羽毛球，想找人带我练高远球',
  casual: '例如，周末去美术馆看展，有人一起吗？',
};

function clarify(intent: UserIntent): [string, string[]] | null {
  if (intent.scene === 'team') {
    if (!intent.offer_tags.length && !/我(?:会|负责|能|做)|擅长/.test(intent.raw_query)) return ['你想负责什么？', ['我做前端', '我做后端', '我做设计', '我负责产品', '我做算法']];
    if (!intent.seek_tags.length && !/找|需要|缺|希望有人/.test(intent.raw_query)) return ['想找哪种队友？', ['找前端', '找后端', '找设计', '找产品', '找算法']];
  }
  if (intent.raw_query.length > 12 || intent.offer_tags.length) return null;
  if (intent.scene === 'study') return ['想怎么学？', ['静音自习', '互相监督', '一起讨论']];
  if (intent.scene === 'badminton') return ['想怎么运动？', ['新手入门', '高阶竞技', '夜跑打卡']];
  if (intent.scene === 'casual') return ['想一起做什么？', ['拼饭', '散步', '看电影']];
  return null;
}

export function MatchQuery({ intent, engine, onApply }: {
  intent: UserIntent; engine?: string; onApply: (next: UserIntent) => void;
}) {
  const sample = isSampleQuery(intent);
  const [text, setText] = useState(sample ? '' : intent.raw_query);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const question = !sample && text && text === intent.raw_query ? clarify(intent) : null;
  async function match(query: string) {
    if (busy || !query) return;
    setError(false);
    setBusy(true);
    try {
      const parsed = await api.parseIntent(query, intent.scene);
      onApply({ ...intent, raw_query: query, offer_tags: parsed.offer_tags, seek_tags: parsed.seek_tags,
        boundary_tags: parsed.boundary_tags,
        commitment_level: parsed.commitment_level === '认真投入' && !sample ? intent.commitment_level : parsed.commitment_level,
        social_style: parsed.social_style === '适度交流' && !sample ? intent.social_style : parsed.social_style });
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <form onSubmit={e => { e.preventDefault(); void match(text.trim()); }} className="space-y-2">
    <div className="flex items-center gap-2 rounded-xl border border-line bg-surface p-1.5 pl-3 focus-within:border-brand">
      <Search className="size-4 shrink-0 text-ink-3" />
      <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" aria-label="一句话找搭子" placeholder={prompts[intent.scene]}
        maxLength={500} disabled={busy} value={text} onChange={e => setText(e.target.value)} />
      <button className="shrink-0 rounded-lg bg-brand px-3 py-2 text-[13px] font-medium text-white disabled:opacity-50" disabled={!text.trim() || busy}>{busy ? '理解中…' : '匹配'}</button>
    </div>
    <div className="flex flex-wrap justify-between gap-x-2 text-xs text-ink-2">
      <span>{text !== (sample ? '' : intent.raw_query) ? '匹配后保存到本机' : sample ? '当前为示例偏好' : '已保存到本机偏好'} · 不会发布到广场</span>
      <span>{engine}</span>
    </div>
    {question && <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
      <span>{question[0]}（可选）</span>{question[1].map(answer => <button type="button" key={answer} disabled={busy}
        className="rounded-lg bg-brand-soft px-2.5 py-1.5 text-brand" onClick={() => match(`${text}，${answer}`)}>{answer}</button>)}
    </div>}
    {error && <p role="alert" className="text-xs text-danger">需求解析失败，请重试。</p>}
  </form>;
}

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Plus, RefreshCw, Send, Users } from 'lucide-react';
import { community } from '../api';
import type { Team, TeamMessage } from '../types';
import { TeamPlanner } from './TeamPlanner';
import { SceneImage } from './SceneImage';
import { GeneratedAvatar } from './GeneratedAvatar';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

const field = 'mt-1 w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink';
const joined = (team: Team) => team.roster.filter(person => person.status === 'joined');
const failure = (err: unknown) => err instanceof Error ? err.message : '操作失败，请重试';

interface Props {
  slots: string[];
  member?: string;
  revision: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onLogin: () => void;
}

export function TeamsView({ slots, member, revision, selected, onSelect, onLogin }: Props) {
  const [teams, setTeams] = useState<Team[]>();
  const [mine, setMine] = useState(false);
  const [creating, setCreating] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = () => setReload(n => n + 1);
  useEffect(() => {
    const controller = new AbortController();
    community.teams(controller.signal).then(data => {
      if (!controller.signal.aborted) { setTeams(data); setError(''); }
    }).catch(err => { if (!controller.signal.aborted) setError(failure(err)); });
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 30000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [member, revision, reload]);

  const list = teams?.filter(t => !mine || t.mine) ?? [];
  const team = teams?.find(t => t.id === selected) ?? list[0];
  async function create(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      const result = await community.create({ ...data, capacity: Number(data.capacity) });
      setCreating(false);
      onSelect(result.id);
      refresh();
    } catch (e) { setError(failure(e)); }
    finally { setBusy(false); }
  }

  return <div className="mx-auto max-w-5xl px-4 pb-10 pt-6 sm:px-6 md:pt-8">
    <header className="mb-6 flex items-center justify-between gap-3">
      <div><h1 className="text-[23px] font-semibold md:text-[28px]">多人组队</h1>
        <p className="mt-1 text-[13px] text-ink-2">{teams ? `${teams.filter(t => !t.closed && joined(t).length < t.capacity).length} 支队伍正在招募` : '寻找比赛队友'}</p>
      </div>
      <Button onClick={() => member ? setCreating(true) : onLogin()}><Plus className="size-4" />创建队伍</Button>
    </header>
    {!creating && error && <p role="alert" className="mb-4 text-sm text-danger">{error} <button onClick={refresh}>重试</button></p>}
    <div className="grid items-start gap-5 md:grid-cols-[minmax(210px,1fr)_minmax(0,2.2fr)]">
      <aside className="min-w-0">
        <div className="mb-3 flex items-center gap-1">
          {['全部队伍','我的队伍'].map((label, i) => <button key={label} aria-pressed={mine === !!i}
            onClick={() => { setMine(!!i); onSelect(null); }}
            className={`rounded-lg px-3 py-2 text-[13px] ${mine === !!i ? 'bg-brand text-white' : 'text-ink-2 hover:bg-fill'}`}>{label}</button>)}
          <button onClick={refresh} aria-label="刷新队伍" className="ml-auto p-2 text-ink-2"><RefreshCw className="size-4" /></button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 md:flex-col">
          {list.map(t => <button key={t.id} onClick={() => onSelect(t.id)} aria-pressed={t.id === team?.id}
            className={`w-52 shrink-0 rounded-xl border p-3.5 text-left md:w-full ${t.id === team?.id ? 'border-brand/50 bg-brand-soft' : 'border-line bg-surface hover:border-brand/40'}`}>
            <span className="flex items-center gap-2"><span className="flex-1 truncate text-sm font-semibold">{t.title}</span><ChevronRight className="size-4 text-ink-3" /></span>
            <span className="mt-2 flex items-center gap-2 text-xs text-ink-2"><Users className="size-3.5" />{joined(t).length}/{t.capacity}
              <span className="ml-auto">{t.captain === member ? '我是队长' : t.mine === 'invited' ? '待接受邀请' : t.mine === 'pending' ? '申请中' : t.mine ? '已加入' : joined(t).length === t.capacity ? '已满员' : '招募中'}</span>
            </span>
          </button>)}
        </div>
      </aside>
      {team ? <TeamDetail slots={slots} key={team.id} team={team} member={member} onLogin={onLogin} refresh={refresh} version={`${revision}-${reload}`} />
      : teams && <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <SceneImage scene="team" sizes="560px" className="h-40 w-full object-cover object-[center_55%]" />
        <div className="p-7"><h2 className="text-lg font-semibold">{mine ? '还没有加入队伍' : '创建第一支队伍'}</h2>
          <p className="mt-2 text-sm text-ink-2">写下比赛目标、你负责的部分和还缺的角色。队员通过审核后就能一起讨论。</p>
          <Button className="mt-5" onClick={() => member ? setCreating(true) : onLogin()}>{member ? '发起招募' : '登录或注册名片'}</Button>
        </div>
      </section>}
    </div>
    <Modal open={creating} onClose={() => { if (!busy) { setCreating(false); setError(''); } }} title="创建队伍" subtitle="队伍介绍、成员昵称和分工会公开。申请说明仅队长和申请人可见，入队后成为公开分工。">
      <form className="space-y-4 text-[13px] text-ink-2" onSubmit={e => { e.preventDefault(); void create(e.currentTarget); }}>
        <label className="block">队伍名称<input required name="title" maxLength={40} className={field} placeholder="例如，光谷校园地图队" /></label>
        <label className="block">目标和招募要求<textarea required name="description" maxLength={500} rows={4} className={field} placeholder="参加什么比赛？还缺哪些角色？每周投入多久？" /></label>
        <div className="flex gap-3"><label className="min-w-0 flex-1">我的分工<input name="role" required maxLength={40} className={field} placeholder="例如，后端开发" /></label>
          <label className="w-28">含队长人数<input name="capacity" type="number" required min={2} max={12} defaultValue={3} className={field} /></label></div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full">发布招募</Button>
      </form>
    </Modal>
  </div>;
}

function TeamDetail({ slots, team, member, refresh, onLogin, version }: Pick<Props, 'slots' | 'member' | 'onLogin'> & {
  team: Team; refresh: () => void; version: string;
}) {
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const captain = member === team.captain;
  const members = joined(team);
  const pending = team.roster.filter(r => r.status === 'pending');
  const seats = team.capacity - members.length;
  const recruiting = !team.closed && seats > 0;
  async function act(path: string, data = {}) {
    setBusy(true); setError('');
    try { await community.update(team.id, path, data); setLeaving(false); setRole(''); }
    catch (e) { setError(failure(e)); }
    finally { refresh(); setBusy(false); }
  }
  return <section className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
    <div className="relative isolate bg-[#E4E8F0] px-5 py-7 text-[#33476A] sm:px-6">
      <SceneImage scene="team" sizes="400px" className="absolute inset-y-0 right-0 -z-10 h-full w-[54%] object-cover object-right [mask-image:linear-gradient(to_right,transparent,black)]" />
      <div className="text-xs font-medium">{team.closed ? '已暂停招募' : seats ? `还需 ${seats} 人` : '已满员'} · {members.length}/{team.capacity} 人</div>
      <h2 className="mt-2 max-w-[70%] break-all text-xl font-semibold">{team.title}</h2>
    </div>
    <div className="space-y-5 p-5 text-sm sm:p-6">
      <p className="whitespace-pre-wrap break-words leading-6">{team.description}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {members.map(person => <div key={person.member} className="flex min-w-0 items-center gap-3">
          <GeneratedAvatar seed={person.member} portrait={person.avatar} size={38} />
          <div className="min-w-0"><p className="truncate font-semibold">{person.nickname}{person.member === team.captain && <span className="ml-2 text-xs text-brand">队长</span>}</p>
            <p className="break-words text-xs text-ink-2">{person.role}</p></div>
        </div>)}
      </div>
      {captain && <div className="space-y-3 border-t border-line pt-4">
        <div className="flex items-center justify-between"><h3 className="font-medium">待审核 · {pending.length}</h3>
          <button disabled={busy} className="text-xs text-brand" onClick={() => act(`recruiting/${team.closed ? 'open' : 'pause'}`)}>{team.closed ? '恢复招募' : '暂停招募'}</button></div>
        {team.roster.filter(r => r.status === 'invited').map(p => <div key={p.member} className="flex items-center gap-2 text-xs text-ink-2">
          <span className="min-w-0 flex-1 break-all">已邀请 {p.nickname} · {p.role}</span>
          <button disabled={busy} onClick={() => act(`cancel/${p.member}`)}>撤回邀请</button>
        </div>)}
        {pending.map(p => <div key={p.member} className="flex items-center gap-2 rounded-lg bg-canvas p-3">
          <div className="min-w-0 flex-1 break-all">{p.nickname}<p className="text-xs text-ink-2">{p.role}</p></div>
          <Button size="sm" disabled={busy} variant="ghost" onClick={() => act(`applications/${p.member}/reject`)}>婉拒</Button>
          <Button size="sm" disabled={!recruiting || busy} onClick={() => act(`applications/${p.member}/approve`)}><Check className="size-4" />同意</Button>
        </div>)}
      </div>}
      {team.mine === 'invited' && <div className="space-y-3 rounded-xl bg-brand-soft p-4">
        <p>队长邀请你负责「{team.roster.find(r => r.member === member)?.role}」。加入后公开昵称和分工。</p>
        <Button size="sm" disabled={busy || !recruiting} onClick={() => act('accept')}>接受入队邀请</Button>
        <Button size="sm" disabled={busy} variant="ghost" onClick={() => act('leave')}>婉拒邀请</Button>
      </div>}
      {!captain && team.mine !== 'invited' && (team.mine ? <div className="flex items-center justify-between gap-2 text-xs text-ink-2">
        <span>{team.mine === 'pending' ? '等待队长审核' : leaving ? '退出后将无法查看群聊' : '你已加入这支队伍'}</span>
        <button className="shrink-0 hover:underline" disabled={busy} onClick={() => team.mine === 'joined' && !leaving ? setLeaving(true) : act('leave')}>
          {team.mine === 'pending' ? '撤回申请' : leaving ? '确认退出' : '退出队伍'}
        </button>{leaving && <button onClick={() => setLeaving(false)}>取消</button>}
      </div> : recruiting && (member ? <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); void act('apply', {role}); }}>
        <label className="min-w-0 flex-1 text-xs text-ink-2">申请分工（入队后公开）<input maxLength={40} className={field} value={role} placeholder="你擅长什么？" onChange={e => setRole(e.target.value)} /></label>
        <Button disabled={busy || !role.trim()} type="submit">申请加入</Button>
      </form> : <Button onClick={onLogin}>登录后申请</Button>))}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {team.mine === 'joined' && <TeamPlanner id={team.id} slots={slots} size={members.length} recruiting={recruiting} refresh={refresh} version={version} />}
      {team.mine === 'joined' && <TeamChat team={team.id} member={member} version={version} />}
    </div>
  </section>;
}

function TeamChat({ team, member, version }: { team: string; member?: string; version: string }) {
  const [messages, setMessages] = useState<TeamMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    community.messages(team, controller.signal).then(setMessages).catch(e => {
      if (!controller.signal.aborted) setError(failure(e));
    });
    return () => controller.abort();
  }, [team, version, sending]);
  const last = messages.at(-1)?.id;
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [last]);
  async function send() {
    setSending(true); setError('');
    try { await community.update(team, 'messages', { content: draft.trim() }); setDraft(''); }
    catch (e) { setError(failure(e)); }
    finally { setSending(false); }
  }
  return <div className="border-t border-line pt-4">
    <h3 className="font-semibold">队内讨论 <span className="ml-2 text-xs font-normal text-ink-2">仅队员可见 · 最近 100 条</span></h3>
    <div role="log" ref={log} className="my-3 max-h-64 space-y-3 overflow-y-auto">
      {!messages.length && <p className="py-3 text-center text-xs text-ink-2">先和队友打个招呼，约个时间讨论分工吧。</p>}
      {messages.map(m => <div key={m.id} className={`flex flex-col ${m.member === member ? 'items-end' : 'items-start'}`}>
        <span className="mb-1 text-xs text-ink-2">{m.nickname} · {new Date(m.created*1000).toLocaleTimeString('zh-CN', {hour:'2-digit', minute:'2-digit'})}</span>
        <p className={`max-w-[88%] break-words rounded-xl px-3 py-2 ${m.member === member ? 'bg-brand text-white' : 'bg-fill'}`}>{m.content}</p>
      </div>)}
    </div>
    <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
      <input aria-label="队内消息" disabled={sending} maxLength={1000} className={field} placeholder="给队友发消息" value={draft} onChange={e => setDraft(e.target.value)} />
      <Button type="submit" disabled={sending || !draft.trim()} aria-label="发送群消息"><Send className="size-4" /></Button>
    </form>
    {error && <p role="alert" className="text-danger">{error}</p>}
  </div>;
}

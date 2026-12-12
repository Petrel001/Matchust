import { useEffect, useState } from 'react';
import { CalendarDays, UserRoundPlus } from 'lucide-react';
import { community } from '../api';
import { slotLabel } from '../lib/format';
import type { TeamPlan } from '../types';
import { Button } from './ui/Button';

const toggle = (list: string[], key: string) => list.includes(key) ? list.filter(x => x !== key) : [...list, key];
const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const label = 'flex items-center gap-2 font-semibold';
const link = 'text-xs font-medium text-brand hover:underline disabled:opacity-50';

export function TeamPlanner({ id, version, size, recruiting, slots, refresh }: {
  id: string; version: string; size: number; recruiting: boolean; slots: string[]; refresh: () => void;
}) {
  const [plan, setPlan] = useState<TeamPlan>();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    community.plan(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setPlan(data);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [id, version]);

  async function act(path: string, body: object) {
    setBusy(true);
    setError('');
    try {
      await community.update(id, path, body);
      if (path === 'votes') setDraft(null);
    } catch (err) { setError(err instanceof Error ? err.message : '请重试'); }
    finally { setBusy(false); refresh(); }
  }
  if (!plan) return <p className="text-xs text-ink-2">{error || '正在获取队伍计划…'}</p>;
  const { goals, current, choices, picks, common, meeting, submitted, mine, options } = plan;
  const gaps = goals?.filter(role => !current?.includes(role));
  const counts = new Map(options.map(o => [o.slot, o.count]));
  return <fieldset disabled={busy} className="min-w-0 space-y-5">
    {goals && recruiting && <div className="space-y-3 border-t border-line pt-4">
      <h3 className={label}><UserRoundPlus className="size-4 text-brand" />智能补位</h3>
      <p className="text-xs leading-5 text-ink-2">选择项目需要的分工，已覆盖的角色会自动扣除。候选来自已注册同学的公开组队帖。</p>
      <div className="flex flex-wrap gap-2">{choices?.map(role => <button key={role} aria-pressed={goals.includes(role)}
        className="rounded-lg border border-line px-2.5 py-1.5 text-xs aria-pressed:border-brand/40 aria-pressed:bg-brand-soft aria-pressed:text-brand"
        onClick={() => act('goals', {goals: toggle(goals, role)})}>{role}{current?.includes(role) && ' ✓'}</button>)}</div>
      {!!gaps?.length && <p className="text-xs text-ink-2">待补 · {gaps.join('、')}</p>}
      {!!gaps?.length && !picks?.length && <p className="rounded-lg bg-canvas p-3 text-xs text-ink-2">暂无对应人选。可邀请同学在「发需求」中填写能提供的技能。</p>}
      {picks?.map(p => <div className="space-y-2 rounded-xl bg-canvas p-3" key={p.post}>
        <div className="flex items-center gap-2"><strong className="truncate">{p.alias}</strong><span className="shrink-0 text-xs text-brand">{p.role} · {p.score} 分</span>
          <button className={`${link} ml-auto shrink-0`} onClick={() => act(`invite/${p.post}`, {role: p.role})}>邀请入队</button></div>
        <p className="break-all text-[13px]">{p.headline}</p>
        <p className="text-xs leading-5 text-ink-2">{p.reciprocal === null ? '对方需求待确认' : `现有分工满足对方 ${p.reciprocal}% 的需求`} · {p.time === null ? '时间待确认' : p.time ? '与全队有共同空档' : '公开时间不重合'}</p>
      </div>)}
    </div>}
    <div className="space-y-3 border-t border-line pt-4">
      <h3 className={label}><CalendarDays className="size-4 text-brand" />每周共同空档<span className="text-xs font-normal text-ink-2">{submitted}/{size} 已投票</span>
        {!draft && <button className={`${link} ml-auto`} onClick={() => setDraft(mine ?? [])}>{mine ? '修改投票' : '参与投票'}</button>}</h3>
      {meeting && <div className="rounded-lg bg-brand-soft p-3 text-brand">例会 · {slotLabel(meeting)}
        {goals && <button className={`${link} float-right`} onClick={() => act('meeting', {slot:null})}>取消例会</button>}
        {!common.includes(meeting) && <p className="mt-1 text-xs">当前时间已无法覆盖全员，请重新确认。</p>}</div>}
      <p className="text-xs leading-5 text-ink-2">{common.length ? `全员可参加 · ${common.map(slotLabel).join('、')}` : submitted < size ? '等待全员投票后计算交集。' : '没有全员共同空档，可参考得票最多的时段协商改期。'}</p>
      {!draft && <div className="flex flex-wrap gap-2">{(common.length ? common : options.slice(0, 3).map(o => o.slot)).map(slot =>
        <div className="rounded-lg bg-fill px-3 py-2 text-xs" key={slot}>{slotLabel(slot)} · {counts.get(slot)}/{size}
          {goals && common.includes(slot) && meeting !== slot && <button className={`${link} ml-2`} onClick={() => act('meeting', {slot})}>{meeting ? '改到这里' : '定为例会'}</button>}
        </div>)}</div>}
      {draft && <div className="space-y-3 rounded-xl bg-canvas p-3">
        <p className="text-xs leading-5 text-ink-2">选择每周能参加的时段。队员能看到各时段总票数，小队中可能据此推断个人时间。留空提交表示本周无空档。</p>
        <div className="grid grid-cols-[auto_repeat(7,minmax(0,1fr))] items-center gap-1 text-center text-xs">
          <span />{[...'一二三四五六日'].map(day => <span key={day}>{day}</span>)}
          {['am','pm','eve'].map((part,i) => <div key={part} className="contents"><span>{'早午晚'[i]}</span>
            {days.map(day => { const key = `${day}_${part}`; return <button key={key} aria-label={slotLabel(key)} aria-pressed={draft.includes(key)}
              className="h-8 rounded-md border border-line bg-surface text-ink-2 aria-pressed:bg-brand aria-pressed:text-white" onClick={() => setDraft(toggle(draft, key))}>{draft.includes(key) ? '✓' : '·'}</button>; })}
          </div>)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={() => act('votes', {slots:draft})}>提交投票</Button>
          {!!slots.length && <button className={link} onClick={() => setDraft([...slots])}>填入我的空档</button>}
          {mine && <button className={link} onClick={() => act('votes', {slots:null})}>撤回投票</button>}
          <button className="text-xs text-ink-2" onClick={() => setDraft(null)}>取消</button>
        </div>
      </div>}
    </div>
    {error && <p role="alert" className="text-xs text-danger">{error}</p>}
  </fieldset>;
}

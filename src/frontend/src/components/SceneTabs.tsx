import { BookOpen, ChevronRight, Coffee, Medal, SlidersHorizontal, Trophy } from 'lucide-react';
import { SCENES } from '../constants/scenes';
import type { SceneType, UserIntent } from '../types';

const icons = { team: Trophy, badminton: Medal, study: BookOpen, casual: Coffee };
const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const periods = ['am', 'pm', 'eve'];

export function SceneTabs({ intent, onChange, onEdit }: {
  intent: UserIntent;
  onChange: (scene: SceneType) => void;
  onEdit: () => void;
}) {
  return (
    <aside className="md:sticky md:top-24">
      <div role="tablist" aria-label="场景" className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-surface p-1 md:grid-cols-1 md:gap-1.5 md:rounded-none md:border-0 md:bg-transparent md:p-0">
        {SCENES.map(({ id, label }) => {
          const Icon = icons[id];
          const selected = intent.scene === id;
          return (
            <button key={id} role="tab" aria-selected={selected} onClick={() => onChange(id)}
              className={`flex h-9 items-center justify-center gap-3 rounded-lg text-[13px] transition-colors md:h-12 md:justify-start md:px-4 md:text-[15px] ${selected ? 'bg-brand font-medium text-white' : 'text-ink-2 hover:bg-fill hover:text-ink'}`}>
              <Icon className="hidden size-[18px] md:block" strokeWidth={1.7} />
              {label}
              {selected && <ChevronRight className="ml-auto hidden size-4 md:block" />}
            </button>
          );
        })}
      </div>
      <button onClick={onEdit} className="group mt-7 hidden w-full border-t border-line px-2 pt-6 text-left md:block">
        <span className="flex items-center justify-between text-sm font-semibold">我的空档 <SlidersHorizontal className="size-4 text-ink-2 group-hover:text-brand" /></span>
        <span className="mt-1 block text-xs text-ink-2">{intent.campus.replace('公寓', '')}</span>
        <span aria-hidden="true" className="mt-4 grid grid-cols-[18px_repeat(7,1fr)] items-center gap-1 text-center text-[11px] text-ink-2">
          <span />{[...'一二三四五六日'].map(day => <span key={day}>{day}</span>)}
          {periods.map((period, i) => <span key={period} className="contents">
            <span>{['早','午','晚'][i]}</span>
            {days.map(day => <span key={day} className={`h-4 rounded-[4px] ${intent.free_slots.includes(`${day}_${period}`) ? 'bg-brand/75' : 'bg-line'}`} />)}
          </span>)}
        </span>
        <span className="mt-3 block text-xs text-ink-2 group-hover:text-brand">已选 {intent.free_slots.length} 个时段 · 点击调整</span>
      </button>
    </aside>
  );
}

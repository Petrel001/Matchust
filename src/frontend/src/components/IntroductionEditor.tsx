import { useState } from 'react';
import { ArrowRight, Check, LockKeyhole, Sprout } from 'lucide-react';
import { api } from '../api';
import type { Introduction, MemberProfile } from '../types';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

const axes = [
  ['交流', 'E', '边聊边想', 'I', '想好再说'],
  ['探索', 'S', '从实例出发', 'N', '先看可能性'],
  ['决策', 'T', '先看依据', 'F', '先听感受'],
  ['节奏', 'J', '提前规划', 'P', '灵活调整'],
];
const questions = [
  ['第一次和队友见面，你更愿意怎么开始？', '先开口，聊聊各自的想法', '先听一圈，整理好再分享'],
  ['项目突然卡住了，你习惯怎么理清思路？', '拉个小讨论，边说边梳理', '先独自写下思路，再同步'],
  ['要做一款校园应用，你想先做哪件事？', '观察同学现在怎么解决问题', '想象未来最理想的使用场景'],
  ['队友介绍一个新方案，你更想先听什么？', '具体怎么做，有什么例子', '核心想法和可以拓展的方向'],
  ['两个方案各有支持者，你想先问什么？', '哪个更符合目标和资源限制', '大家最在意的是什么'],
  ['队友的演示出了问题，你会先怎么做？', '和对方一起定位出错的环节', '先让对方缓口气，听听感受'],
  ['距离答辩还有一周，你希望如何推进？', '先排好每天的交付节点', '先定大目标，按进展调整'],
  ['准备约一次小组自习，你更喜欢哪种方式？', '提前定好时间和地点', '当天看大家的状态再约'],
];
const types = ['INTJ','INTP','ENTJ','ENTP','INFJ','INFP','ENFJ','ENFP','ISTJ','ISFJ','ESTJ','ESFJ','ISTP','ISFP','ESTP','ESFP'];
const field = 'mt-2 block w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-normal leading-6 text-ink focus:border-brand focus:outline-none';
const initial: Introduction = { bio: '', seeking: '', boundaries: '', answers: '--------', mbti: '', use_intro: false, share_intro: false, use_style: false };

function dimensions(answers: string) {
  return axes.map(([name, left, a, right, b], i) => {
    const pair = answers.slice(2*i, 2*i+2);
    const score = [...pair].reduce((sum, item) => sum + (item === '1' ? 1 : item === '2' ? -1 : 0), 0);
    if (pair.includes('-')) return { name, letter: '·', label: '待补充' };
    return { name, letter: score > 0 ? left : score < 0 ? right : 'X', label: score > 0 ? a : score < 0 ? b : '视情况调整' };
  });
}

export function IntroSummary({ profile, edit }: { profile: MemberProfile; edit: () => void }) {
  const intro = profile.introduction ?? initial;
  const done = !intro.answers.includes('-');
  return <button className="w-full rounded-xl border border-line p-4 text-left text-sm" onClick={edit}>
    <span className="flex items-center gap-2 font-semibold"><Sprout className="size-4 text-brand" />自我介绍与协作偏好
      <span className="ml-auto text-xs font-medium text-brand">{intro.bio || done ? '编辑' : '去完善'} →</span></span>
    <span className="mt-2 line-clamp-2 break-words text-[13px] text-ink-2">{intro.bio || '写写做过的事，再用 8 道校园情境题了解自己的协作方式。'}</span>
    {done && <span className="mt-2 block text-xs text-brand">{dimensions(intro.answers).map(d => d.label).join(' · ')}</span>}
  </button>;
}

export function IntroductionEditor({ profile, onboarding, onDone, onBack }: {
  profile: MemberProfile; onboarding?: boolean; onDone: (p: MemberProfile) => void; onBack: () => void;
}) {
  const [draft, setDraft] = useState(profile.introduction ?? initial);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = (change: Partial<Introduction>) => setDraft(d => ({ ...d, ...change }));
  const question = questions[step-1];
  const summary = step === 9;
  const result = dimensions(draft.answers);
  const answered = draft.answers.replaceAll('-', '').length;
  const setAnswer = (value: string) => update({ answers: draft.answers.slice(0,step-1) + value + draft.answers.slice(step) });
  async function save() {
    setBusy(true); setError('');
    try { onDone(await api.saveIntroduction(draft)); }
    catch (err) { setError(err instanceof Error ? err.message : '保存失败，请重试'); }
    finally { setBusy(false); }
  }
  return <Modal key={step} open variant="right" onClose={() => { if (!busy) onBack(); }}
    title={!step ? '介绍一下自己' : summary ? '我的协作画像' : '校园协作小测'}
    subtitle={!step ? `${profile.nickname}，让未来的搭档了解你。内容可以随时修改。` : summary ? '结果只描述本次选择，X 表示偏好灵活。' : '选择更像你平时做法的一项，没有标准答案。'}
    footerClassName="sticky bottom-0 -mx-6 -mb-6 border-t border-line bg-surface px-6 py-3"
    footer={<>
      <Button variant="ghost" disabled={busy} onClick={() => step ? setStep(step-1) : onBack()}>{step ? '上一步' : onboarding ? '稍后填写' : '取消'}</Button>
      {summary ? <Button disabled={busy} onClick={save}>{busy ? '保存中…' : onboarding ? '保存并选头像' : '保存名片'}</Button>
        : <Button onClick={() => setStep(step+1)}>{step === 0 ? '开始 8 道小测' : step === 8 ? '查看结果' : '下一题'}<ArrowRight className="size-4" /></Button>}
    </>}>
    {!step ? <div className="space-y-5 text-sm">
      <label className="block font-medium">我的经历和擅长的事<textarea className={field} rows={4} maxLength={360} value={draft.bio} onChange={e => update({bio:e.target.value})} placeholder="例如，我给社团做过报名小程序，也喜欢给校园短片配音。" />
        <span className="mt-1 block text-right text-xs font-normal text-ink-3">{draft.bio.length} / 360</span></label>
      <label className="block font-medium">希望遇见什么样的队友？<textarea rows={2} className={field} maxLength={160} value={draft.seeking} onChange={e => update({seeking:e.target.value})} placeholder="例如，想找会做服务端接口、愿意一起打磨作品的同学。" /></label>
      <label className="block font-medium">我的合作边界 · 仅自己可见<textarea rows={2} className={field} maxLength={120} value={draft.boundaries} onChange={e => update({boundaries:e.target.value})} placeholder="例如，晚上十一点后不讨论项目。" /></label>
      <label className="block font-medium">已知的 MBTI · 选填<select className={field} value={draft.mbti} onChange={e => update({mbti:e.target.value})}><option value="">暂不填写</option>{types.map(t => <option key={t}>{t}</option>)}</select></label>
      <p className="text-xs leading-5 text-ink-2">小测借鉴 MBTI 的四个维度，只供自我了解，未经标准化心理测评验证。自填类型仅本人可见，不影响排序。</p>
      <button className="text-[13px] font-medium text-brand" onClick={() => setStep(9)}>{answered ? '查看已有结果与设置' : '跳过小测，设置可见范围'}</button>
    </div> : summary ? <div className="space-y-5 text-sm">
      {answered > 0 && <div className="rounded-2xl bg-brand-soft p-4">
        <div className="flex items-center justify-between"><strong className="text-2xl tracking-[.12em] text-brand">{result.map(d => d.letter).join('')}</strong><span className="text-xs text-ink-2">已答 {answered}/8</span></div>
        <div className="mt-4 grid grid-cols-2 gap-2">{result.map(d => <div key={d.name} className="rounded-xl bg-surface p-3"><div className="mb-1 text-xs text-ink-2">{d.name}</div>{d.label}</div>)}</div>
        {answered === 8 && <p className="mt-3 text-[13px] leading-6 text-ink-2">第一次碰面，可以试试{result[0].letter === 'I' ? '先把想法写下来，轮流分享' : result[0].letter === 'E' ? '用五分钟自由讨论来热身' : '先约定口头交流还是文字同步'}，{result[3].letter === 'J' ? '结束前定好下一次交付时间' : result[3].letter === 'P' ? '给中途调整方案留一点余地' : '一起商量合适的跟进频率'}。</p>}
        <button className="mt-3 text-xs text-brand" onClick={() => setStep(1)}>重新答题</button>
        <button className="ml-4 mt-3 text-xs text-ink-2" onClick={() => update({answers:initial.answers,use_style:false})}>清除答案</button>
      </div>}
      <button className="block w-full break-words rounded-xl border border-line p-4 text-left" onClick={() => setStep(0)}><span className="float-right ml-2 text-xs text-brand">修改</span><strong>自我介绍</strong><p className="mt-2 whitespace-pre-wrap text-ink-2">{draft.bio || '暂未填写'}</p></button>
      <h3 className="flex items-center gap-2 font-semibold"><LockKeyhole className="size-4 text-brand" />由你决定怎么使用</h3>
      {([['use_intro','为我补充组队需求','缺少分工或需求时，用介绍和期望补充我的推荐。'],['share_intro','公开我的经历','所有人可在我过去和今后的广场帖、推荐卡上看到第一栏内容，并用于组队匹配。'],['use_style','参考协作偏好','双方开启时，依据已答题目的偏好轻微调整排序，幅度不超过 4%。']] as const).map(([key,title,note]) =>
        <label key={key} className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand" checked={draft[key]} onChange={e => update({[key]:e.target.checked})} />
          <span>{title}<span className="mt-1 block text-xs leading-5 text-ink-2">{note}</span></span></label>)}
      <p className="text-xs leading-5 text-ink-2">保存后同步到已登录设备。原始答案、期望、合作边界和 MBTI 不对外展示。</p>
      <button className="text-xs text-ink-2 underline" onClick={() => { setDraft(initial); setStep(0); }}>清空本页所有资料，保存后生效</button>
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div> : <div>
      <div className="flex items-center justify-between text-xs text-ink-2"><span>{axes[Math.floor((step-1)/2)][0]}偏好</span><span>{step} / 8</span></div>
      <div className="my-3 flex gap-1">{questions.map((q,i) => <span key={q[0]} className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-brand' : 'bg-fill'}`} />)}</div>
      <h3 className="mb-6 mt-9 text-xl font-semibold leading-8">{question[0]}</h3>
      {[question[1], question[2], '看情况，两种都可以'].map((label,i) => {
        const value = ['1','2','0'][i];
        const selected = draft.answers[step-1] === value;
        return <button key={label} aria-pressed={selected} onClick={() => setAnswer(value)} className="mb-3 flex w-full items-center gap-3 rounded-xl border border-line p-4 text-left text-sm aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:text-brand">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-fill text-xs">{selected ? <Check className="size-4" /> : 'ABC'[i]}</span>{label}</button>;
      })}
      <button className="mt-3 text-xs text-ink-2" onClick={() => { setAnswer('-'); setStep(step+1); }}>跳过这题</button>
    </div>}
  </Modal>;
}

import { useState } from 'react';
import { X } from 'lucide-react';
import { GeneratedAvatar } from '../components/GeneratedAvatar';
import { RecommendationCard } from '../components/RecommendationCard';
import { SCENES } from '../constants/scenes';
import type { MatchRecommendation, SceneType } from '../types';
import { SAMPLE_INTENT, SAMPLE_REC } from './sample';

function SceneTabs({ scene, onChange }: { scene: SceneType; onChange: (s: SceneType) => void }) {
  return (
    <div role="tablist" aria-label="场景" className="inline-flex p-1 rounded-lg bg-white border border-[#E5E6EB]">
      {SCENES.map((s) => (
        <button
          key={s.id}
          role="tab"
          aria-selected={scene === s.id}
          onClick={() => onChange(s.id)}
          className={`h-8 px-3 rounded-md text-[13px] whitespace-nowrap transition-colors ${
            scene === s.id ? 'bg-[#F2F3F5] text-[#1F2329] font-medium' : 'text-[#646A73] hover:text-[#1F2329]'
          }`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

function Feed({
  onInvite,
  onSkip,
}: {
  onInvite: (rec: MatchRecommendation) => void;
  onSkip: () => void;
}) {
  const [scene, setScene] = useState<SceneType>('team');
  return (
    <>
      <SceneTabs scene={scene} onChange={setScene} />
      <div className="mt-6 flex items-baseline justify-between">
        <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-[#1F2329]">今日推荐</h1>
        <button className="text-[13px] text-[#646A73] hover:text-[#1F2329] transition-colors">
          调整偏好
        </button>
      </div>
      <p className="mt-1 text-[13px] text-[#646A73]">
        根据你的技能、空档和相处偏好，找到 5 位可能合拍的同学
      </p>
      <div className="mt-4">
        <RecommendationCard rec={SAMPLE_REC} intent={SAMPLE_INTENT} index={0} total={5} onInvite={onInvite} onSkip={onSkip} />
      </div>
    </>
  );
}

function InviteDialog({ rec, onClose }: { rec: MatchRecommendation; onClose: () => void }) {
  const [note, setNote] = useState(
    '你好，我这边做后端和模型，看到你在找后端开发。周四下午我也没课，方便在梧桐语聊 15 分钟对齐一下想法吗？',
  );
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/30 flex items-end sm:items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl border border-[#E5E6EB] shadow-lg w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="invite-title" className="text-[16px] font-semibold text-[#1F2329]">
              发起约定
            </h2>
            <p className="text-[13px] text-[#646A73] mt-0.5">
              与 {rec.candidate.alias} · {rec.recommended_slot_label} · {rec.midpoint_location.split('（')[0]}
            </p>
          </div>
          <button onClick={onClose} aria-label="关闭" className="p-1 rounded-md text-[#8F959E] hover:bg-[#F2F3F5]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-[12px] text-[#646A73] mb-1.5">开场招呼（可修改）</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-[#E5E6EB] px-3 py-2 text-[14px] leading-relaxed text-[#1F2329] focus:outline-none focus:border-[#1F2329]"
          />
        </div>

        <p className="text-[12px] text-[#8F959E] leading-relaxed">
          只生成本次的行程卡，不需要交换微信；活动结束后双方评价即归档。
        </p>

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="h-9 px-4 rounded-lg text-[14px] text-[#646A73] hover:bg-[#F2F3F5] transition-colors"
          >
            取消
          </button>
          <button
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-[#1F2329] hover:bg-[#2B2F36] text-white text-[14px] font-medium transition-colors"
          >
            发送并生成行程卡
          </button>
        </div>
      </div>
    </div>
  );
}

export function CardPreview() {
  const [inviting, setInviting] = useState<MatchRecommendation | null>(null);
  const noop = () => {};

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#1F2329]">
      {/* 桌面宽度 */}
      <header className="h-14 bg-white border-b border-[#E5E6EB]">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="text-[16px] font-semibold">Matchust</span>
            <nav className="flex items-center gap-1 text-[14px]">
              <span className="px-3 py-1.5 rounded-lg bg-[#F2F3F5] font-medium">今日推荐</span>
              <span className="px-3 py-1.5 text-[#646A73]">搭子广场</span>
              <span className="px-3 py-1.5 text-[#646A73]">我的约定</span>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="h-8 px-3.5 inline-flex items-center rounded-lg bg-[#1F2329] text-white text-[13px] font-medium">
              发需求
            </span>
            <GeneratedAvatar seed="MY_HUST" size={32} />
          </div>
        </div>
      </header>

      <main className="max-w-[640px] mx-auto px-4 sm:px-6 pt-6 pb-16">
        <Feed onInvite={setInviting} onSkip={noop} />
      </main>

      {/* 375px 手机宽度 */}
      <div className="border-t border-[#E5E6EB] py-10">
        <div className="w-[375px] mx-auto border border-[#E5E6EB] rounded-2xl bg-[#F7F8FA] overflow-hidden">
          <div className="h-12 px-4 bg-white border-b border-[#E5E6EB] flex items-center justify-between">
            <span className="text-[15px] font-semibold">Matchust</span>
            <GeneratedAvatar seed="MY_HUST" size={28} />
          </div>
          <div className="px-4 py-5">
            <Feed onInvite={setInviting} onSkip={noop} />
          </div>
        </div>
      </div>

      {inviting && <InviteDialog rec={inviting} onClose={() => setInviting(null)} />}
    </div>
  );
}

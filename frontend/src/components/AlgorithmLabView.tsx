import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { api } from '../api';
import type { ComparePairResponse, PlazaSimResponse, SceneType } from '../types';

interface TrapPreset {
  id: string;
  label: string;
  note: string;
  scene: SceneType;
  a_offer: string[];
  a_seek: string[];
  a_boundary: string[];
  a_commitment: string;
  a_social: string;
  b_offer: string[];
  b_seek: string[];
  b_boundary: string[];
  b_commitment: string;
  b_social: string;
}

const PRESETS: TrapPreset[] = [
  {
    id: 'comp-win',
    label: '异质互补：后端寻设计 vs 设计寻后端',
    note: '验证对称向量漏召回问题',
    scene: 'team',
    a_offer: ['后端开发', 'Python', 'AI模型与算力'],
    a_seek: ['UI设计', '前端React', 'Figma'],
    a_boundary: ['冲奖目标对齐', '异步高效', '准时不鸽'],
    a_commitment: '冲奖爆肝',
    a_social: '偏I安静高效',
    b_offer: ['UI设计', 'Figma', '前端React'],
    b_seek: ['后端开发', 'AI模型', 'Python'],
    b_boundary: ['冲奖爆肝', '拒绝拖延', '事完即散'],
    b_commitment: '冲奖爆肝',
    b_social: '偏I安静高效',
  },
  {
    id: 'role-clash',
    label: '角色重叠：纯后端 vs 纯后端',
    note: '验证字面高相似误推问题',
    scene: 'team',
    a_offer: ['后端开发', 'Python', 'Go语言', '数据库'],
    a_seek: ['UI设计', '前端React', 'Figma'],
    a_boundary: ['冲奖爆肝', '异步高效'],
    a_commitment: '冲奖爆肝',
    a_social: '偏I安静高效',
    b_offer: ['后端开发', 'Python', 'Go语言', '数据库'],
    b_seek: ['UI设计', '前端React', 'Figma'],
    b_boundary: ['冲奖爆肝', '异步高效'],
    b_commitment: '冲奖爆肝',
    b_social: '偏I安静高效',
  },
  {
    id: 'bm-gap',
    label: '水平断层：羽球新手 vs 竞技高阶',
    note: '验证单向意愿不对等拦截',
    scene: 'badminton',
    a_offer: ['羽毛球新手', '养生出汗'],
    a_seek: ['羽毛球新手', '脾气好不嫌弃'],
    a_boundary: ['事完即散', 'AA制'],
    a_commitment: '适度认真',
    a_social: '偏I安静高效',
    b_offer: ['羽球高阶竞技', '暴汗对抗', '双打轮转'],
    b_seek: ['羽球高阶竞技', '中羽4级以上'],
    b_boundary: ['严肃竞技', '不接新手'],
    b_commitment: '冲奖爆肝',
    b_social: '偏I安静高效',
  },
  {
    id: 'study-clash',
    label: '边界冲突：静音自习 vs 讨论型自习',
    note: '验证相处习惯摩擦识别',
    scene: 'study',
    a_offer: ['信号与系统', '静音自习', '准时到馆'],
    a_seek: ['静音自习', '不闲聊', '互相监督'],
    a_boundary: ['静音免聊', '事完即散'],
    a_commitment: '认真投入',
    a_social: '静音免聊',
    b_offer: ['信号与系统', '边学边聊', '互相讲题'],
    b_seek: ['边学边聊', '偏E活跃', '休息喝奶茶'],
    b_boundary: ['偏E活跃', '随时讨论'],
    b_commitment: '适度认真',
    b_social: '偏E活跃',
  },
];

export const AlgorithmLabView: React.FC = () => {
  const [selectedId, setSelectedId] = useState(PRESETS[0].id);
  const [pairRes, setPairRes] = useState<ComparePairResponse | null>(null);
  const [numStudents, setNumStudents] = useState(60);
  const [popularRatio, setPopularRatio] = useState(0.15);
  const [seed, setSeed] = useState(1037);
  const [simRes, setSimRes] = useState<PlazaSimResponse | null>(null);

  const runPair = async (p: TrapPreset) => {
    setSelectedId(p.id);
    const res = await api.comparePair({
      scene: p.scene,
      a_offer: p.a_offer,
      a_seek: p.a_seek,
      a_boundary: p.a_boundary,
      a_commitment: p.a_commitment,
      a_social: p.a_social,
      b_offer: p.b_offer,
      b_seek: p.b_seek,
      b_boundary: p.b_boundary,
      b_commitment: p.b_commitment,
      b_social: p.b_social,
    });
    setPairRes(res);
  };

  const runSim = async (n = numStudents, pop = popularRatio, s = seed) => {
    const res = await api.simulatePlaza(n, pop, s);
    setSimRes(res);
  };

  useEffect(() => {
    runPair(PRESETS[0]);
    runSim(60, 0.15, 1037);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const active = PRESETS.find((p) => p.id === selectedId) || PRESETS[0];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-20 space-y-10">
      <div>
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#141517]">
          双向配对模型与公平分配评测
        </h1>
        <p className="text-[13.5px] text-[#7A7F87] mt-1">
          面向评审展示底层互惠交叉编码小模型（Reciprocal Cross-Encoder）与纳什社会福利（NSW）去拥堵匹配效果。
        </p>
      </div>

      {/* Benchmark 1 */}
      <section className="bg-white rounded-[24px] border border-[#E8E6E0] p-6 sm:p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[#141517]">
            1. 非对称供需交叉编码 vs 传统双塔余弦相似度
          </h2>
          {pairRes && (
            <span className="text-[12px] font-mono text-[#8A8F98]">
              单对推理耗时 {pairRes.slm_latency_ms} ms
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {PRESETS.map((p) => {
            const isSel = p.id === selectedId;
            return (
              <button
                key={p.id}
                onClick={() => runPair(p)}
                className={`p-3.5 rounded-2xl border text-left transition-colors ${
                  isSel
                    ? 'border-[#141517] bg-[#FAF9F6]'
                    : 'border-[#EAE8E1] hover:border-[#CFCBC2] bg-white'
                }`}
              >
                <div className="text-[13px] font-semibold text-[#141517] leading-snug">
                  {p.label}
                </div>
                <div className="text-[11.5px] text-[#8A8F98] mt-1">{p.note}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px] py-4 border-y border-[#F0EDE6]">
          <div className="space-y-1">
            <div className="font-semibold text-[#141517]">样本 A（{active.a_commitment} · {active.a_social}）</div>
            <div className="text-[#5F6368]">擅长：{active.a_offer.join(' / ')}</div>
            <div className="text-[#156A54]">寻找：{active.a_seek.join(' / ')}</div>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-[#141517]">样本 B（{active.b_commitment} · {active.b_social}）</div>
            <div className="text-[#5F6368]">擅长：{active.b_offer.join(' / ')}</div>
            <div className="text-[#156A54]">寻找：{active.b_seek.join(' / ')}</div>
          </div>
        </div>

        {pairRes && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="space-y-2">
              <div className="text-[12px] text-[#8A8F98]">传统向量余弦相似度 cos(A, B)</div>
              <div className="flex items-baseline gap-3">
                <span className="text-[32px] font-bold tabular-nums text-[#5F6368]">
                  {Math.round(pairRes.baseline_cosine * 100)}%
                </span>
                <span className="text-[12.5px] text-[#8A8F98]">{pairRes.baseline_verdict}</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#EFECE6] overflow-hidden">
                <div
                  className="h-full bg-[#9AA0A6] rounded-full transition-all"
                  style={{ width: `${Math.round(pairRes.baseline_cosine * 100)}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] text-[#8A8F98]">
                Matchust 双向互惠模型（P(A→B)={Math.round(pairRes.slm_a_to_b * 100)}% · P(B→A)=
                {Math.round(pairRes.slm_b_to_a * 100)}% · 节奏={Math.round(pairRes.slm_harmony * 100)}%）
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-[32px] font-bold tabular-nums text-[#141517]">
                  {Math.round(pairRes.slm_overall * 100)}%
                </span>
                <span className="text-[12.5px] font-medium text-[#156A54]">
                  {pairRes.slm_verdict}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#EFECE6] overflow-hidden">
                <div
                  className="h-full bg-[#156A54] rounded-full transition-all"
                  style={{ width: `${Math.round(pairRes.slm_overall * 100)}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Benchmark 2 */}
      <section className="bg-white rounded-[24px] border border-[#E8E6E0] p-6 sm:p-7 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[#141517]">
              2. 组队广场全局仿真：传统单邀锁死 vs 纳什公平分配（NSW）
            </h2>
            <p className="text-[12.5px] text-[#8A8F98] mt-0.5">
              模拟黑客松组队广场中稀缺前端/设计角色引发的队头阻塞与落单现象。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="text-[12.5px] text-[#5F6368] flex items-center gap-2">
              <span>人数 {numStudents}</span>
              <input
                type="range"
                min={20}
                max={160}
                step={20}
                value={numStudents}
                onChange={(e) => setNumStudents(Number(e.target.value))}
                className="w-24 accent-[#141517]"
              />
            </label>
            <label className="text-[12.5px] text-[#5F6368] flex items-center gap-2">
              <span>稀缺度 {Math.round(popularRatio * 100)}%</span>
              <input
                type="range"
                min={0.05}
                max={0.35}
                step={0.05}
                value={popularRatio}
                onChange={(e) => setPopularRatio(Number(e.target.value))}
                className="w-20 accent-[#141517]"
              />
            </label>
            <button
              onClick={() => {
                const next = seed + 1;
                setSeed(next);
                runSim(numStudents, popularRatio, next);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[12.5px] font-medium"
            >
              <Play className="w-3 h-3" />
              <span>重新采样仿真</span>
            </button>
          </div>
        </div>

        {simRes && (
          <div className="space-y-5">
            <p className="text-[13.5px] text-[#3C4043] bg-[#FAF9F6] border border-[#EAE8E1] rounded-2xl px-4 py-3 leading-relaxed">
              {simRes.improvement_summary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[
                { m: simRes.greedy_blocking, highlight: false },
                { m: simRes.matchust_nsw, highlight: true },
              ].map(({ m, highlight }) => (
                <div
                  key={m.strategy_name}
                  className={`rounded-2xl border p-5 space-y-4 ${
                    highlight ? 'border-[#141517] bg-[#FAF9F6]' : 'border-[#EAE8E1] bg-white'
                  }`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-[14px] font-semibold text-[#141517]">{m.strategy_name}</span>
                    <span className="text-[12px] font-mono text-[#8A8F98]">{m.compute_time_ms} ms</span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[12.5px]">
                      <span className="text-[#666B73]">全局成局率</span>
                      <span className="font-semibold text-[#141517] tabular-nums">
                        {(m.match_rate * 100).toFixed(1)}%（{m.matched_users}/{simRes.num_students}）
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EAE8E1] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          highlight ? 'bg-[#156A54]' : 'bg-[#9AA0A6]'
                        }`}
                        style={{ width: `${Math.round(m.match_rate * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                    <div>
                      <div className="text-[11px] text-[#8A8F98]">落单人数</div>
                      <div className="text-[18px] font-bold text-[#141517] tabular-nums">
                        {m.stranded_users}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#8A8F98]">邀请阻塞</div>
                      <div className="text-[18px] font-bold text-[#141517] tabular-nums">
                        {m.blocked_invites}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#8A8F98]">曝光 Gini</div>
                      <div className="text-[18px] font-bold text-[#141517] tabular-nums">
                        {m.exposure_gini.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#8A8F98]">平均质量</div>
                      <div className="text-[18px] font-bold text-[#141517] tabular-nums">
                        {Math.round(m.avg_pair_quality * 100)}%
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { Button } from './ui/Button';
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

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

const pairPayload = (p: TrapPreset) => ({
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

/** 「算法评测」：单对盲测与广场仿真，给评审看模型与 NSW 分配的效果。 */
export function AlgorithmLabView() {
  const [selectedId, setSelectedId] = useState(PRESETS[0].id);
  const [pairRes, setPairRes] = useState<ComparePairResponse | null>(null);
  const [numStudents, setNumStudents] = useState(60);
  const [popularRatio, setPopularRatio] = useState(0.15);
  const [seed, setSeed] = useState(1037);
  const [simRes, setSimRes] = useState<PlazaSimResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runPair = async (p: TrapPreset) => {
    setSelectedId(p.id);
    setError(null);
    try {
      setPairRes(await api.comparePair(pairPayload(p)));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const runSim = async (n = numStudents, pop = popularRatio, s = seed) => {
    setError(null);
    try {
      setSimRes(await api.simulatePlaza(n, pop, s));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  useEffect(() => {
    let alive = true;
    Promise.all([api.comparePair(pairPayload(PRESETS[0])), api.simulatePlaza(60, 0.15, 1037)])
      .then(([pair, sim]) => {
        if (!alive) return;
        setPairRes(pair);
        setSimRes(sim);
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err));
      });
    return () => {
      alive = false;
    };
  }, []);

  const active = PRESETS.find((p) => p.id === selectedId) || PRESETS[0];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-16 space-y-6">
      <div>
        <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-ink">双向匹配与分配评测</h1>
        <p className="text-[13px] text-ink-2 mt-1">
          用合成样本比较双向供需规则与余弦相似度，并模拟两种组队分配策略。
        </p>
      </div>

      {error && (
        <div className="bg-surface border border-line rounded-xl p-4 text-[13px] text-ink-2">
          评测请求失败：<span className="text-danger break-all">{error}</span>
        </div>
      )}

      {/* 单对盲测 */}
      <section className="bg-surface rounded-2xl border border-line p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-ink">双向供需规则与字符余弦相似度</h2>
          {pairRes && (
            <span className="text-[12px] font-mono text-ink-3">单对评分耗时 {pairRes.slm_latency_ms} ms</span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {PRESETS.map((p) => {
            const isSel = p.id === selectedId;
            return (
              <button
                key={p.id}
                onClick={() => runPair(p)}
                aria-pressed={isSel}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  isSel ? 'border-ink bg-canvas' : 'border-line hover:border-[#C9CDD4]'
                }`}
              >
                <div className="text-[13px] font-semibold text-ink leading-snug">{p.label}</div>
                <div className="text-[12px] text-ink-3 mt-1">{p.note}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px] py-4 border-y border-line-soft">
          <div className="space-y-1">
            <div className="font-semibold text-ink">
              样本 A（{active.a_commitment} · {active.a_social}）
            </div>
            <div className="text-ink-2">擅长：{active.a_offer.join(' / ')}</div>
            <div className="text-brand">寻找：{active.a_seek.join(' / ')}</div>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-ink">
              样本 B（{active.b_commitment} · {active.b_social}）
            </div>
            <div className="text-ink-2">擅长：{active.b_offer.join(' / ')}</div>
            <div className="text-brand">寻找：{active.b_seek.join(' / ')}</div>
          </div>
        </div>

        {pairRes && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="space-y-2">
              <div className="text-[12px] text-ink-3">传统向量余弦相似度 cos(A, B)</div>
              <div className="flex items-baseline gap-3">
                <span className="text-[28px] font-semibold tabular-nums text-ink-2">
                  {Math.round(pairRes.baseline_cosine * 100)}%
                </span>
                <span className="text-[12px] text-ink-3">{pairRes.baseline_verdict}</span>
              </div>
              <div className="h-1.5 rounded-full bg-line-soft overflow-hidden">
                <div
                  className="h-full bg-ink-3 rounded-full transition-all"
                  style={{ width: `${Math.round(pairRes.baseline_cosine * 100)}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] text-ink-3">
                Matchust 双向互惠评分（A→B={Math.round(pairRes.slm_a_to_b * 100)}% · B→A=
                {Math.round(pairRes.slm_b_to_a * 100)}% · 节奏={Math.round(pairRes.slm_harmony * 100)}%）
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-[28px] font-semibold tabular-nums text-ink">
                  {Math.round(pairRes.slm_overall * 100)}%
                </span>
                <span className="text-[12px] font-medium text-brand">{pairRes.slm_verdict}</span>
              </div>
              <div className="h-1.5 rounded-full bg-line-soft overflow-hidden">
                <div
                  className="h-full bg-brand rounded-full transition-all"
                  style={{ width: `${Math.round(pairRes.slm_overall * 100)}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 广场仿真 */}
      <section className="bg-surface rounded-2xl border border-line p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">
              组队广场仿真
            </h2>
            <p className="text-[13px] text-ink-2 mt-0.5">
              模拟组队广场里稀缺的前端 / 设计角色被扎堆邀请后造成的队头阻塞与落单。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="text-[13px] text-ink-2 flex items-center gap-2">
              <span className="whitespace-nowrap">人数 {numStudents}</span>
              <input
                type="range"
                min={20}
                max={160}
                step={20}
                value={numStudents}
                onChange={(e) => setNumStudents(Number(e.target.value))}
                className="w-24 accent-[#1F2329]"
              />
            </label>
            <label className="text-[13px] text-ink-2 flex items-center gap-2">
              <span className="whitespace-nowrap">稀缺度 {Math.round(popularRatio * 100)}%</span>
              <input
                type="range"
                min={0.05}
                max={0.35}
                step={0.05}
                value={popularRatio}
                onChange={(e) => setPopularRatio(Number(e.target.value))}
                className="w-20 accent-[#1F2329]"
              />
            </label>
            <Button
              size="sm"
              onClick={() => {
                const next = seed + 1;
                setSeed(next);
                runSim(numStudents, popularRatio, next);
              }}
            >
              <Play className="w-3 h-3" />
              重新采样仿真
            </Button>
          </div>
        </div>

        {simRes && (
          <div className="space-y-4">
            <p className="text-[13px] text-ink bg-canvas border border-line rounded-xl px-4 py-3 leading-relaxed">
              {simRes.improvement_summary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { m: simRes.greedy_blocking, highlight: false },
                { m: simRes.matchust_nsw, highlight: true },
              ].map(({ m, highlight }) => (
                <div
                  key={m.strategy_name}
                  className={`rounded-xl border p-4 space-y-4 ${highlight ? 'border-ink' : 'border-line'}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[14px] font-semibold text-ink">{m.strategy_name}</span>
                    <span className="text-[12px] font-mono text-ink-3">{m.compute_time_ms} ms</span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[13px]">
                      <span className="text-ink-2">全局成局率</span>
                      <span className="font-medium tabular-nums text-ink">
                        {(m.match_rate * 100).toFixed(1)}%（{m.matched_users}/{simRes.num_students}）
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-line-soft overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${highlight ? 'bg-brand' : 'bg-ink-3'}`}
                        style={{ width: `${Math.round(m.match_rate * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <div className="text-[11px] text-ink-3">落单人数</div>
                      <div className="text-[18px] font-semibold tabular-nums text-ink">{m.stranded_users}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-ink-3">邀请阻塞</div>
                      <div className="text-[18px] font-semibold tabular-nums text-ink">{m.blocked_invites}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-ink-3">平均质量</div>
                      <div className="text-[18px] font-semibold tabular-nums text-ink">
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
}

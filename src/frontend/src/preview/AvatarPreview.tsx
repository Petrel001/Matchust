import { GeneratedAvatar } from '../components/GeneratedAvatar';
import type { AvatarOptions } from '../lib/avatar';

const SEEDS = Array.from({ length: 48 }, (_, i) => `seed-${i}`);
const STYLES = ['寸头', '侧分短发', '齐刘海波波', '中分长发', '丸子头', '高马尾', '毛线帽', '蓬松卷发'];
const SIZES = [24, 28, 32, 40, 48, 64, 96, 128];

const style = (o: AvatarOptions) => o;

export function AvatarPreview() {
  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#1F2329] p-8 space-y-10">
      <section>
        <h2 className="text-[14px] font-semibold mb-4">48 个随机 seed · 64px</h2>
        <div className="flex flex-wrap gap-4">
          {SEEDS.map((s) => (
            <GeneratedAvatar key={s} seed={s} size={64} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-[14px] font-semibold mb-4">8 种发型 · 112px</h2>
        <div className="flex flex-wrap gap-6">
          {STYLES.map((name, i) => (
            <div key={name} className="flex flex-col items-center gap-2">
              <GeneratedAvatar seed={`style-${i}`} size={112} options={style({ hairStyle: i, glasses: 0 })} />
              <span className="text-[12px] text-[#646A73]">{name}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-[14px] font-semibold mb-4">尺寸梯度</h2>
        <div className="flex items-end gap-6">
          {SIZES.map((size) => (
            <div key={size} className="flex flex-col items-center gap-2">
              <GeneratedAvatar seed="size-a" size={size} />
              <span className="text-[12px] text-[#646A73]">{size}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-[14px] font-semibold mb-4">领口与眼镜变体 · 72px</h2>
        <div className="flex flex-wrap gap-5">
          {[0, 1, 2, 3, 4].map((c) => (
            <GeneratedAvatar key={`c${c}`} seed={`collar-${c}`} size={72} options={style({ collar: c, hairStyle: 1, glasses: 0 })} />
          ))}
          {[1, 2].map((g) => (
            <GeneratedAvatar key={`g${g}`} seed={`glasses-${g}`} size={72} options={style({ collar: 0, hairStyle: 2, glasses: g })} />
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-[14px] font-semibold mb-4">领口细节 · 140px（同一个人，只换领口）</h2>
        <div className="flex flex-wrap gap-6">
          {[0, 1, 2, 3, 4].map((c) => (
            <GeneratedAvatar
              key={`d${c}`}
              seed="detail"
              size={140}
              options={style({ collar: c, hairStyle: 1, glasses: 0, brows: true, blush: true })}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

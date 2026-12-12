import type { ReactNode } from 'react';
import { Users, LayoutGrid, Plus, Sparkles, Ticket, User } from 'lucide-react';
import { GeneratedAvatar } from './GeneratedAvatar';
import { Button } from './ui/Button';
import type { BingyanStatusResponse, MemberProfile } from '../types';

export type NavTab = 'curated' | 'plaza' | 'contracts' | 'teams' | 'lab';

interface NavbarProps {
  notices: ReactNode;
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  contractsCount: number;
  bingyanStatus: BingyanStatusResponse | null;
  profile: MemberProfile | null;
  onOpenProfileDrawer: () => void;
  onOpenPublishModal: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'curated', label: '今日推荐' },
  { id: 'plaza', label: '搭子广场' },
  { id: 'teams', label: '多人组队' },
  { id: 'contracts', label: '我的约定' },
];

export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="9.5" cy="12" r="6.5" fill="#1F2329" />
      <circle cx="14.5" cy="12" r="6.5" fill="#156A54" fillOpacity="0.88" />
    </svg>
  );
}

/** 顶部导航（桌面）+ 底部 Tab（移动端）。 */
export function Navbar({
  notices,
  activeTab,
  onChangeTab,
  contractsCount,
  bingyanStatus,
  profile,
  onOpenProfileDrawer,
  onOpenPublishModal,
}: NavbarProps) {
  const isConnected = Boolean(bingyanStatus?.connected);

  const mobileTabs = [
    { id: 'curated' as const, label: '推荐', icon: Sparkles, count: 0 },
    { id: 'plaza' as const, label: '广场', icon: LayoutGrid, count: 0 },
    { id: 'teams' as const, label: '组队', icon: Users, count: 0 },
    { id: 'contracts' as const, label: '约定', icon: Ticket, count: contractsCount },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-line">
        <div className="max-w-5xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 lg:gap-6">
            <button
              onClick={() => onChangeTab('curated')}
              className="flex items-center gap-2 rounded-md"
              aria-label="Matchust 首页"
            >
              <BrandMark />
              <span className="text-[16px] font-semibold tracking-[-0.01em] text-ink">Matchust</span>
            </button>

            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onChangeTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`h-8 px-2 lg:px-3 rounded-lg text-[14px] inline-flex items-center gap-1.5 transition-colors ${
                      active ? 'bg-fill text-ink font-semibold' : 'text-ink-2 font-medium hover:text-ink'
                    }`}
                  >
                    {item.label}
                    {item.id === 'contracts' && contractsCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-semibold bg-brand text-white">
                        {contractsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1 sm:gap-2.5">
            <button
              onClick={() => onChangeTab('lab')}
              aria-current={activeTab === 'lab' ? 'page' : undefined}
              className={`hidden lg:inline-flex h-8 px-2.5 items-center rounded-lg text-[13px] transition-colors ${
                activeTab === 'lab' ? 'bg-fill text-ink font-medium' : 'text-ink-3 hover:text-ink'
              }`}
            >
              算法评测
            </button>

            {notices}
            <Button size="sm" onClick={onOpenPublishModal}>
              <Plus className="w-3.5 h-3.5" />
              发需求
            </Button>

            <button
              onClick={onOpenProfileDrawer}
              aria-label="我的名片"
              title="我的名片"
              className="relative rounded-full"
            >
              <GeneratedAvatar seed="MY_HUST" portrait={profile?.avatar} size={32} />
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-surface ${
                  isConnected ? 'bg-brand' : 'bg-[#C4BFAF]'
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="主导航"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line flex pb-[env(safe-area-inset-bottom)]"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChangeTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex-1 h-14 flex flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
                active ? 'text-ink font-medium' : 'text-ink-3'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
              {tab.label}
              {tab.count > 0 && (
                <span className="absolute top-2 left-1/2 ml-1 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-semibold bg-brand text-white">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
        <button
          onClick={onOpenProfileDrawer}
          className="flex-1 h-14 flex flex-col items-center justify-center gap-1 text-[11px] text-ink-3"
        >
          {profile ? <GeneratedAvatar seed={profile.avatar.seed} portrait={profile.avatar} size={20} /> : <User className="w-5 h-5" strokeWidth={1.8} />}
          我的
        </button>
      </nav>
    </>
  );
}

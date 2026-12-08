import React from 'react';
import { Plus } from 'lucide-react';
import { AvatarPortrait } from './AvatarPortrait';
import type { BingyanStatusResponse } from '../types';

export type NavTab = 'curated' | 'plaza' | 'contracts' | 'lab';

interface NavbarProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  contractsCount: number;
  bingyanStatus: BingyanStatusResponse | null;
  onOpenProfileDrawer: () => void;
  onOpenPublishModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onChangeTab,
  contractsCount,
  bingyanStatus,
  onOpenProfileDrawer,
  onOpenPublishModal,
}) => {
  const navItems: { id: NavTab; label: string; count?: number }[] = [
    { id: 'curated', label: '今日推荐' },
    { id: 'plaza', label: '搭子广场' },
    { id: 'contracts', label: '我的约定', count: contractsCount > 0 ? contractsCount : undefined },
  ];

  const isConnected = Boolean(bingyanStatus?.connected);

  return (
    <header className="sticky top-0 z-30 bg-[#F6F5F2]/85 backdrop-blur-md border-b border-[#E8E6E0]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
        {/* Left: Minimalist Brand */}
        <div className="flex items-center gap-7">
          <button
            onClick={() => onChangeTab('curated')}
            className="flex items-center gap-2 focus:outline-none group"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="shrink-0">
              <circle cx="9.5" cy="12" r="6.5" fill="#141517" />
              <circle cx="14.5" cy="12" r="6.5" fill="#156A54" fillOpacity="0.88" />
            </svg>
            <span className="text-[17px] font-bold tracking-[-0.02em] text-[#141517]">
              Matchust
            </span>
          </button>

          {/* Primary Consumer Nav (Luma-style clean text links) */}
          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onChangeTab(item.id)}
                  className={`px-3.5 py-1.5 rounded-full text-[14px] whitespace-nowrap transition-colors flex items-center gap-1.5 focus:outline-none ${
                    active
                      ? 'font-semibold text-[#141517] bg-white shadow-2xs border border-black/[0.06]'
                      : 'font-medium text-[#666B73] hover:text-[#141517]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-semibold bg-[#156A54] text-white">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Actions & Personal Profile Trigger */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onChangeTab('lab')}
            className={`hidden sm:inline-flex px-2.5 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors ${
              activeTab === 'lab'
                ? 'text-[#141517] font-semibold bg-black/[0.05]'
                : 'text-[#8A8F98] hover:text-[#141517]'
            }`}
          >
            算法评测
          </button>

          <button
            onClick={onOpenPublishModal}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#141517] hover:bg-[#2A2C30] text-white text-[13px] font-medium whitespace-nowrap transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>发需求</span>
          </button>

          <button
            onClick={onOpenProfileDrawer}
            className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-white border border-[#E6E4DD] hover:border-[#CFCBC2] transition-colors"
            title="编辑我的搭子名片与冰岩账号同步"
          >
            <div className="relative">
              <AvatarPortrait seed="MY_HUST" size="sm" className="!w-7 !h-7" />
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                  isConnected ? 'bg-[#156A54]' : 'bg-[#C4BFAF]'
                }`}
              />
            </div>
            <span className="text-[13px] font-medium text-[#3C4043] hidden sm:inline whitespace-nowrap">
              我的名片
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};

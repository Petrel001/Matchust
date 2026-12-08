import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { Navbar, type NavTab } from './components/Navbar';
import { CuratedMatchView } from './components/CuratedMatchView';
import { PlazaGridView } from './components/PlazaGridView';
import { ContractsView } from './components/ContractsView';
import { AlgorithmLabView } from './components/AlgorithmLabView';
import { ProfileDrawer } from './components/ProfileDrawer';
import { PublishModal } from './components/PublishModal';
import type {
  BingyanStatusResponse,
  ContractTicket,
  MatchRecommendation,
  SceneType,
  UserIntent,
} from './types';

const SCENE_DEFAULTS: Record<
  SceneType,
  Pick<
    UserIntent,
    'raw_query' | 'offer_tags' | 'seek_tags' | 'boundary_tags' | 'commitment_level' | 'social_style'
  >
> = {
  team: {
    raw_query: '负责后端 Python 与模型算法，想找前端或 UI 设计队友一起参加比赛，节奏高效不拖延',
    offer_tags: ['后端开发', 'AI模型与算力', 'Python'],
    seek_tags: ['前端React', 'UI设计'],
    boundary_tags: ['目标一致', '异步高效', '准时不鸽'],
    commitment_level: '冲奖爆肝',
    social_style: '偏I安静高效',
  },
  badminton: {
    raw_query: '周四或周五下午在西体打养生羽毛球，新手水平，找不嫌弃失误的球友一起结伴进场',
    offer_tags: ['羽毛球新手', '养生出汗', '脾气好不嫌弃'],
    seek_tags: ['羽毛球新手', '结伴进局', '养生出汗'],
    boundary_tags: ['事完即散', 'AA制', '准时不鸽'],
    commitment_level: '适度认真',
    social_style: '偏I安静高效',
  },
  study: {
    raw_query: '期末复习信号与系统、计网，约图书馆静音自习互相监督，全程不闲聊',
    offer_tags: ['信号与系统', '静音自习', '准时到馆'],
    seek_tags: ['静音自习', '不闲聊', '互相监督'],
    boundary_tags: ['静音免聊', '事完即散', '准时不鸽'],
    commitment_level: '认真投入',
    social_style: '静音免聊',
  },
  casual: {
    raw_query: '周末下午约拼饭 AA 或爬喻家山散步放风，事完即散无负担',
    offer_tags: ['拼饭AA', '喻家山徒步'],
    seek_tags: ['拼饭AA', '事完即散', '好相处'],
    boundary_tags: ['事完即散', 'AA制', '准时不鸽'],
    commitment_level: '适度认真',
    social_style: '偏I安静高效',
  },
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('curated');
  const [contracts, setContracts] = useState<ContractTicket[]>([]);
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);
  const [bingyanStatus, setBingyanStatus] = useState<BingyanStatusResponse | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [plazaRefreshKey, setPlazaRefreshKey] = useState(0);

  const [intent, setIntent] = useState<UserIntent>({
    scene: 'team',
    ...SCENE_DEFAULTS.team,
    campus: '韵苑公寓（东校区）',
    major_group: '计算机学院',
    free_slots: ['wed_pm', 'thu_pm', 'thu_eve', 'fri_pm', 'fri_eve', 'sat_pm', 'sun_pm'],
  });

  const [recommendations, setRecommendations] = useState<MatchRecommendation[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  const fetchRecommendations = useCallback(async (targetIntent: UserIntent) => {
    setLoadingRecs(true);
    try {
      const res = await api.recommend(targetIntent);
      setRecommendations(res.recommendations);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingRecs(false);
    }
  }, []);

  useEffect(() => {
    api
      .bingyanStatus()
      .then((st) => {
        setBingyanStatus(st);
        if (st.free_slots.length > 0) {
          setIntent((prev) => ({ ...prev, free_slots: st.free_slots }));
        }
      })
      .catch(console.error);
    api.getContracts().then(setContracts).catch(console.error);
  }, []);

  useEffect(() => {
    fetchRecommendations(intent);
  }, [intent, fetchRecommendations, plazaRefreshKey]);

  const handleSceneChange = (scene: SceneType) => {
    setIntent((prev) => ({
      ...prev,
      scene,
      ...SCENE_DEFAULTS[scene],
    }));
  };

  const handleContractCreated = (ticket: ContractTicket) => {
    setContracts((prev) => [ticket, ...prev]);
    setSelectedContractId(ticket.id);
  };

  const handleUpdateContract = (updated: ContractTicket) => {
    setContracts((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    if (updated.status === 'archived') {
      // Refresh pool so updated reliability_score propagates back immediately!
      setPlazaRefreshKey((k) => k + 1);
    }
  };

  const activeContractsCount = contracts.filter(
    (c) => c.status === 'confirmed' || c.status === 'checked_in',
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F5F2] text-[#141517]">
      <Navbar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        contractsCount={activeContractsCount}
        bingyanStatus={bingyanStatus}
        onOpenProfileDrawer={() => setDrawerOpen(true)}
        onOpenPublishModal={() => setPublishOpen(true)}
      />

      <main className="flex-1">
        {activeTab === 'curated' && (
          <CuratedMatchView
            intent={intent}
            onChangeScene={handleSceneChange}
            onQuickUpdateIntent={(patch) => setIntent((prev) => ({ ...prev, ...patch }))}
            recommendations={recommendations}
            loading={loadingRecs}
            onOpenProfileDrawer={() => setDrawerOpen(true)}
            onContractCreated={handleContractCreated}
            onGoToContracts={(cid) => {
              if (cid) setSelectedContractId(cid);
              setActiveTab('contracts');
            }}
          />
        )}

        {activeTab === 'plaza' && (
          <PlazaGridView
            userIntent={intent}
            refreshKey={plazaRefreshKey}
            onOpenPublishModal={() => setPublishOpen(true)}
            onContractCreated={handleContractCreated}
            onGoToContracts={() => setActiveTab('contracts')}
          />
        )}

        {activeTab === 'contracts' && (
          <ContractsView
            contracts={contracts}
            selectedContractId={selectedContractId}
            onUpdateContract={handleUpdateContract}
            onGoDiscover={() => setActiveTab('curated')}
          />
        )}

        {activeTab === 'lab' && <AlgorithmLabView />}
      </main>

      <ProfileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        intent={intent}
        onUpdateIntent={setIntent}
        bingyanStatus={bingyanStatus}
        onBingyanStatusChange={(st) => {
          setBingyanStatus(st);
          if (st.free_slots.length > 0) {
            setIntent((prev) => ({ ...prev, free_slots: st.free_slots }));
          }
        }}
      />

      <PublishModal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        defaultCampus={intent.campus}
        defaultFreeSlots={intent.free_slots}
        userIntent={intent}
        onPublished={() => {
          setPlazaRefreshKey((k) => k + 1);
        }}
        onInstantContract={(ticket) => {
          handleContractCreated(ticket);
          setActiveTab('contracts');
        }}
      />
    </div>
  );
}

export default App;

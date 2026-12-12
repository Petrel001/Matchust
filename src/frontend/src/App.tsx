import { useEffect, useMemo, useState } from 'react';
import { useContracts } from './lib/useContracts';
import { TeamsView } from './components/TeamsView';
import { NoticeCenter } from './components/NoticeCenter';
import { useInbox } from './lib/useInbox';
import { api } from './api';
import { Navbar, type NavTab } from './components/Navbar';
import { CuratedMatchView } from './components/CuratedMatchView';
import { PlazaGridView } from './components/PlazaGridView';
import { ContractsView } from './components/ContractsView';
import { AlgorithmLabView } from './components/AlgorithmLabView';
import { ProfileDrawer } from './components/ProfileDrawer';
import { PublishModal } from './components/PublishModal';
import { isSampleQuery, DEFAULT_SLOTS, readPreferences, scenePreferences, writePreferences } from './lib/preferences';
import type {
  BingyanStatusResponse,
  ContractTicket,
  MatchRecommendation,
  MemberProfile,
  SceneType,
  UserIntent,
} from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('curated');
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);
  const [bingyanStatus, setBingyanStatus] = useState<BingyanStatusResponse | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [plazaRefreshKey, setPlazaRefreshKey] = useState(0);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [profileReload, setProfileReload] = useState(0);

  useEffect(() => {
    let current = true;
    api.getProfile().then((loaded) => { if (current) setProfile(loaded); })
      .catch(() => { if (current) setProfileError(true); })
      .finally(() => { if (current) setProfileLoading(false); });
    return () => { current = false; };
  }, [profileReload]);

  const live = useInbox(profile?.avatar.seed);
  const [teamTarget, setTeamTarget] = useState<string | null>(null);
  const { contracts, upsert, refresh, loading: loadingTickets, error: ticketError } = useContracts(
    profileLoading ? '' : profile?.avatar.seed ?? 'guest', activeTab === 'contracts', live.inbox.revision, live.connected,
  );

  const updateProfile = (updated: MemberProfile) => {
    setProfile(updated);
    setPlazaRefreshKey((k) => k + 1);
    if (profile) void refresh();
  };

  const [preferences, setPreferences] = useState(readPreferences);
  const slots = preferences.manualSlots ?? (bingyanStatus?.connected ? bingyanStatus.free_slots : DEFAULT_SLOTS);
  const useIntro = profile?.introduction?.use_intro;
  const intent = useMemo<UserIntent>(() => {
    const current = {
      scene: preferences.scene,
      ...preferences.scenes[preferences.scene],
      campus: preferences.campus,
      major_group: '计算机学院',
      free_slots: slots,
    };
    if (useIntro && current.scene === 'team' && isSampleQuery(current)) {
      return { ...current, raw_query: '', offer_tags: [], seek_tags: [], boundary_tags: [],
        commitment_level: '认真投入', social_style: '适度交流' };
    }
    return current;
  }, [preferences, slots, useIntro]);

  const [result, setResult] = useState<{
    intent: UserIntent;
    revision: number;
    engine?: string;
    recommendations: MatchRecommendation[];
    error: string | null;
  } | null>(null);
  const currentResult = result?.intent === intent && result.revision === plazaRefreshKey ? result : null;

  useEffect(() => writePreferences(preferences), [preferences]);

  useEffect(() => {
    api
      .bingyanStatus()
      .then(setBingyanStatus)
      .catch(console.error);

  }, []);

  // 推荐请求：220ms 防抖 + 取消上一次，避免连点偏好时并发乱序、旧结果覆盖新结果。
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api
        .recommend(intent, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setResult({ intent, revision: plazaRefreshKey, engine: res.model_name, recommendations: res.recommendations, error: null });
          }
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setResult({ intent, revision: plazaRefreshKey, recommendations: [], error: err instanceof Error ? err.message : String(err) });
        });
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [intent, plazaRefreshKey]);

  const handleSceneChange = (scene: SceneType) => {
    if (scene === intent.scene) return;
    setPreferences((prev) => ({ ...prev, scene }));
  };

  const handleContractCreated = (ticket: ContractTicket) => {
    upsert(ticket);
    setSelectedContractId(ticket.id);
  };

  const handleUpdateContract = (updated: ContractTicket) => {
    upsert(updated);
    if (updated.status === 'archived') {
      // 归档后刷新推荐，让更新后的靠谱分回到排序里
      setPlazaRefreshKey((k) => k + 1);
    }
  };

  const activeContractsCount = contracts.filter(
    (c) => (c.status === 'pending' && c.direction === 'incoming') || c.status === 'confirmed' || c.status === 'checked_in',
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <Navbar
        notices={profile && <NoticeCenter live={live} onVisit={notice => {
          if (notice.kind === 'team') {
            setTeamTarget(notice.target);
            setActiveTab('teams');
          } else {
            setSelectedContractId(notice.target);
            setActiveTab('contracts');
          }
        }} />}
        profile={profile}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        contractsCount={activeContractsCount}
        bingyanStatus={bingyanStatus}
        onOpenProfileDrawer={() => setDrawerOpen(true)}
        onOpenPublishModal={() => setPublishOpen(true)}
      />

      <main className="flex-1 pb-20 md:pb-0">
        {activeTab === 'curated' && (
          <CuratedMatchView
            key={intent.scene}
            intent={intent}
            engine={currentResult?.engine}
            onApply={next => setPreferences(prev => ({ ...prev,
              scenes: { ...prev.scenes, [next.scene]: scenePreferences(next) },
            }))}
            onChangeScene={handleSceneChange}
            recommendations={currentResult?.recommendations ?? []}
            loading={currentResult === null}
            error={currentResult?.error ?? null}
            onRetry={() => setPlazaRefreshKey((k) => k + 1)}
            onOpenProfileDrawer={() => setDrawerOpen(true)}
            onContractCreated={handleContractCreated}
            onGoToContracts={(cid) => {
              if (cid) setSelectedContractId(cid);
              setActiveTab('contracts');
            }}
          />
        )}

        {activeTab === 'teams' && (
          <TeamsView slots={slots} member={profile?.avatar.seed} revision={live.inbox.revision} selected={teamTarget}
            onSelect={setTeamTarget} onLogin={() => setDrawerOpen(true)} />
        )}

        {activeTab === 'plaza' && (
          <PlazaGridView
            userIntent={intent}
            myAvatarSeed={profile?.avatar.seed}
            refreshKey={plazaRefreshKey}
            onEditAvailability={() => setDrawerOpen(true)}
            onOpenPublishModal={() => setPublishOpen(true)}
            onContractCreated={handleContractCreated}
            onGoToContracts={() => setActiveTab('contracts')}
          />
        )}

        {activeTab === 'contracts' && (
          <>
          {ticketError && <div role="alert" className="mx-auto max-w-5xl px-6 pt-5 text-sm text-danger">约定同步失败 <button className="underline" onClick={refresh}>重试</button></div>}
          {loadingTickets ? !ticketError && <p className="p-8 text-center text-sm text-ink-2">正在读取约定…</p> : <ContractsView
            contracts={contracts}
            selectedContractId={selectedContractId}
            onSelectContract={setSelectedContractId}
            onUpdateContract={handleUpdateContract}
            onGoDiscover={() => setActiveTab('curated')}
          />}
          </>
        )}

        {activeTab === 'lab' && <AlgorithmLabView />}
      </main>

      <ProfileDrawer
        key={drawerOpen ? 'profile-open' : 'profile-closed'}
        open={drawerOpen}
        profile={profile}
        profileLoading={profileLoading}
        profileError={profileError}
        onProfileChange={updateProfile}
        onRetryProfile={() => {
          setProfileLoading(true);
          setProfileError(false);
          setProfileReload((n) => n + 1);
        }}
        onClose={() => setDrawerOpen(false)}
        intent={intent}
        onUpdateIntent={(next, slotsEdited) => {
          setPreferences((prev) => ({
            ...prev,
            campus: next.campus,
            manualSlots: slotsEdited ? next.free_slots : prev.manualSlots,
            scenes: { ...prev.scenes, [next.scene]: scenePreferences(next) },
          }));
        }}
        bingyanStatus={bingyanStatus}
        onBingyanStatusChange={(st) => {
          setBingyanStatus(st);
          if (st.schedule_synced) {
            setPreferences((prev) => ({ ...prev, manualSlots: null }));
          }
        }}
        onOpenLab={() => {
          setDrawerOpen(false);
          setActiveTab('lab');
        }}
      />

      <PublishModal
        key={publishOpen ? 'publish-open' : 'publish-closed'}
        open={publishOpen}
        profile={profile}
        profileLoading={profileLoading}
        onProfileChange={updateProfile}
        onClose={() => setPublishOpen(false)}
        defaultCampus={intent.campus}
        defaultFreeSlots={intent.free_slots}
        userIntent={intent}
        onPublished={() => {
          setPlazaRefreshKey((k) => k + 1);
          setActiveTab('plaza');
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

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Box, Layers } from 'lucide-react';
import { LEVEL_LABEL } from './config/thresholds';
import { globalStatus } from './domain/hazard';
import type { HistoryRange } from './domain/history';
import { useTheme } from './hooks/useTheme';
import {
  isScenarioControl,
  type ScenarioId,
} from './services/telemetry/types';
import {
  TelemetryProvider,
  useAdapter,
  useNow,
  useTelemetry,
  useTelemetryStore,
} from './state/TelemetryProvider';
import { ConfirmDialog } from './components/common/ConfirmDialog';
import { AppFooter } from './components/layout/AppFooter';
import { AppHeader } from './components/layout/AppHeader';
import { MobileNav, type NavSectionId } from './components/layout/MobileNav';
import { ConnectionNotice } from './components/status/ConnectionNotice';
import { EmergencyBanner } from './components/status/EmergencyBanner';
import { GlobalStatusBar } from './components/status/GlobalStatusBar';
import { NodeList } from './components/topology/NodeList';
import { TopologyProfile } from './components/topology/TopologyProfile';

const Topology3D = lazy(() => import('./components/topology/Topology3D'));
import { GatewayDetail } from './components/telemetry/GatewayDetail';
import { NodeDetail } from './components/telemetry/NodeDetail';
import {
  TrendChart,
  type ChartGasSelection,
  type ChartScaleMode,
} from './components/charts/TrendChart';
import { WarningDevicesPanel } from './components/devices/WarningDevicesPanel';
import { EventLog } from './components/log/EventLog';
import { InfrastructurePanel } from './components/infrastructure/InfrastructurePanel';
import { ScenarioSheet } from './components/simulation/ScenarioSheet';

type PendingDialogAction =
  | { type: 'test'; nodeId: string }
  | { type: 'off'; nodeId: string }
  | null;

function DashboardContent() {
  const { theme, toggleTheme } = useTheme();
  const adapter = useAdapter();
  const store = useTelemetryStore();
  const snapshot = useTelemetry((s) => s);
  const now = useNow(1000);

  const [selectedNodeId, setSelectedNodeId] = useState<string>('NODE-01');
  const [topologyMode, setTopologyMode] = useState<'3d' | '2d'>('3d');
  const [chartGas, setChartGas] = useState<ChartGasSelection>('so2');
  const [chartRange, setChartRange] = useState<HistoryRange>('6h');
  const [chartScale, setChartScale] = useState<ChartScaleMode>('ambang');

  const [scenarioOpen, setScenarioOpen] = useState(false);
  const [activeScenario, setActiveScenario] = useState<ScenarioId>(() =>
    isScenarioControl(adapter) ? adapter.getScenario() : 'normal'
  );
  const [gatewayFailed, setGatewayFailed] = useState(false);

  const [pendingAction, setPendingAction] = useState<PendingDialogAction>(null);
  const [commandBusy, setCommandBusy] = useState(false);
  const [commandFeedback, setCommandFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const [showCompactStatus, setShowCompactStatus] = useState(false);
  const [activeNav, setActiveNav] = useState<NavSectionId>('kawasan');
  const statusBarRef = useRef<HTMLElement | null>(null);

  const status = useMemo(
    () => globalStatus(snapshot.nodes, snapshot.readings, snapshot.loras, now),
    [snapshot.nodes, snapshot.readings, snapshot.loras, now]
  );

  const connectionError = snapshot.connection.status === 'error';

  // Sinkronkan skenario dari adapter saat bootstrap awal selesai
  useEffect(() => {
    if (isScenarioControl(adapter)) {
      setActiveScenario(adapter.getScenario());
    }
  }, [adapter, snapshot.nodes.length]);

  useEffect(() => {
    if (!connectionError) setGatewayFailed(false);
  }, [connectionError]);

  // Judul tab dinamis saat waspada/darurat/terputus
  useEffect(() => {
    if (connectionError) {
      document.title = 'DATA TERPUTUS · IjenSafe';
    } else if (status.level !== 'aman') {
      document.title = `${LEVEL_LABEL[status.level]} · IjenSafe`;
    } else {
      document.title = 'IjenSafe · Pemantauan Gas Kawah Ijen';
    }
  }, [connectionError, status.level]);

  // Observer untuk menampilkan pill status ringkas di header saat status utama tidak terlihat
  useEffect(() => {
    const el = statusBarRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setShowCompactStatus(!entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Observer untuk penanda section aktif pada MobileNav
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const ids: NavSectionId[] = ['kawasan', 'tren', 'perangkat', 'log', 'jaringan'];
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id && ids.includes(visible.target.id as NavSectionId)) {
          setActiveNav(visible.target.id as NavSectionId);
        }
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.4] }
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    }
    return () => obs.disconnect();
  }, [snapshot.nodes.length]);

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      const target = document.getElementById('detail-node');
      if (target) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      }
    }
  }, []);

  const selectedNode = useMemo(() => {
    return (
      snapshot.nodes.find((n) => n.id === selectedNodeId) ??
      snapshot.nodes[0] ?? {
        id: 'NODE-01',
        name: 'Dasar Kawah / Area Belerang',
        area: 'Dasar Kawah',
        role: 'sensor' as const,
        schematic: { x: 80, y: 60 },
        hasSiren: true,
        hasLamp: true,
        uplink: 'NODE-02',
        linkDistanceKm: 3.4,
        expectedIntervalMs: 3000,
      }
    );
  }, [snapshot.nodes, selectedNodeId]);

  const handleAcknowledge = useCallback(async () => {
    store.acknowledgeAlert(status.level, status.affectedNodeIds);
    await adapter.sendCommand({
      type: 'alert.acknowledge',
      level: status.level,
      nodeIds: status.affectedNodeIds,
    });
  }, [adapter, status.affectedNodeIds, status.level, store]);

  const handleConfirmDialog = useCallback(async () => {
    if (!pendingAction) return;
    setCommandBusy(true);
    try {
      const result = await adapter.sendCommand(
        pendingAction.type === 'test'
          ? { type: 'siren.test', nodeId: pendingAction.nodeId }
          : { type: 'siren.off', nodeId: pendingAction.nodeId }
      );
      setCommandFeedback({
        ok: result.ok,
        text:
          result.message ??
          (result.ok ? 'Perintah perangkat berhasil dikirim.' : 'Perintah gagal dikirim.'),
      });
    } finally {
      setCommandBusy(false);
      setPendingAction(null);
    }
  }, [adapter, pendingAction]);

  const dialogCopy = useMemo(() => {
    if (!pendingAction) return null;
    const targetNode = snapshot.nodes.find((n) => n.id === pendingAction.nodeId);
    const label = targetNode ? `${targetNode.id} ${targetNode.area}` : pendingAction.nodeId;

    if (pendingAction.type === 'test') {
      return {
        title: `Uji sirene di ${label}?`,
        body: 'Sirene dan lampu akan berbunyi selama 15 detik. Orang di sekitar titik ini akan mendengarnya. Kabari pengelola sebelum menguji.',
        confirmLabel: 'Uji sirene 15 detik',
        destructive: false,
      };
    }
    const isNodeAwas =
      snapshot.readings[pendingAction.nodeId] !== undefined &&
      status.affectedNodeIds.includes(pendingAction.nodeId) &&
      status.level === 'awas';

    return {
      title: `Matikan sirene di ${label}?`,
      body: isNodeAwas
        ? 'Status titik ini masih AWAS. Sirene diam selama 10 menit, lalu aktif lagi otomatis jika gas masih di atas batas.'
        : 'Sirene akan dihentikan dari kondisi saat ini dan kembali ke mode siaga.',
      confirmLabel: 'Matikan sirene',
      destructive: true,
    };
  }, [pendingAction, snapshot.nodes, snapshot.readings, status.affectedNodeIds, status.level]);

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[8px] focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-on-accent"
      >
        Lewati ke konten utama
      </a>

      <AppHeader
        theme={theme}
        onToggleTheme={toggleTheme}
        globalLevel={status.level}
        connectionError={connectionError}
        showCompactStatus={showCompactStatus}
        scenarioId={isScenarioControl(adapter) ? activeScenario : null}
        onOpenScenario={() => setScenarioOpen(true)}
      />

      <main
        id="konten-utama"
        className="mx-auto w-full max-w-[1680px] flex-1 space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-5 lg:px-6"
      >
        <GlobalStatusBar
          sectionRef={statusBarRef}
          status={status}
          lastGlobalLevel={snapshot.lastGlobalLevel}
          nodes={snapshot.nodes}
          connection={snapshot.connection}
          lastAlertLatencyMs={snapshot.lastAlertLatencyMs}
        />

        <EmergencyBanner
          status={status}
          nodes={snapshot.nodes}
          readings={snapshot.readings}
          sirens={snapshot.sirens}
          log={snapshot.log}
          ackState={snapshot.ackState}
          connectionError={connectionError}
          onAcknowledge={() => void handleAcknowledge()}
          onRequestTestSiren={(nodeId) => setPendingAction({ type: 'test', nodeId })}
        />

        <ConnectionNotice
          connection={snapshot.connection}
          nodesLoading={snapshot.nodesLoading}
          nodesError={snapshot.nodesError}
        />

        {/* Peta topologi lintasan & daftar titik pantau */}
        <section
          id="kawasan"
          aria-labelledby="kawasan-heading"
          className="scroll-mt-[68px] rounded-[12px] border border-line bg-surface p-4 sm:p-5"
        >
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 id="kawasan-heading" className="text-lg font-bold text-ink">
                Titik pantau Kawah Ijen
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {topologyMode === '3d'
                  ? 'Putar atau zoom model topografi 3D, lalu klik titik pantau untuk melihat rincian sensor dan grafik.'
                  : 'Klik titik pada skema penampang atau daftar untuk memeriksa rincian sensor dan grafik.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="radiogroup"
                aria-label="Mode tampilan peta topologi"
                className="inline-flex rounded-[8px] border border-line bg-surface-2 p-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={topologyMode === '3d'}
                  onClick={() => setTopologyMode('3d')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                    topologyMode === '3d'
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Box size={14} strokeWidth={2} aria-hidden="true" />
                  <span>3D Topografi</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={topologyMode === '2d'}
                  onClick={() => setTopologyMode('2d')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                    topologyMode === '2d'
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Layers size={14} strokeWidth={2} aria-hidden="true" />
                  <span>2D Penampang</span>
                </button>
              </div>
              <span className="num text-xs text-ink-subtle">
                {snapshot.nodes.length} titik terdaftar
              </span>
            </div>
          </div>

          {snapshot.nodesLoading ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-5" role="status" aria-label="Memuat titik pantau">
              <div className="h-[240px] rounded-[10px] bg-surface-2 xl:col-span-3" />
              <div className="space-y-2 xl:col-span-2">
                <div className="h-16 rounded-[10px] bg-surface-2" />
                <div className="h-16 rounded-[10px] bg-surface-2" />
                <div className="h-16 rounded-[10px] bg-surface-2" />
              </div>
            </div>
          ) : snapshot.nodes.length === 0 ? (
            <div className="rounded-[8px] border border-line bg-surface-2 p-6 text-center text-sm text-ink-muted">
              Belum ada titik pantau yang terdaftar dari gateway.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
              <div className="min-w-0 xl:col-span-3">
                {topologyMode === '3d' ? (
                  <Suspense
                    fallback={
                      <div
                        role="status"
                        className="flex aspect-[4/3] w-full items-center justify-center rounded-[10px] border border-line bg-surface-2 text-sm text-ink-muted sm:aspect-[16/10]"
                      >
                        Memuat model topografi 3D…
                      </div>
                    }
                  >
                    <Topology3D
                      nodes={snapshot.nodes}
                      readings={snapshot.readings}
                      loras={snapshot.loras}
                      packetPulseAt={snapshot.packetPulseAt}
                      selectedNodeId={selectedNode.id}
                      onSelectNode={handleSelectNode}
                      theme={theme}
                      now={now}
                      onFallbackTo2D={() => setTopologyMode('2d')}
                    />
                  </Suspense>
                ) : (
                  <TopologyProfile
                    nodes={snapshot.nodes}
                    readings={snapshot.readings}
                    loras={snapshot.loras}
                    packetPulseAt={snapshot.packetPulseAt}
                    selectedNodeId={selectedNode.id}
                    onSelectNode={handleSelectNode}
                    now={now}
                  />
                )}
              </div>
              <div className="min-w-0 xl:col-span-2">
                <NodeList
                  nodes={snapshot.nodes}
                  readings={snapshot.readings}
                  loras={snapshot.loras}
                  powers={snapshot.powers}
                  packetPulseAt={snapshot.packetPulseAt}
                  selectedNodeId={selectedNode.id}
                  onSelectNode={handleSelectNode}
                  now={now}
                />
              </div>
            </div>
          )}
        </section>

        {/* Grid dua kolom operasional pada layar besar */}
        <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-7 xl:col-span-8">
            {selectedNode.role === 'gateway' ? (
              <GatewayDetail
                node={selectedNode}
                nodes={snapshot.nodes}
                loras={snapshot.loras}
                power={snapshot.powers[selectedNode.id]}
                connection={snapshot.connection}
                packetsLastMinute={snapshot.recentPacketTimestamps.length}
                now={now}
                isMock={adapter.id === 'mock'}
              />
            ) : (
              <NodeDetail
                node={selectedNode}
                reading={snapshot.readings[selectedNode.id]}
                lora={snapshot.loras[selectedNode.id]}
                history={snapshot.historyByNode[selectedNode.id] ?? []}
                now={now}
              />
            )}

            <TrendChart
              node={selectedNode}
              history={snapshot.historyByNode[selectedNode.id] ?? []}
              loading={Boolean(snapshot.historyLoading[selectedNode.id])}
              nodesLoading={snapshot.nodesLoading}
              error={snapshot.historyError[selectedNode.id] ?? null}
              gasSelection={chartGas}
              onChangeGas={setChartGas}
              range={chartRange}
              onChangeRange={setChartRange}
              scaleMode={chartScale}
              onChangeScaleMode={setChartScale}
              now={now}
            />
          </div>

          <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-5 xl:col-span-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-1">
              <WarningDevicesPanel
                nodes={snapshot.nodes}
                sirens={snapshot.sirens}
                loras={snapshot.loras}
                loading={snapshot.nodesLoading}
                commandFeedback={commandFeedback}
                onRequestTest={(nodeId) => setPendingAction({ type: 'test', nodeId })}
                onRequestOff={(nodeId) => setPendingAction({ type: 'off', nodeId })}
                now={now}
              />

              <EventLog items={snapshot.log} openedAt={snapshot.openedAt} />
            </div>
          </div>
        </div>

        <InfrastructurePanel
          nodes={snapshot.nodes}
          loras={snapshot.loras}
          powers={snapshot.powers}
          loading={snapshot.nodesLoading}
          now={now}
        />
      </main>

      <AppFooter isMock={adapter.id === 'mock'} />

      <MobileNav activeSection={activeNav} />

      {isScenarioControl(adapter) && (
        <ScenarioSheet
          open={scenarioOpen}
          scenarios={adapter.listScenarios()}
          activeScenario={activeScenario}
          gatewayFailed={gatewayFailed}
          onApplyScenario={(id) => {
            adapter.setScenario(id);
            setActiveScenario(id);
          }}
          onToggleGatewayFailure={(failed) => {
            adapter.setGatewayFailure(failed);
            setGatewayFailed(failed);
          }}
          onClose={() => setScenarioOpen(false)}
        />
      )}

      <ConfirmDialog
        open={pendingAction !== null}
        title={dialogCopy?.title ?? ''}
        body={dialogCopy?.body ?? ''}
        confirmLabel={dialogCopy?.confirmLabel ?? 'Lanjutkan'}
        destructive={dialogCopy?.destructive ?? false}
        busy={commandBusy}
        onConfirm={() => void handleConfirmDialog()}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <TelemetryProvider>
      <DashboardContent />
    </TelemetryProvider>
  );
}

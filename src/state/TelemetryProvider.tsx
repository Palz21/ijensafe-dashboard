import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createTelemetryAdapter } from '../services/telemetry';
import {
  isScenarioControl,
  type ScenarioId,
  type TelemetryAdapter,
} from '../services/telemetry/types';
import { TelemetryStore, type TelemetrySnapshot } from './TelemetryStore';

interface TelemetryContextValue {
  adapter: TelemetryAdapter;
  store: TelemetryStore;
}

const TelemetryContext = createContext<TelemetryContextValue | null>(null);

const VALID_SCENARIOS = new Set<ScenarioId>(['normal', 'waspada', 'darurat', 'gangguan']);

export function TelemetryProvider({ children }: { children: ReactNode }) {
  const { adapter, store } = useMemo(() => {
    return {
      adapter: createTelemetryAdapter(),
      store: new TelemetryStore(),
    };
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = adapter.subscribe((event) => {
      if (active) store.applyEvent(event);
    });

    async function bootstrap() {
      // Baca parameter URL ?scenario= sebelum koneksi agar skenario demo langsung aktif
      if (isScenarioControl(adapter)) {
        try {
          const params = new URLSearchParams(window.location.search);
          const sc = params.get('scenario') as ScenarioId | null;
          if (sc && VALID_SCENARIOS.has(sc)) {
            adapter.setScenario(sc, { immediate: true });
          }
        } catch {
          // Abaikan jika URLSearchParams gagal
        }
      }

      store.setNodesLoading();
      try {
        const nodes = await adapter.getNodes();
        if (!active) return;
        store.setNodes(nodes);

        const to = Date.now();
        const from = to - 24 * 60 * 60_000;
        const sensorNodes = nodes.filter((n) => n.role === 'sensor');
        const historyPromise = Promise.all(
          sensorNodes.map(async (node) => {
            store.setHistoryLoading(node.id, true);
            try {
              const history = await adapter.getHistory(node.id, from, to);
              if (active) store.mergeHistory(node.id, history);
            } catch (err) {
              if (active) {
                store.setHistoryError(
                  node.id,
                  err instanceof Error ? err.message : 'Gagal memuat riwayat gas.'
                );
              }
            }
          })
        );

        await adapter.connect();
        await historyPromise;
      } catch (err) {
        if (active) {
          store.setNodesError(
            err instanceof Error ? err.message : 'Gagal menghubungkan ke sumber telemetri.'
          );
        }
      }
    }

    void bootstrap();

    return () => {
      active = false;
      unsubscribe();
      adapter.disconnect();
    };
  }, [adapter, store]);

  return (
    <TelemetryContext.Provider value={{ adapter, store }}>
      {children}
    </TelemetryContext.Provider>
  );
}

export function useTelemetry<T>(selector: (snapshot: TelemetrySnapshot) => T): T {
  const ctx = useContext(TelemetryContext);
  if (!ctx) {
    throw new Error('useTelemetry harus dipanggil di dalam TelemetryProvider.');
  }
  const snapshot = useSyncExternalStore(ctx.store.subscribe, ctx.store.getSnapshot);
  return selector(snapshot);
}

export function useTelemetryStore(): TelemetryStore {
  const ctx = useContext(TelemetryContext);
  if (!ctx) {
    throw new Error('useTelemetryStore harus dipanggil di dalam TelemetryProvider.');
  }
  return ctx.store;
}

export function useAdapter(): TelemetryAdapter {
  const ctx = useContext(TelemetryContext);
  if (!ctx) {
    throw new Error('useAdapter harus dipanggil di dalam TelemetryProvider.');
  }
  return ctx.adapter;
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

import { LEVEL_ORDER } from '../config/thresholds';
import { globalStatus } from '../domain/hazard';
import type {
  AlertLogItem,
  ConnectionState,
  GasReading,
  HazardLevel,
  LoRaMetrics,
  SensorNode,
  SirenState,
  SolarPowerStatus,
  TelemetryEvent,
} from '../services/telemetry/types';

const MAX_LOG_ITEMS = 300;
const MAX_HISTORY_AGE_MS = 24 * 60 * 60_000;

export interface AckState {
  level: HazardLevel;
  at: number;
  nodeIds: string[];
}

export interface TelemetrySnapshot {
  openedAt: number;
  nodes: SensorNode[];
  nodesLoading: boolean;
  nodesError: string | null;
  connection: ConnectionState;
  readings: Record<string, GasReading>;
  loras: Record<string, LoRaMetrics>;
  powers: Record<string, SolarPowerStatus>;
  sirens: Record<string, SirenState>;
  historyByNode: Record<string, GasReading[]>;
  historyLoading: Record<string, boolean>;
  historyError: Record<string, string | null>;
  log: AlertLogItem[];
  lastAlertLatencyMs: number | null;
  lastGlobalLevel: HazardLevel;
  ackState: AckState | null;
  packetPulseAt: Record<string, number>;
  recentPacketTimestamps: number[];
}

export class TelemetryStore {
  private snapshot: TelemetrySnapshot;
  private listeners = new Set<() => void>();

  constructor() {
    const now = Date.now();
    this.snapshot = {
      openedAt: now,
      nodes: [],
      nodesLoading: true,
      nodesError: null,
      connection: { status: 'connecting', since: now },
      readings: {},
      loras: {},
      powers: {},
      sirens: {},
      historyByNode: {},
      historyLoading: {},
      historyError: {},
      log: [],
      lastAlertLatencyMs: null,
      lastGlobalLevel: 'aman',
      ackState: null,
      packetPulseAt: {},
      recentPacketTimestamps: [],
    };
  }

  getSnapshot = (): TelemetrySnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  setNodesLoading(): void {
    this.update({ ...this.snapshot, nodesLoading: true, nodesError: null });
  }

  setNodes(nodes: SensorNode[]): void {
    this.update({ ...this.snapshot, nodes, nodesLoading: false, nodesError: null });
  }

  setNodesError(message: string): void {
    this.update({ ...this.snapshot, nodesLoading: false, nodesError: message });
  }

  setHistoryLoading(nodeId: string, loading: boolean): void {
    this.update({
      ...this.snapshot,
      historyLoading: { ...this.snapshot.historyLoading, [nodeId]: loading },
      historyError: loading
        ? { ...this.snapshot.historyError, [nodeId]: null }
        : this.snapshot.historyError,
    });
  }

  setHistoryError(nodeId: string, message: string): void {
    this.update({
      ...this.snapshot,
      historyLoading: { ...this.snapshot.historyLoading, [nodeId]: false },
      historyError: { ...this.snapshot.historyError, [nodeId]: message },
    });
  }

  mergeHistory(nodeId: string, rows: GasReading[]): void {
    const existing = this.snapshot.historyByNode[nodeId] ?? [];
    const cutoff = Date.now() - MAX_HISTORY_AGE_MS;
    const byTs = new Map<number, GasReading>();
    for (const r of rows) {
      if (r.timestamp >= cutoff) byTs.set(r.timestamp, r);
    }
    for (const r of existing) {
      if (r.timestamp >= cutoff) byTs.set(r.timestamp, r);
    }
    const merged = Array.from(byTs.values()).sort((a, b) => a.timestamp - b.timestamp);
    this.update({
      ...this.snapshot,
      historyByNode: { ...this.snapshot.historyByNode, [nodeId]: merged },
      historyLoading: { ...this.snapshot.historyLoading, [nodeId]: false },
      historyError: { ...this.snapshot.historyError, [nodeId]: null },
    });
  }

  acknowledgeAlert(level: HazardLevel, nodeIds: string[]): void {
    this.update({
      ...this.snapshot,
      ackState: {
        level,
        at: Date.now(),
        nodeIds,
      },
    });
  }

  applyEvent(event: TelemetryEvent): void {
    const prev = this.snapshot;

    switch (event.type) {
      case 'connection': {
        this.update({ ...prev, connection: event.state });
        return;
      }
      case 'reading': {
        const r = event.reading;
        const nextReadings = { ...prev.readings, [r.nodeId]: r };
        const cutoff = r.receivedAt - MAX_HISTORY_AGE_MS;
        const prevHist = prev.historyByNode[r.nodeId] ?? [];
        const trimmedHist = prevHist.filter((item) => item.timestamp >= cutoff);
        trimmedHist.push(r);

        const oneMinAgo = r.receivedAt - 60_000;
        const nextPacketTimestamps = prev.recentPacketTimestamps.filter((ts) => ts >= oneMinAgo);
        nextPacketTimestamps.push(r.receivedAt);

        const computed = globalStatus(prev.nodes, nextReadings, prev.loras, r.receivedAt);
        let nextAck = prev.ackState;
        if (computed.level === 'aman') {
          nextAck = null;
        } else if (nextAck && LEVEL_ORDER[computed.level] > LEVEL_ORDER[nextAck.level]) {
          // Buka kembali banner jika eskalasi melebihi level yang sudah dikonfirmasi
          nextAck = null;
        }

        this.update({
          ...prev,
          readings: nextReadings,
          historyByNode: { ...prev.historyByNode, [r.nodeId]: trimmedHist },
          packetPulseAt: { ...prev.packetPulseAt, [r.nodeId]: r.receivedAt },
          recentPacketTimestamps: nextPacketTimestamps,
          lastGlobalLevel: computed.level,
          ackState: nextAck,
        });
        return;
      }
      case 'lora': {
        const m = event.metrics;
        this.update({
          ...prev,
          loras: { ...prev.loras, [m.nodeId]: m },
        });
        return;
      }
      case 'power': {
        const p = event.status;
        this.update({
          ...prev,
          powers: { ...prev.powers, [p.nodeId]: p },
        });
        return;
      }
      case 'siren': {
        const s = event.state;
        this.update({
          ...prev,
          sirens: { ...prev.sirens, [s.nodeId]: s },
        });
        return;
      }
      case 'log': {
        const item = event.item;
        const nextLog = [item, ...prev.log].slice(0, MAX_LOG_ITEMS);
        const nextLatency =
          item.latencyMs !== undefined && item.latencyMs !== null && (item.kind === 'alert' || item.kind === 'telegram')
            ? item.latencyMs
            : prev.lastAlertLatencyMs;
        this.update({
          ...prev,
          log: nextLog,
          lastAlertLatencyMs: nextLatency,
        });
        return;
      }
    }
  }

  private update(next: TelemetrySnapshot): void {
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

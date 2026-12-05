export type HazardLevel = 'aman' | 'waspada' | 'siaga' | 'awas';
export type GasKey = 'so2' | 'h2s' | 'co2';

export interface SensorNode {
  id: string;
  name: string;
  area: string;
  role: 'sensor' | 'gateway';
  schematic: { x: number; y: number }; // posisi % pada profil lintasan (0-100)
  hasSiren: boolean;
  hasLamp: boolean;
  uplink: string | null; // id hop berikutnya (mis. NODE-01 -> NODE-02 relay -> GW-01)
  linkDistanceKm: number | null;
  expectedIntervalMs: number;
}

export interface GasReading {
  nodeId: string;
  timestamp: number; // waktu sampel di node (epoch ms)
  receivedAt: number; // waktu tiba di dashboard (epoch ms)
  so2Ppm: number;
  h2sPpm: number;
  co2Ppm: number;
  temperatureC: number;
  humidityRh: number;
}

export interface LoRaMetrics {
  nodeId: string;
  rssiDbm: number;
  snrDb: number;
  packetDeliveryRate: number; // 0..1
  spreadingFactor: number;
  hopVia: string | null;
  linkDistanceKm: number | null;
  lastSeen: number;
}

export interface SolarPowerStatus {
  nodeId: string;
  batteryPercent: number;
  batteryVoltage: number;
  chargeState: 'charging' | 'discharging' | 'full' | 'fault';
  solarWatts: number;
  estimatedRuntimeHours: number;
  timestamp: number;
}

export type DeviceState = 'standby' | 'active' | 'test' | 'unknown';

export interface SirenState {
  nodeId: string;
  siren: DeviceState;
  lamp: DeviceState;
  mode: 'auto' | 'manual';
  suppressedUntil: number | null;
  lastChangedAt: number;
  reason: string | null;
}

export type RecipientGroup =
  | 'pos-pengamatan'
  | 'bksda'
  | 'bpbd'
  | 'pengelola-wisata'
  | 'penambang'
  | 'warga';

export interface AlertLogItem {
  id: string;
  timestamp: number;
  kind: 'alert' | 'telegram' | 'device' | 'system' | 'operator';
  level?: HazardLevel;
  nodeId?: string;
  title: string;
  detail?: string;
  telegram?: {
    recipient: RecipientGroup;
    status: 'sent' | 'queued' | 'failed';
    latencyMs: number | null;
    message: string;
  };
  latencyMs?: number | null;
}

export interface ConnectionState {
  status: 'connecting' | 'live' | 'error';
  since: number;
  message?: string;
}

export type TelemetryEvent =
  | { type: 'reading'; reading: GasReading }
  | { type: 'lora'; metrics: LoRaMetrics }
  | { type: 'power'; status: SolarPowerStatus }
  | { type: 'siren'; state: SirenState }
  | { type: 'log'; item: AlertLogItem }
  | { type: 'connection'; state: ConnectionState };

export type DeviceCommand =
  | { type: 'siren.test'; nodeId: string }
  | { type: 'siren.off'; nodeId: string }
  | { type: 'alert.acknowledge'; level: HazardLevel; nodeIds: string[] };

export interface TelemetryAdapter {
  readonly id: string;
  readonly label: string; // mis. 'Simulasi'
  connect(): Promise<void>;
  disconnect(): void;
  getNodes(): Promise<SensorNode[]>;
  getHistory(nodeId: string, from: number, to: number): Promise<GasReading[]>;
  subscribe(listener: (event: TelemetryEvent) => void): () => void;
  sendCommand(cmd: DeviceCommand): Promise<{ ok: boolean; message?: string }>;
}

export type ScenarioId = 'normal' | 'waspada' | 'darurat' | 'gangguan';

export interface ScenarioControl {
  listScenarios(): { id: ScenarioId; title: string; description: string }[];
  getScenario(): ScenarioId;
  setScenario(id: ScenarioId, opts?: { immediate?: boolean }): void;
  setGatewayFailure(failed: boolean): void;
}

export function isScenarioControl(adapter: unknown): adapter is ScenarioControl {
  if (!adapter || typeof adapter !== 'object') return false;
  const candidate = adapter as Partial<ScenarioControl>;
  return (
    typeof candidate.listScenarios === 'function' &&
    typeof candidate.getScenario === 'function' &&
    typeof candidate.setScenario === 'function' &&
    typeof candidate.setGatewayFailure === 'function'
  );
}

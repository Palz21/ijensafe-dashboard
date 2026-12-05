import { POWER_THRESHOLDS } from '../../../config/thresholds';
import type { GasReading, LoRaMetrics, SensorNode, SolarPowerStatus } from '../types';
import { SCENARIOS, type NodeTargetProfile } from './scenarios';

export interface NodeSimState {
  so2: number;
  h2s: number;
  co2: number;
  rssi: number;
  snr: number;
  pdr: number;
  sf: number;
  batteryPercent: number;
  readingCount: number;
  lastSentAt: number;
}

const SOC_VOLTAGE_TABLE: [number, number][] = [
  [0, 10.0],
  [10, 12.0],
  [20, 12.9],
  [50, 13.1],
  [100, 13.4],
];

export function voltageFromSoc(socPercent: number): number {
  const clamped = Math.max(0, Math.min(100, socPercent));
  for (let i = 0; i < SOC_VOLTAGE_TABLE.length - 1; i++) {
    const low = SOC_VOLTAGE_TABLE[i];
    const high = SOC_VOLTAGE_TABLE[i + 1];
    if (!low || !high) continue;
    if (clamped >= low[0] && clamped <= high[0]) {
      const t = (clamped - low[0]) / (high[0] - low[0]);
      return Number((low[1] + t * (high[1] - low[1])).toFixed(2));
    }
  }
  return 13.4;
}

export function getJakartaHourDecimal(epochMs: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(epochMs));
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hour + minute / 60;
}

export function diurnalTemperature(nodeId: string, epochMs: number): number {
  const hour = getJakartaHourDecimal(epochMs);
  // Puncak panas pukul 13.30 WIB, terdingin pukul 04.30 WIB
  const wave = Math.sin(((hour - 7.5) / 24) * Math.PI * 2);
  if (nodeId === 'NODE-04') {
    return Number((21 + wave * 4.8).toFixed(1));
  }
  if (nodeId === 'NODE-01') {
    // Dasar kawah sedikit lebih hangat karena aktivitas fumarol
    return Number((13.5 + wave * 4.5).toFixed(1));
  }
  return Number((11.5 + wave * 5.2).toFixed(1));
}

export function diurnalHumidity(nodeId: string, tempC: number): number {
  const base = nodeId === 'NODE-04' ? 84 : 88;
  const rh = Math.max(68, Math.min(97, base - (tempC - 14) * 1.1));
  return Number(rh.toFixed(0));
}

export function solarOutputWatts(epochMs: number, isGateway = false): number {
  const hour = getJakartaHourDecimal(epochMs);
  if (hour < 6 || hour > 17) return 0;
  const sunAngle = Math.sin(((hour - 6) / 11) * Math.PI);
  const peak = isGateway ? 42 : 18;
  return Number((Math.max(0, sunAngle) * peak).toFixed(1));
}

export function createInitialSimState(nodes: SensorNode[]): Record<string, NodeSimState> {
  const base = SCENARIOS.normal.nodes;
  const map: Record<string, NodeSimState> = {};
  const now = Date.now();
  for (const node of nodes) {
    const target = base[node.id];
    const defaultBattery =
      node.id === 'NODE-01'
        ? 82
        : node.id === 'NODE-02'
          ? 88
          : node.id === 'NODE-03'
            ? 91
            : node.id === 'NODE-04'
              ? 85
              : 94;
    map[node.id] = {
      so2: target?.so2 ?? 0.05,
      h2s: target?.h2s ?? 0.1,
      co2: target?.co2 ?? 440,
      rssi: target?.rssi ?? -95,
      snr: target?.snr ?? 2,
      pdr: target?.pdr ?? 0.98,
      sf: target?.sf ?? 9,
      batteryPercent: defaultBattery,
      readingCount: 0,
      lastSentAt: now,
    };
  }
  return map;
}

export function jitter(value: number, ratio: number, min = 0): number {
  const delta = (Math.random() * 2 - 1) * value * ratio;
  return Math.max(min, value + delta);
}

export function stepToward(current: number, target: number, alpha: number): number {
  return current + (target - current) * Math.min(1, Math.max(0, alpha));
}

export function buildGasReading(
  node: SensorNode,
  state: NodeSimState,
  target: NodeTargetProfile,
  alpha: number,
  now: number
): GasReading {
  state.so2 = stepToward(state.so2, target.so2, alpha);
  state.h2s = stepToward(state.h2s, target.h2s, alpha);
  state.co2 = stepToward(state.co2, target.co2, alpha);

  const so2Ppm = Number(jitter(state.so2, 0.08, 0.01).toFixed(2));
  const h2sPpm = Number(jitter(state.h2s, 0.08, 0.01).toFixed(2));
  const co2Ppm = Math.round(jitter(state.co2, 0.03, 390));

  const tempC = Number((diurnalTemperature(node.id, now) + (Math.random() - 0.5) * 0.4).toFixed(1));
  const rh = diurnalHumidity(node.id, tempC);

  // Node-01 memakai relay via Node-02 sehingga latensi simulasi lebih tinggi
  const baseLatency = node.uplink && node.uplink !== 'GW-01' ? 1650 : 950;
  const simulatedLatency = Math.round(baseLatency + Math.random() * 750);
  const sampledAt = now - simulatedLatency;

  return {
    nodeId: node.id,
    timestamp: sampledAt,
    receivedAt: now,
    so2Ppm,
    h2sPpm,
    co2Ppm,
    temperatureC: tempC,
    humidityRh: rh,
  };
}

export function buildLoRaMetrics(
  node: SensorNode,
  state: NodeSimState,
  target: NodeTargetProfile,
  alpha: number,
  now: number
): LoRaMetrics {
  state.rssi = stepToward(state.rssi, target.rssi, alpha);
  state.snr = stepToward(state.snr, target.snr, alpha);
  state.pdr = stepToward(state.pdr, target.pdr, alpha);
  state.sf = target.sf;

  return {
    nodeId: node.id,
    rssiDbm: Math.round(state.rssi + (Math.random() * 2 - 1) * 1.5),
    snrDb: Number((state.snr + (Math.random() * 2 - 1) * 0.6).toFixed(1)),
    packetDeliveryRate: Number(Math.max(0, Math.min(1, state.pdr)).toFixed(2)),
    spreadingFactor: state.sf,
    hopVia: node.uplink && node.uplink !== 'GW-01' ? node.uplink : null,
    linkDistanceKm: node.linkDistanceKm,
    lastSeen: now,
  };
}

export function buildSolarPower(
  node: SensorNode,
  state: NodeSimState,
  target: NodeTargetProfile | undefined,
  sirenActive: boolean,
  now: number
): SolarPowerStatus {
  const solarWatts = solarOutputWatts(now, node.role === 'gateway');
  const isDay = solarWatts > 1.5;

  if (target?.batteryTarget !== undefined) {
    state.batteryPercent = stepToward(state.batteryPercent, target.batteryTarget, 0.35);
  } else {
    const baselineSoc =
      node.id === 'NODE-01'
        ? 82
        : node.id === 'NODE-02'
          ? 88
          : node.id === 'NODE-03'
            ? 91
            : node.id === 'NODE-04'
              ? 85
              : 94;
    state.batteryPercent = stepToward(state.batteryPercent, baselineSoc, 0.2);
  }

  const soc = Math.max(5, Math.min(100, Math.round(state.batteryPercent)));
  const voltage = voltageFromSoc(soc);

  const loadWatts = (node.role === 'gateway' ? 4.2 : 1.5) + (sirenActive ? 25 : 0);
  const netCharging = solarWatts > loadWatts && target?.batteryTarget === undefined;
  const chargeState: SolarPowerStatus['chargeState'] =
    soc >= 98 && netCharging ? 'full' : netCharging ? 'charging' : 'discharging';

  const usableWh = POWER_THRESHOLDS.batteryCapacityWh * (soc / 100);
  const estimatedRuntimeHours = Number((usableWh / loadWatts).toFixed(1));

  return {
    nodeId: node.id,
    batteryPercent: soc,
    batteryVoltage: voltage,
    chargeState,
    solarWatts: target?.batteryTarget !== undefined ? 0 : isDay ? solarWatts : 0,
    estimatedRuntimeHours,
    timestamp: now,
  };
}

export function generateBackfillHistory(
  node: SensorNode,
  from: number,
  to: number,
  currentTarget: NodeTargetProfile
): GasReading[] {
  if (node.role === 'gateway') return [];
  const stepMs = 60_000; // resolusi 1 menit selama maksimal 24 jam
  const normal = SCENARIOS.normal.nodes[node.id] ?? {
    so2: 0.1,
    h2s: 0.2,
    co2: 450,
  };
  const points: GasReading[] = [];
  const tailWindowMs = 15 * 60_000;

  for (let ts = from; ts <= to; ts += stepMs) {
    const ageFromEnd = to - ts;
    const blend = ageFromEnd < tailWindowMs ? 1 - ageFromEnd / tailWindowMs : 0;

    // Sedikit variasi gelombang alami agar grafik historis terlihat realistis
    const naturalWave = Math.sin(ts / 1_800_000 + node.schematic.x) * 0.12;
    const baseSo2 = normal.so2 * (1 + naturalWave);
    const baseH2s = normal.h2s * (1 + naturalWave * 0.9);
    const baseCo2 = normal.co2 * (1 + naturalWave * 0.25);

    const so2Val = baseSo2 + (currentTarget.so2 - baseSo2) * blend;
    const h2sVal = baseH2s + (currentTarget.h2s - baseH2s) * blend;
    const co2Val = baseCo2 + (currentTarget.co2 - baseCo2) * blend;

    const tempC = diurnalTemperature(node.id, ts);
    const rh = diurnalHumidity(node.id, tempC);

    points.push({
      nodeId: node.id,
      timestamp: ts,
      receivedAt: ts + (node.uplink && node.uplink !== 'GW-01' ? 1800 : 1100),
      so2Ppm: Number(jitter(so2Val, 0.06, 0.01).toFixed(2)),
      h2sPpm: Number(jitter(h2sVal, 0.06, 0.01).toFixed(2)),
      co2Ppm: Math.round(jitter(co2Val, 0.02, 390)),
      temperatureC: tempC,
      humidityRh: rh,
    });
  }
  return points;
}

import {
  GAS_THRESHOLDS,
  LEVEL_ORDER,
  LORA_THRESHOLDS,
  SO2_HQ_REFERENCE_UG_M3,
  SO2_PPM_TO_UG_M3,
} from '../config/thresholds';
import type {
  GasKey,
  GasReading,
  HazardLevel,
  LoRaMetrics,
  SensorNode,
} from '../services/telemetry/types';

export function levelForGas(gas: GasKey, value: number): HazardLevel {
  const t = GAS_THRESHOLDS[gas];
  if (value >= t.awas) return 'awas';
  if (value >= t.siaga) return 'siaga';
  if (value >= t.waspada) return 'waspada';
  return 'aman';
}

export function nodeLevel(reading: GasReading | undefined): HazardLevel {
  if (!reading) return 'aman';
  const levels: HazardLevel[] = [
    levelForGas('so2', reading.so2Ppm),
    levelForGas('h2s', reading.h2sPpm),
    levelForGas('co2', reading.co2Ppm),
  ];
  let max: HazardLevel = 'aman';
  for (const lvl of levels) {
    if (LEVEL_ORDER[lvl] > LEVEL_ORDER[max]) max = lvl;
  }
  return max;
}

export function maxLevel(a: HazardLevel, b: HazardLevel): HazardLevel {
  return LEVEL_ORDER[a] >= LEVEL_ORDER[b] ? a : b;
}

export function isNodeOffline(
  node: SensorNode,
  lora: LoRaMetrics | undefined,
  now: number
): boolean {
  if (node.role === 'gateway') return false;
  if (!lora) return false;
  return now - lora.lastSeen > LORA_THRESHOLDS.offlineMultiplier * node.expectedIntervalMs;
}

export interface GasTrigger {
  nodeId: string;
  gas: GasKey;
  value: number;
  level: HazardLevel;
}

export interface GlobalStatusResult {
  level: HazardLevel;
  trigger: GasTrigger | null;
  highest: GasTrigger | null;
  affectedNodeIds: string[];
  offlineNodeIds: string[];
  latestReceivedAt: number | null;
  latestDataLatencyMs: number | null;
}

export function globalStatus(
  nodes: SensorNode[],
  readings: Record<string, GasReading>,
  loras: Record<string, LoRaMetrics>,
  now: number
): GlobalStatusResult {
  let highestLevel: HazardLevel = 'aman';
  let trigger: GasTrigger | null = null;
  let highest: GasTrigger | null = null;
  const affectedNodeIds: string[] = [];
  const offlineNodeIds: string[] = [];
  let latestReceivedAt: number | null = null;
  let latestDataLatencyMs: number | null = null;

  for (const node of nodes) {
    if (node.role === 'gateway') continue;
    const lora = loras[node.id];
    const offline = isNodeOffline(node, lora, now);
    if (offline) {
      offlineNodeIds.push(node.id);
      continue;
    }

    const r = readings[node.id];
    if (!r) continue;

    if (latestReceivedAt === null || r.receivedAt > latestReceivedAt) {
      latestReceivedAt = r.receivedAt;
      latestDataLatencyMs = Math.max(0, r.receivedAt - r.timestamp);
    }

    const candidates: { gas: GasKey; value: number; ratio: number }[] = [
      { gas: 'so2', value: r.so2Ppm, ratio: r.so2Ppm / GAS_THRESHOLDS.so2.waspada },
      { gas: 'h2s', value: r.h2sPpm, ratio: r.h2sPpm / GAS_THRESHOLDS.h2s.waspada },
      { gas: 'co2', value: r.co2Ppm, ratio: r.co2Ppm / GAS_THRESHOLDS.co2.waspada },
    ];

    let nodeMax: HazardLevel = 'aman';
    for (const c of candidates) {
      const lvl = levelForGas(c.gas, c.value);
      if (LEVEL_ORDER[lvl] > LEVEL_ORDER[nodeMax]) {
        nodeMax = lvl;
      }

      if (
        !highest ||
        LEVEL_ORDER[lvl] > LEVEL_ORDER[highest.level] ||
        (LEVEL_ORDER[lvl] === LEVEL_ORDER[highest.level] &&
          c.ratio > highest.value / GAS_THRESHOLDS[highest.gas].waspada)
      ) {
        highest = { nodeId: node.id, gas: c.gas, value: c.value, level: lvl };
      }

      if (lvl !== 'aman') {
        if (
          !trigger ||
          LEVEL_ORDER[lvl] > LEVEL_ORDER[trigger.level] ||
          (LEVEL_ORDER[lvl] === LEVEL_ORDER[trigger.level] &&
            c.ratio > trigger.value / GAS_THRESHOLDS[trigger.gas].waspada)
        ) {
          trigger = { nodeId: node.id, gas: c.gas, value: c.value, level: lvl };
        }
      }
    }

    if (nodeMax !== 'aman') {
      affectedNodeIds.push(node.id);
    }
    if (LEVEL_ORDER[nodeMax] > LEVEL_ORDER[highestLevel]) {
      highestLevel = nodeMax;
    }
  }

  return {
    level: highestLevel,
    trigger,
    highest,
    affectedNodeIds,
    offlineNodeIds,
    latestReceivedAt,
    latestDataLatencyMs,
  };
}

export function accessRecommendation(level: HazardLevel): {
  title: string;
  action: string;
} {
  switch (level) {
    case 'aman':
      return {
        title: 'Buka normal',
        action: 'Pendakian dan aktivitas belerang berjalan seperti biasa.',
      };
    case 'waspada':
      return {
        title: 'Pembatasan dasar kawah',
        action: 'Larang turun ke dasar kawah; gunakan masker gas di bibir kawah.',
      };
    case 'siaga':
      return {
        title: 'Tutup pendakian',
        action: 'Hentikan akses menuju kawah dan siapkan evakuasi di Pos Bunder.',
      };
    case 'awas':
      return {
        title: 'Tutup pendakian',
        action: 'Evakuasi segera dari area kawah menuju Pos Paltuding.',
      };
  }
}

export function hazardQuotient(history: GasReading[], fallbackReading?: GasReading): number {
  const now = Date.now();
  const tenMinAgo = now - 10 * 60_000;
  const recent = history.filter((r) => r.timestamp >= tenMinAgo);
  let meanSo2 = 0;
  if (recent.length > 0) {
    meanSo2 = recent.reduce((acc, item) => acc + item.so2Ppm, 0) / recent.length;
  } else if (fallbackReading) {
    meanSo2 = fallbackReading.so2Ppm;
  }
  const ugM3 = meanSo2 * SO2_PPM_TO_UG_M3;
  return ugM3 / SO2_HQ_REFERENCE_UG_M3;
}

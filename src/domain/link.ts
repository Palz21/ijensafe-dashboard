import { LORA_THRESHOLDS, POWER_THRESHOLDS } from '../config/thresholds';
import type { LoRaMetrics, SensorNode, SolarPowerStatus } from '../services/telemetry/types';
import { isNodeOffline } from './hazard';

export type LinkQuality = 'baik' | 'sedang' | 'lemah' | 'offline';

export function evaluateLinkQuality(
  node: SensorNode,
  lora: LoRaMetrics | undefined,
  now: number
): LinkQuality {
  if (!lora) return 'offline';
  if (isNodeOffline(node, lora, now)) return 'offline';

  if (
    lora.rssiDbm < LORA_THRESHOLDS.rssiWarnMin ||
    lora.snrDb < LORA_THRESHOLDS.snrWarnMin ||
    lora.packetDeliveryRate < LORA_THRESHOLDS.pdrWarnMin
  ) {
    return 'lemah';
  }
  if (lora.rssiDbm < LORA_THRESHOLDS.rssiGoodMin) {
    return 'sedang';
  }
  return 'baik';
}

export function linkQualityLabel(quality: LinkQuality): string {
  switch (quality) {
    case 'baik':
      return 'Baik';
    case 'sedang':
      return 'Sedang';
    case 'lemah':
      return 'Lemah';
    case 'offline':
      return 'Offline';
  }
}

export function isBatteryLow(power: SolarPowerStatus | undefined): boolean {
  if (!power) return false;
  return power.batteryPercent < POWER_THRESHOLDS.batteryLowPercent;
}

export function chargeStateLabel(state: SolarPowerStatus['chargeState']): string {
  switch (state) {
    case 'charging':
      return 'Mengisi';
    case 'full':
      return 'Penuh';
    case 'discharging':
      return 'Tidak mengisi';
    case 'fault':
      return 'Gangguan';
  }
}

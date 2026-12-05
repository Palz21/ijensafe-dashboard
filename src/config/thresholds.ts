// Nilai awal dari batas paparan kerja NIOSH/OSHA dan pedoman WHO;
// wajib disahkan bersama Pos Pengamatan Gunung Ijen (PVMBG), BKSDA, dan BPBD sebelum dipakai operasional.

import type { GasKey, HazardLevel } from '../services/telemetry/types';

export interface GasThresholdConfig {
  key: GasKey;
  label: string;
  unit: string;
  waspada: number;
  siaga: number;
  awas: number;
  maxScale: number;
  referenceNote: string;
}

export const GAS_THRESHOLDS: Record<GasKey, GasThresholdConfig> = {
  so2: {
    key: 'so2',
    label: 'Sulfur dioksida',
    unit: 'ppm',
    waspada: 2, // NIOSH REL TWA
    siaga: 5, // NIOSH STEL / OSHA PEL
    awas: 10,
    maxScale: 12.5,
    referenceNote: 'NIOSH REL 2 ppm, OSHA PEL 5 ppm',
  },
  h2s: {
    key: 'h2s',
    label: 'Hidrogen sulfida',
    unit: 'ppm',
    waspada: 5,
    siaga: 10, // NIOSH ceiling
    awas: 20, // OSHA ceiling
    maxScale: 25,
    referenceNote: 'NIOSH ceiling 10 ppm, OSHA ceiling 20 ppm',
  },
  co2: {
    key: 'co2',
    label: 'Karbon dioksida (NDIR)',
    unit: 'ppm',
    waspada: 5000, // OSHA PEL
    siaga: 15000,
    awas: 30000, // NIOSH STEL
    maxScale: 37500,
    referenceNote: 'OSHA PEL 5.000 ppm, NIOSH STEL 30.000 ppm',
  },
};

export const SO2_HQ_REFERENCE_UG_M3 = 500; // WHO 10-minute guideline
export const SO2_PPM_TO_UG_M3 = 2620; // 1 ppm SO2 pada 25 C, 1 atm

export const LORA_THRESHOLDS = {
  rssiGoodMin: -100,
  rssiWarnMin: -115,
  snrWarnMin: -10,
  pdrWarnMin: 0.8,
  offlineMultiplier: 3, // offline jika now - lastSeen > 3 * expectedIntervalMs
};

export const POWER_THRESHOLDS = {
  batteryLowPercent: 20,
  batteryNominalVoltage: 12.8,
  batteryCapacityWh: 256, // LiFePO4 12,8 V 20 Ah
};

export const LEVEL_ORDER: Record<HazardLevel, number> = {
  aman: 0,
  waspada: 1,
  siaga: 2,
  awas: 3,
};

export const LEVEL_LABEL: Record<HazardLevel, string> = {
  aman: 'AMAN',
  waspada: 'WASPADA',
  siaga: 'SIAGA',
  awas: 'AWAS',
};

import type { ScenarioId } from '../types';

export interface NodeTargetProfile {
  so2: number;
  h2s: number;
  co2: number;
  rssi: number;
  snr: number;
  pdr: number;
  sf: number;
  batteryTarget?: number;
  offlineAfterMs?: number;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  description: string;
  rampDurationMs: number;
  nodes: Record<string, NodeTargetProfile>;
}

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  normal: {
    id: 'normal',
    title: 'Normal',
    description:
      'Konsentrasi gas di seluruh titik pantau di bawah batas waspada. Akses wisata buka normal dan link LoRa stabil.',
    rampDurationMs: 24000,
    nodes: {
      'NODE-01': { so2: 0.95, h2s: 1.8, co2: 980, rssi: -108, snr: -1.5, pdr: 0.96, sf: 10 },
      'NODE-02': { so2: 0.38, h2s: 0.6, co2: 560, rssi: -99, snr: 1.8, pdr: 0.98, sf: 9 },
      'NODE-03': { so2: 0.06, h2s: 0.12, co2: 445, rssi: -89, snr: 4.5, pdr: 0.99, sf: 9 },
      'NODE-04': { so2: 0.03, h2s: 0.06, co2: 432, rssi: -111, snr: -3.0, pdr: 0.95, sf: 10 },
    },
  },
  waspada: {
    id: 'waspada',
    title: 'Waspada: SO2 dan H2S naik di dasar kawah',
    description:
      'Paparan SO2 (3-4 ppm) dan H2S (6-8 ppm) meningkat di dasar kawah. Rekomendasi pembatasan dasar kawah dan notifikasi Telegram ke petugas.',
    rampDurationMs: 20000,
    nodes: {
      'NODE-01': { so2: 3.6, h2s: 7.2, co2: 2400, rssi: -109, snr: -2.0, pdr: 0.96, sf: 10 },
      'NODE-02': { so2: 1.35, h2s: 2.1, co2: 720, rssi: -100, snr: 1.2, pdr: 0.98, sf: 9 },
      'NODE-03': { so2: 0.14, h2s: 0.25, co2: 470, rssi: -89, snr: 4.2, pdr: 0.99, sf: 9 },
      'NODE-04': { so2: 0.04, h2s: 0.08, co2: 438, rssi: -111, snr: -3.1, pdr: 0.95, sf: 10 },
    },
  },
  darurat: {
    id: 'darurat',
    title: 'Darurat semburan gas',
    description:
      'Semburan gas beracun di dasar kawah (SO2 > 22 ppm, H2S > 25 ppm, CO2 > 30.000 ppm). Sirene, lampu peringatan, dan siaran Telegram ke 6 grup aktif.',
    rampDurationMs: 6000,
    nodes: {
      'NODE-01': { so2: 24.8, h2s: 31.0, co2: 34200, rssi: -108, snr: -1.8, pdr: 0.96, sf: 10 },
      'NODE-02': { so2: 7.4, h2s: 8.6, co2: 4800, rssi: -99, snr: 1.6, pdr: 0.98, sf: 9 },
      'NODE-03': { so2: 2.4, h2s: 2.8, co2: 1350, rssi: -90, snr: 4.0, pdr: 0.99, sf: 9 },
      'NODE-04': { so2: 0.18, h2s: 0.22, co2: 495, rssi: -110, snr: -2.8, pdr: 0.96, sf: 10 },
    },
  },
  gangguan: {
    id: 'gangguan',
    title: 'Gangguan sinyal LoRa dan baterai rendah',
    description:
      'NODE-03 mengalami penurunan sinyal LoRa lalu berhenti mengirim paket (offline), sementara baterai panel surya NODE-04 turun ke 14%.',
    rampDurationMs: 8000,
    nodes: {
      'NODE-01': { so2: 0.9, h2s: 1.7, co2: 960, rssi: -109, snr: -2.0, pdr: 0.96, sf: 10 },
      'NODE-02': { so2: 0.36, h2s: 0.55, co2: 550, rssi: -101, snr: 0.8, pdr: 0.97, sf: 9 },
      'NODE-03': {
        so2: 0.06,
        h2s: 0.12,
        co2: 445,
        rssi: -124,
        snr: -16.0,
        pdr: 0.35,
        sf: 12,
        offlineAfterMs: 6000,
      },
      'NODE-04': {
        so2: 0.03,
        h2s: 0.06,
        co2: 430,
        rssi: -112,
        snr: -4.0,
        pdr: 0.94,
        sf: 10,
        batteryTarget: 14,
      },
    },
  },
};

export const SCENARIO_LIST = [
  SCENARIOS.normal,
  SCENARIOS.waspada,
  SCENARIOS.darurat,
  SCENARIOS.gangguan,
];

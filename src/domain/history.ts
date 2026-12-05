import type { GasKey, GasReading } from '../services/telemetry/types';

export type HistoryRange = '1h' | '6h' | '24h';

export interface ChartBucketPoint {
  timestamp: number;
  so2Ppm: number;
  h2sPpm: number;
  co2Ppm: number;
  count: number;
}

export function rangeDurationMs(range: HistoryRange): number {
  switch (range) {
    case '1h':
      return 60 * 60_000;
    case '6h':
      return 6 * 60 * 60_000;
    case '24h':
      return 24 * 60 * 60_000;
  }
}

export function bucketSizeMs(range: HistoryRange): number {
  switch (range) {
    case '1h':
      return 30_000; // 30 detik
    case '6h':
      return 3 * 60_000; // 3 menit
    case '24h':
      return 12 * 60_000; // 12 menit
  }
}

export function bucketLabel(range: HistoryRange): string {
  switch (range) {
    case '1h':
      return 'Nilai maksimum per 30 detik';
    case '6h':
      return 'Nilai maksimum per 3 menit';
    case '24h':
      return 'Nilai maksimum per 12 menit';
  }
}

export function rangeTitleLabel(range: HistoryRange): string {
  switch (range) {
    case '1h':
      return '1 jam terakhir';
    case '6h':
      return '6 jam terakhir';
    case '24h':
      return '24 jam terakhir';
  }
}

/**
 * Downsample dengan mempertahankan nilai MAKSIMUM per bucket agar puncak bahaya tidak hilang.
 */
export function downsampleMaxBuckets(
  readings: GasReading[],
  range: HistoryRange,
  now: number
): ChartBucketPoint[] {
  const from = now - rangeDurationMs(range);
  const bucketMs = bucketSizeMs(range);
  const filtered = readings.filter((r) => r.timestamp >= from && r.timestamp <= now);
  if (filtered.length === 0) return [];

  const buckets = new Map<number, ChartBucketPoint>();

  for (const r of filtered) {
    const key = Math.floor(r.timestamp / bucketMs) * bucketMs;
    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        timestamp: key,
        so2Ppm: r.so2Ppm,
        h2sPpm: r.h2sPpm,
        co2Ppm: r.co2Ppm,
        count: 1,
      });
    } else {
      existing.so2Ppm = Math.max(existing.so2Ppm, r.so2Ppm);
      existing.h2sPpm = Math.max(existing.h2sPpm, r.h2sPpm);
      existing.co2Ppm = Math.max(existing.co2Ppm, r.co2Ppm);
      existing.count += 1;
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.timestamp - b.timestamp);
}

export function gasValueFromReading(r: Pick<GasReading, 'so2Ppm' | 'h2sPpm' | 'co2Ppm'>, gas: GasKey): number {
  switch (gas) {
    case 'so2':
      return r.so2Ppm;
    case 'h2s':
      return r.h2sPpm;
    case 'co2':
      return r.co2Ppm;
  }
}

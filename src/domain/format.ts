import type { GasKey } from '../services/telemetry/types';

const timeWithSecondsFmt = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const timeShortFmt = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatTimeWib(epochMs: number | null | undefined, withSeconds = true): string {
  if (epochMs === null || epochMs === undefined || Number.isNaN(epochMs)) return '-';
  const formatted = withSeconds
    ? timeWithSecondsFmt.format(new Date(epochMs))
    : timeShortFmt.format(new Date(epochMs));
  return `${formatted} WIB`;
}

export function formatNumberId(value: number, fractionDigits = 1): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatGasValue(gas: GasKey, value: number): string {
  if (gas === 'co2') {
    return new Intl.NumberFormat('id-ID', {
      maximumFractionDigits: 0,
    }).format(Math.round(value));
  }
  const digits = value >= 10 ? 1 : 2;
  return formatNumberId(value, digits);
}

export function formatLatencySec(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '-';
  const sec = Math.max(0, ms) / 1000;
  return `${formatNumberId(sec, 1)} dtk`;
}

export function formatRelativeAge(epochMs: number | null | undefined, now: number): string {
  if (epochMs === null || epochMs === undefined) return 'belum ada data';
  const diffSec = Math.max(0, Math.floor((now - epochMs) / 1000));
  if (diffSec < 5) return 'baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHours = Math.floor(diffMin / 60);
  return `${diffHours} jam lalu`;
}

export function formatRuntimeHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0 jam';
  if (hours >= 48) {
    const days = Math.round(hours / 24);
    return `± ${days} hari`;
  }
  return `${Math.round(hours)} jam`;
}

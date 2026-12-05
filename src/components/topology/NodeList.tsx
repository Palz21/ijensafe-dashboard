import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  RadioTower,
  SignalHigh,
  SignalLow,
  SignalMedium,
  SignalZero,
} from 'lucide-react';
import { LEVEL_ORDER } from '../../config/thresholds';
import { formatGasValue, formatRelativeAge } from '../../domain/format';
import { isNodeOffline, nodeLevel } from '../../domain/hazard';
import { evaluateLinkQuality, isBatteryLow } from '../../domain/link';
import type {
  GasReading,
  LoRaMetrics,
  SensorNode,
  SolarPowerStatus,
} from '../../services/telemetry/types';
import { GasLabel } from '../common/GasLabel';
import { StatusChip } from '../common/StatusChip';

interface NodeListProps {
  nodes: SensorNode[];
  readings: Record<string, GasReading>;
  loras: Record<string, LoRaMetrics>;
  powers: Record<string, SolarPowerStatus>;
  packetPulseAt: Record<string, number>;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  now: number;
}

export function NodeList({
  nodes,
  readings,
  loras,
  powers,
  packetPulseAt,
  selectedNodeId,
  onSelectNode,
  now,
}: NodeListProps) {
  const sorted = [...nodes].sort((a, b) => {
    if (a.role === 'gateway' && b.role !== 'gateway') return 1;
    if (b.role === 'gateway' && a.role !== 'gateway') return -1;
    const offA = isNodeOffline(a, loras[a.id], now);
    const offB = isNodeOffline(b, loras[b.id], now);
    if (offA !== offB) return offA ? -1 : 1;
    const lvlA = LEVEL_ORDER[nodeLevel(readings[a.id])];
    const lvlB = LEVEL_ORDER[nodeLevel(readings[b.id])];
    if (lvlA !== lvlB) return lvlB - lvlA;
    return a.id.localeCompare(b.id);
  });

  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-1">
      {sorted.map((node) => {
        const isGateway = node.role === 'gateway';
        const reading = readings[node.id];
        const lora = loras[node.id];
        const power = powers[node.id];
        const offline = isNodeOffline(node, lora, now);
        const level = offline ? 'offline' : nodeLevel(reading);
        const quality = evaluateLinkQuality(node, lora, now);
        const lowBatt = isBatteryLow(power);
        const selected = selectedNodeId === node.id;
        const justArrived = now - (packetPulseAt[node.id] ?? 0) < 900;

        const SignalIcon =
          quality === 'offline'
            ? SignalZero
            : quality === 'lemah'
              ? SignalLow
              : quality === 'sedang'
                ? SignalMedium
                : SignalHigh;

        const BattIcon =
          power?.chargeState === 'charging'
            ? BatteryCharging
            : lowBatt
              ? BatteryLow
              : (power?.batteryPercent ?? 100) >= 75
                ? BatteryFull
                : BatteryMedium;

        return (
          <button
            key={node.id}
            type="button"
            onClick={() => onSelectNode(node.id)}
            aria-pressed={selected}
            className={`flex min-h-[44px] w-full flex-col gap-2 rounded-[10px] border p-3 text-left transition-colors active:scale-[0.99] ${
              selected
                ? 'border-accent bg-accent-tint'
                : 'border-line bg-surface-2 hover:border-line-strong hover:bg-surface'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {isGateway ? (
                  <span className="inline-flex items-center gap-1 rounded-[6px] border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-ink">
                    <RadioTower size={14} strokeWidth={2} className="text-accent" aria-hidden="true" />
                    <span>Gateway</span>
                  </span>
                ) : (
                  <StatusChip level={level} variant={level === 'aman' ? 'tint' : 'fill'} />
                )}
                <span className="num shrink-0 whitespace-nowrap text-xs font-bold text-ink">
                  {node.id}
                </span>
                <span className="min-w-0 truncate text-sm font-semibold text-ink">{node.name}</span>
              </div>

              <div className="flex shrink-0 items-center gap-2 text-xs text-ink-muted">
                {!isGateway && (
                  <SignalIcon
                    size={15}
                    strokeWidth={2}
                    className={
                      quality === 'offline'
                        ? 'text-st-nodata-fg'
                        : quality === 'lemah'
                          ? 'text-st-waspada-fg'
                          : 'text-ink-muted'
                    }
                    aria-hidden="true"
                  />
                )}
                {power && (
                  <BattIcon
                    size={15}
                    strokeWidth={2}
                    className={lowBatt ? 'text-st-awas-fg' : 'text-ink-muted'}
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>

            {isGateway ? (
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Penerima utama jaringan LoRa & gerbang notifikasi Telegram</span>
                {power && (
                  <span className="num font-medium">Baterai {power.batteryPercent}%</span>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-ink">
                  <span>
                    <GasLabel gas="so2" className="text-ink-muted" />{' '}
                    <span className="num font-semibold">
                      {reading ? formatGasValue('so2', reading.so2Ppm) : '-'}
                    </span>{' '}
                    <span className="text-ink-subtle">ppm</span>
                  </span>
                  <span>
                    <GasLabel gas="h2s" className="text-ink-muted" />{' '}
                    <span className="num font-semibold">
                      {reading ? formatGasValue('h2s', reading.h2sPpm) : '-'}
                    </span>{' '}
                    <span className="text-ink-subtle">ppm</span>
                  </span>
                  <span>
                    <GasLabel gas="co2" className="text-ink-muted" />{' '}
                    <span className="num font-semibold">
                      {reading ? formatGasValue('co2', reading.co2Ppm) : '-'}
                    </span>{' '}
                    <span className="text-ink-subtle">ppm</span>
                  </span>
                </div>

                <span
                  className={`num transition-colors duration-200 ${
                    offline
                      ? 'font-semibold text-st-nodata-fg'
                      : justArrived
                        ? 'font-semibold text-accent'
                        : 'text-ink-subtle'
                  }`}
                >
                  {offline
                    ? `terakhir ${formatRelativeAge(lora?.lastSeen, now)}`
                    : lora
                      ? `terlihat ${formatRelativeAge(lora.lastSeen, now)}`
                      : 'menunggu paket'}
                </span>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

import {
  Droplets,
  Minus,
  Thermometer,
  TrendingDown,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import { GAS_THRESHOLDS } from '../../config/thresholds';
import {
  formatGasValue,
  formatLatencySec,
  formatNumberId,
  formatTimeWib,
} from '../../domain/format';
import {
  hazardQuotient,
  isNodeOffline,
  levelForGas,
  nodeLevel,
} from '../../domain/hazard';
import { gasValueFromReading } from '../../domain/history';
import type {
  GasKey,
  GasReading,
  LoRaMetrics,
  SensorNode,
} from '../../services/telemetry/types';
import { GasLabel } from '../common/GasLabel';
import { LevelLadder } from '../common/LevelLadder';
import { StatusChip } from '../common/StatusChip';
import { GasGauge } from './GasGauge';

interface NodeDetailProps {
  node: SensorNode;
  reading: GasReading | undefined;
  lora: LoRaMetrics | undefined;
  history: GasReading[];
  now: number;
}

const GAS_ORDER: GasKey[] = ['so2', 'h2s', 'co2'];

function computeTenMinuteDelta(
  gas: GasKey,
  current: GasReading | undefined,
  history: GasReading[]
): { direction: 'up' | 'down' | 'flat'; diff: number } | null {
  if (!current || history.length < 2) return null;
  const targetTs = current.timestamp - 10 * 60_000;
  let closest: GasReading | undefined;
  let minDist = Infinity;
  for (const r of history) {
    if (r.timestamp >= current.timestamp - 30_000) continue;
    const dist = Math.abs(r.timestamp - targetTs);
    if (dist < minDist) {
      minDist = dist;
      closest = r;
    }
  }
  if (!closest) return null;
  const curVal = gasValueFromReading(current, gas);
  const oldVal = gasValueFromReading(closest, gas);
  const diff = curVal - oldVal;
  const threshold = gas === 'co2' ? 25 : 0.08;
  if (Math.abs(diff) < threshold) return { direction: 'flat', diff: 0 };
  return { direction: diff > 0 ? 'up' : 'down', diff: Math.abs(diff) };
}

export function NodeDetail({ node, reading, lora, history, now }: NodeDetailProps) {
  const offline = isNodeOffline(node, lora, now);
  const waiting = !reading && !offline;
  const overallLevel = offline || waiting ? 'offline' : nodeLevel(reading);
  const hq = reading ? hazardQuotient(history, reading) : null;

  return (
    <section
      id="detail-node"
      aria-labelledby="detail-node-heading"
      className="scroll-mt-[68px] rounded-[12px] border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="detail-node-heading" className="text-lg font-bold text-ink">
              {node.id} · {node.name}
            </h2>
            <LevelLadder level={overallLevel} size="md" />
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {reading ? (
              <>
                Sampel sensor pukul{' '}
                <span className="num font-medium">{formatTimeWib(reading.timestamp)}</span>
                {' · '}Tunda data{' '}
                <span className="num font-medium">
                  {formatLatencySec(reading.receivedAt - reading.timestamp)}
                </span>
              </>
            ) : (
              'Menunggu paket pembacaan dari node sensor.'
            )}
          </p>
        </div>

        {waiting ? (
          <span className="inline-flex items-center rounded-[6px] border border-line bg-surface-2 px-2 py-0.5 text-xs font-semibold text-ink-muted">
            MENUNGGU
          </span>
        ) : (
          <StatusChip level={overallLevel} variant={overallLevel === 'aman' ? 'tint' : 'fill'} />
        )}
      </div>

      {offline && (
        <div
          role="status"
          className="mt-3.5 flex items-center gap-2 rounded-[8px] border border-line-strong bg-st-nodata-tint px-3 py-2 text-xs font-medium text-ink"
        >
          <WifiOff size={16} strokeWidth={2} className="shrink-0 text-st-nodata-fg" aria-hidden="true" />
          <span>
            Tidak ada data sejak{' '}
            <span className="num font-semibold">{formatTimeWib(lora?.lastSeen)}</span>. Angka di
            bawah adalah pembacaan terakhir.
          </span>
        </div>
      )}

      {/* Tiga baris telemetri gas (disusun hierarkis, bukan 3 kartu seragam) */}
      <div className={`mt-4 divide-y divide-line ${offline ? 'opacity-65' : ''}`}>
        {GAS_ORDER.map((gasKey) => {
          const cfg = GAS_THRESHOLDS[gasKey];
          const val = reading ? gasValueFromReading(reading, gasKey) : undefined;
          const gasLevel = val !== undefined ? levelForGas(gasKey, val) : 'aman';
          const delta = computeTenMinuteDelta(gasKey, reading, history);

          return (
            <div key={gasKey} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-bold text-ink">
                    <GasLabel gas={gasKey} />
                  </span>
                  <span className="text-xs text-ink-muted">{cfg.label}</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="num text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
                    {val !== undefined ? formatGasValue(gasKey, val) : '-'}{' '}
                    <span className="text-sm font-normal text-ink-muted">{cfg.unit}</span>
                  </div>
                  {val !== undefined && (
                    <StatusChip
                      level={offline ? 'offline' : gasLevel}
                      variant={gasLevel === 'aman' || offline ? 'tint' : 'fill'}
                    />
                  )}
                </div>
              </div>

              <div className="mt-2.5">
                <GasGauge gas={gasKey} value={val} offline={offline} />
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
                <div className="flex items-center gap-1.5 text-ink-muted">
                  {delta ? (
                    delta.direction === 'up' ? (
                      <>
                        <TrendingUp
                          size={14}
                          strokeWidth={2}
                          className="text-st-siaga-fg"
                          aria-hidden="true"
                        />
                        <span>
                          naik{' '}
                          <span className="num font-medium text-ink">
                            {formatGasValue(gasKey, delta.diff)} ppm
                          </span>{' '}
                          dalam 10 mnt
                        </span>
                      </>
                    ) : delta.direction === 'down' ? (
                      <>
                        <TrendingDown
                          size={14}
                          strokeWidth={2}
                          className="text-st-aman-fg"
                          aria-hidden="true"
                        />
                        <span>
                          turun{' '}
                          <span className="num font-medium text-ink">
                            {formatGasValue(gasKey, delta.diff)} ppm
                          </span>{' '}
                          dalam 10 mnt
                        </span>
                      </>
                    ) : (
                      <>
                        <Minus size={14} strokeWidth={2} aria-hidden="true" />
                        <span>stabil dalam 10 mnt</span>
                      </>
                    )
                  ) : (
                    <span>Tren 10 menit sedang dikumpulkan</span>
                  )}
                </div>

                <span className="text-ink-subtle">Acuan: {cfg.referenceNote}</span>
              </div>

              {gasKey === 'so2' && hq !== null && (
                <div className="mt-2 rounded-[8px] border border-line bg-surface-2 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">
                      Hazard Quotient (HQ) <span className="num">{formatNumberId(hq, 1)}</span>{' '}
                      <span className="font-normal text-ink-muted">(acuan WHO 10 menit: 500 ug/m3)</span>
                    </span>
                    <span
                      className={`font-semibold ${
                        hq > 1 ? 'text-st-awas-fg' : 'text-st-aman-fg'
                      }`}
                    >
                      {hq > 1
                        ? 'Paparan berulang berisiko bagi kesehatan. Gunakan masker gas.'
                        : 'Di bawah ambang paparan 10 menit.'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Baris sekunder: suhu & kelembapan */}
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3.5 sm:grid-cols-4">
        <div className="flex items-center gap-2">
          <Thermometer size={16} strokeWidth={2} className="text-ink-muted" aria-hidden="true" />
          <div>
            <dt className="text-xs text-ink-muted">Suhu udara</dt>
            <dd className="num text-sm font-semibold text-ink">
              {reading ? `${formatNumberId(reading.temperatureC, 1)} °C` : '-'}
            </dd>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Droplets size={16} strokeWidth={2} className="text-ink-muted" aria-hidden="true" />
          <div>
            <dt className="text-xs text-ink-muted">Kelembapan</dt>
            <dd className="num text-sm font-semibold text-ink">
              {reading ? `${Math.round(reading.humidityRh)} % RH` : '-'}
            </dd>
          </div>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Jarak link</dt>
          <dd className="num text-sm font-semibold text-ink">
            {node.linkDistanceKm !== null
              ? `± ${formatNumberId(node.linkDistanceKm, 1)} km`
              : '-'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Jalur LoRa</dt>
          <dd className="num text-sm font-semibold text-ink">
            {node.uplink ? `via ${node.uplink}` : 'Langsung'}
          </dd>
        </div>
      </dl>
    </section>
  );
}

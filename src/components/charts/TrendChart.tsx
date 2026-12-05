import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GAS_THRESHOLDS, LEVEL_LABEL } from '../../config/thresholds';
import { formatGasValue, formatTimeWib } from '../../domain/format';
import { levelForGas } from '../../domain/hazard';
import {
  bucketLabel,
  downsampleMaxBuckets,
  gasValueFromReading,
  rangeTitleLabel,
  type ChartBucketPoint,
  type HistoryRange,
} from '../../domain/history';
import type { GasKey, GasReading, SensorNode } from '../../services/telemetry/types';
import { GasLabel, gasPlainText } from '../common/GasLabel';

export type ChartGasSelection = GasKey | 'all';
export type ChartScaleMode = 'ambang' | 'data';

interface TrendChartProps {
  node: SensorNode;
  history: GasReading[];
  loading: boolean;
  nodesLoading?: boolean;
  error: string | null;
  gasSelection: ChartGasSelection;
  onChangeGas: (next: ChartGasSelection) => void;
  range: HistoryRange;
  onChangeRange: (next: HistoryRange) => void;
  scaleMode: ChartScaleMode;
  onChangeScaleMode: (next: ChartScaleMode) => void;
  now: number;
}

const GAS_OPTIONS: { id: ChartGasSelection; label: string }[] = [
  { id: 'so2', label: 'SO2' },
  { id: 'h2s', label: 'H2S' },
  { id: 'co2', label: 'CO2' },
  { id: 'all', label: 'Ketiga gas' },
];

const RANGE_OPTIONS: { id: HistoryRange; label: string }[] = [
  { id: '1h', label: '1J' },
  { id: '6h', label: '6J' },
  { id: '24h', label: '24J' },
];

function formatAxisTick(ts: number): string {
  const fmt = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${fmt.format(new Date(ts))}`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ value?: number; payload?: ChartBucketPoint }>;
  gas: GasKey;
}

function GasTooltip({ active, payload, gas }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const first = payload[0];
  const point = first?.payload;
  const val = typeof first?.value === 'number' ? first.value : undefined;
  if (!point || val === undefined) return null;

  const level = levelForGas(gas, val);
  return (
    <div className="rounded-[8px] border border-line-strong bg-surface px-3 py-2 text-xs text-ink elevated-panel">
      <div className="num font-medium text-ink-muted">{formatTimeWib(point.timestamp)}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="font-semibold">
          <GasLabel gas={gas} />:
        </span>
        <span className="num text-sm font-bold text-ink">
          {formatGasValue(gas, val)} ppm
        </span>
        <span
          className={`font-semibold ${
            level === 'awas'
              ? 'text-st-awas-fg'
              : level === 'siaga'
                ? 'text-st-siaga-fg'
                : level === 'waspada'
                  ? 'text-st-waspada-fg'
                  : 'text-st-aman-fg'
          }`}
        >
          ({LEVEL_LABEL[level]})
        </span>
      </div>
    </div>
  );
}

function SingleGasChart({
  gas,
  buckets,
  scaleMode,
  compact = false,
}: {
  gas: GasKey;
  buckets: ChartBucketPoint[];
  scaleMode: ChartScaleMode;
  compact?: boolean;
}) {
  const t = GAS_THRESHOLDS[gas];

  const { maxVal, yMax, awasOutOfScale } = useMemo(() => {
    let highest = 0;
    for (const b of buckets) {
      const v = gasValueFromReading(b, gas);
      if (v > highest) highest = v;
    }
    const dataMax = Math.max(highest * 1.15, gas === 'co2' ? 600 : 0.5);
    const thresholdMax = Math.max(highest * 1.12, t.awas * 1.15);
    const resolvedMax = scaleMode === 'ambang' ? thresholdMax : dataMax;
    return {
      maxVal: highest,
      yMax: resolvedMax,
      awasOutOfScale: scaleMode === 'data' && t.awas > resolvedMax,
    };
  }, [buckets, gas, scaleMode, t.awas]);

  void maxVal;

  return (
    <div className="min-w-0">
      {compact && (
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="font-semibold text-ink">
            <GasLabel gas={gas} /> ({t.label})
          </span>
          <span className="text-ink-subtle">
            Batas waspada {formatGasValue(gas, t.waspada)} · bahaya {formatGasValue(gas, t.awas)} ppm
          </span>
        </div>
      )}

      <div className={compact ? 'h-[150px] w-full min-w-0' : 'h-[220px] w-full min-w-0 sm:h-[260px]'}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={buckets} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="timestamp"
              type="number"
              domain={['dataMin', 'dataMax']}
              tickFormatter={formatAxisTick}
              tick={{ fill: 'var(--ink-subtle)', fontSize: 11 }}
              stroke="var(--line)"
              minTickGap={36}
            />
            <YAxis
              domain={[0, yMax]}
              tick={{ fill: 'var(--ink-subtle)', fontSize: 11 }}
              stroke="var(--line)"
              width={gas === 'co2' ? 54 : 42}
              tickFormatter={(v: number) =>
                gas === 'co2' ? Math.round(v).toLocaleString('id-ID') : String(Number(v.toFixed(1)))
              }
            />
            <Tooltip content={<GasTooltip gas={gas} />} />

            {t.waspada <= yMax && (
              <ReferenceLine
                y={t.waspada}
                stroke="var(--st-waspada-fg)"
                strokeDasharray="5 4"
                strokeWidth={1.5}
                label={
                  compact
                    ? undefined
                    : {
                        value: `Waspada ${formatGasValue(gas, t.waspada)}`,
                        position: 'insideTopLeft',
                        fill: 'var(--st-waspada-fg)',
                        fontSize: 11,
                      }
                }
              />
            )}

            {t.awas <= yMax && (
              <ReferenceLine
                y={t.awas}
                stroke="var(--st-awas-fg)"
                strokeDasharray="6 3"
                strokeWidth={1.5}
                label={
                  compact
                    ? undefined
                    : {
                        value: `Bahaya ${formatGasValue(gas, t.awas)}`,
                        position: 'insideTopLeft',
                        fill: 'var(--st-awas-fg)',
                        fontSize: 11,
                      }
                }
              />
            )}

            <Line
              type="monotone"
              dataKey={gas === 'so2' ? 'so2Ppm' : gas === 'h2s' ? 'h2sPpm' : 'co2Ppm'}
              stroke="var(--chart-line)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: 'var(--chart-line)', stroke: 'var(--surface)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {awasOutOfScale && (
        <p className="mt-1 text-xs text-ink-subtle">
          Batas bahaya ({formatGasValue(gas, t.awas)} ppm) berada di atas skala data saat ini.
        </p>
      )}
    </div>
  );
}

export function TrendChart({
  node,
  history,
  loading,
  nodesLoading = false,
  error,
  gasSelection,
  onChangeGas,
  range,
  onChangeRange,
  scaleMode,
  onChangeScaleMode,
  now,
}: TrendChartProps) {
  const isGateway = node.role === 'gateway';
  const buckets = useMemo(
    () => (isGateway ? [] : downsampleMaxBuckets(history, range, now)),
    [history, isGateway, now, range]
  );

  const activeGasForSummary: GasKey = gasSelection === 'all' ? 'so2' : gasSelection;
  const summary = useMemo(() => {
    if (buckets.length === 0) return null;
    let maxVal = -Infinity;
    let maxTs = buckets[0]?.timestamp ?? now;
    let sum = 0;
    let aboveCount = 0;
    const waspadaThreshold = GAS_THRESHOLDS[activeGasForSummary].waspada;

    for (const b of buckets) {
      const v = gasValueFromReading(b, activeGasForSummary);
      sum += v;
      if (v > maxVal) {
        maxVal = v;
        maxTs = b.timestamp;
      }
      if (v >= waspadaThreshold) aboveCount += 1;
    }
    const bucketMin = range === '1h' ? 0.5 : range === '6h' ? 3 : 12;
    return {
      maxVal,
      maxTs,
      mean: sum / buckets.length,
      minutesAboveWaspada: Math.round(aboveCount * bucketMin),
    };
  }, [activeGasForSummary, buckets, now, range]);

  const handleRadioArrow = <T extends string>(
    e: React.KeyboardEvent,
    options: { id: T }[],
    current: T,
    onChange: (next: T) => void
  ) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const idx = options.findIndex((o) => o.id === current);
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (idx + dir + options.length) % options.length;
    const target = options[nextIdx];
    if (target) onChange(target.id);
  };

  return (
    <section
      id="tren"
      aria-labelledby="tren-heading"
      className="scroll-mt-[68px] min-w-0 rounded-[12px] border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 border-b border-line pb-3.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="tren-heading" className="text-lg font-bold text-ink">
            {gasSelection === 'all' ? (
              <>
                SO<sub className="text-[0.72em]">2</sub>, H<sub className="text-[0.72em]">2</sub>S,
                dan CO<sub className="text-[0.72em]">2</sub>
              </>
            ) : (
              <GasLabel gas={gasSelection} />
            )}{' '}
            di {node.id} {node.area}, {rangeTitleLabel(range)}
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">{bucketLabel(range)}</p>
        </div>

        {/* Kontrol filter gas, rentang, dan skala */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Pilih gas untuk grafik"
            onKeyDown={(e) => handleRadioArrow(e, GAS_OPTIONS, gasSelection, onChangeGas)}
            className="inline-flex rounded-[8px] border border-line bg-surface-2 p-0.5"
          >
            {GAS_OPTIONS.map((opt) => {
              const checked = gasSelection === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => onChangeGas(opt.id)}
                  className={`min-h-[38px] rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                    checked
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.id === 'all' ? opt.label : <GasLabel gas={opt.id} />}
                </button>
              );
            })}
          </div>

          <div
            role="radiogroup"
            aria-label="Pilih rentang waktu grafik"
            onKeyDown={(e) => handleRadioArrow(e, RANGE_OPTIONS, range, onChangeRange)}
            className="inline-flex rounded-[8px] border border-line bg-surface-2 p-0.5"
          >
            {RANGE_OPTIONS.map((opt) => {
              const checked = range === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => onChangeRange(opt.id)}
                  className={`num min-h-[38px] rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                    checked
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onChangeScaleMode(scaleMode === 'ambang' ? 'data' : 'ambang')}
            aria-pressed={scaleMode === 'ambang'}
            className="min-h-[40px] rounded-[8px] border border-line-strong bg-surface-2 px-3 py-1 text-xs font-medium text-ink hover:bg-bg"
          >
            {scaleMode === 'ambang' ? 'Skala ambang' : 'Skala data'}
          </button>
        </div>
      </div>

      <div className="mt-4">
        {isGateway ? (
          <div className="rounded-[8px] border border-line bg-surface-2 p-5 text-sm text-ink-muted">
            {node.id} adalah gateway penerima LoRa dan tidak memiliki sensor gas. Pilih salah satu
            titik sensor (NODE-01 sampai NODE-04) untuk melihat grafik tren gas.
          </div>
        ) : (loading || nodesLoading) && buckets.length === 0 ? (
          <div className="space-y-2.5 py-6" role="status" aria-label="Memuat grafik riwayat gas">
            <div className="h-4 w-48 rounded bg-surface-2" />
            <div className="h-[200px] w-full rounded-[8px] bg-surface-2" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-[8px] border border-st-awas-fill/45 bg-st-awas-tint p-4 text-sm text-ink"
          >
            Gagal memuat riwayat gas untuk {node.id}: {error}
          </div>
        ) : buckets.length === 0 ? (
          <div className="rounded-[8px] border border-line bg-surface-2 p-6 text-center text-sm text-ink-muted">
            Belum ada data dari {node.id} untuk rentang {rangeTitleLabel(range)}.
          </div>
        ) : gasSelection === 'all' ? (
          <div className="space-y-4">
            <SingleGasChart gas="so2" buckets={buckets} scaleMode={scaleMode} compact />
            <SingleGasChart gas="h2s" buckets={buckets} scaleMode={scaleMode} compact />
            <SingleGasChart gas="co2" buckets={buckets} scaleMode={scaleMode} compact />
          </div>
        ) : (
          <SingleGasChart gas={gasSelection} buckets={buckets} scaleMode={scaleMode} />
        )}
      </div>

      {!isGateway && summary && (
        <dl className="mt-3.5 grid grid-cols-1 gap-2 border-t border-line pt-3 text-xs text-ink-muted sm:grid-cols-3">
          <div>
            <dt className="inline">Puncak {gasPlainText(activeGasForSummary)}: </dt>
            <dd className="num inline font-semibold text-ink">
              {formatGasValue(activeGasForSummary, summary.maxVal)} ppm
            </dd>{' '}
            <span className="num">({formatTimeWib(summary.maxTs, false)})</span>
          </div>
          <div>
            <dt className="inline">Rata-rata: </dt>
            <dd className="num inline font-semibold text-ink">
              {formatGasValue(activeGasForSummary, summary.mean)} ppm
            </dd>
          </div>
          <div>
            <dt className="inline">Durasi &ge; Batas waspada: </dt>
            <dd className="num inline font-semibold text-ink">
              {summary.minutesAboveWaspada} menit
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}

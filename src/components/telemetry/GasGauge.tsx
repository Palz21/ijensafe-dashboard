import { GAS_THRESHOLDS } from '../../config/thresholds';
import { formatGasValue } from '../../domain/format';
import { levelForGas } from '../../domain/hazard';
import type { GasKey } from '../../services/telemetry/types';

interface GasGaugeProps {
  gas: GasKey;
  value: number | undefined;
  offline?: boolean;
}

export function GasGauge({ gas, value, offline = false }: GasGaugeProps) {
  const t = GAS_THRESHOLDS[gas];
  const scaleMax = t.maxScale; // awas * 1.25
  const pct = (v: number) => Math.max(0, Math.min(100, (v / scaleMax) * 100));

  const wPct = pct(t.waspada);
  const sPct = pct(t.siaga);
  const aPct = pct(t.awas);

  const hasVal = value !== undefined && !Number.isNaN(value);
  const markerPct = hasVal ? pct(value) : 0;
  const beyondScale = hasVal && value > scaleMax;
  const level = hasVal ? levelForGas(gas, value) : 'aman';

  const markerColor = offline
    ? 'bg-st-nodata-fill'
    : level === 'awas'
      ? 'bg-st-awas-fill'
      : level === 'siaga'
        ? 'bg-st-siaga-fill'
        : level === 'waspada'
          ? 'bg-st-waspada-fill'
          : 'bg-st-aman-fill';

  return (
    <div className="space-y-1.5">
      <div className="relative h-3 w-full overflow-hidden rounded-[6px] border border-line bg-surface-2">
        {/* Segmen zona aman */}
        <div
          className="absolute inset-y-0 left-0 bg-st-aman-tint"
          style={{ width: `${wPct}%` }}
        />
        {/* Segmen zona waspada */}
        <div
          className="absolute inset-y-0 bg-st-waspada-tint"
          style={{ left: `${wPct}%`, width: `${sPct - wPct}%` }}
        />
        {/* Segmen zona siaga */}
        <div
          className="absolute inset-y-0 bg-st-siaga-tint"
          style={{ left: `${sPct}%`, width: `${aPct - sPct}%` }}
        />
        {/* Segmen zona awas */}
        <div
          className="absolute inset-y-0 right-0 bg-st-awas-tint"
          style={{ left: `${aPct}%` }}
        />

        {/* Garis tick ambang */}
        <div
          className="absolute inset-y-0 w-px bg-st-waspada-fg/70"
          style={{ left: `${wPct}%` }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-y-0 w-px bg-st-siaga-fg/70"
          style={{ left: `${sPct}%` }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-y-0 w-px bg-st-awas-fg/80"
          style={{ left: `${aPct}%` }}
          aria-hidden="true"
        />

        {/* Penanda nilai saat ini */}
        {hasVal && (
          <div
            className={`absolute inset-y-0 left-0 transition-[width] duration-300 ease-out ${markerColor} opacity-80`}
            style={{ width: `${markerPct}%` }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-subtle">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="num">0</span>
          <span className="num text-st-waspada-fg">
            Waspada {formatGasValue(gas, t.waspada)}
          </span>
          <span className="num text-st-siaga-fg">
            Siaga {formatGasValue(gas, t.siaga)}
          </span>
          <span className="num text-st-awas-fg">
            Awas {formatGasValue(gas, t.awas)} {t.unit}
          </span>
        </div>
        {beyondScale && (
          <span className="rounded-[4px] bg-st-awas-tint px-1.5 py-0.5 text-[11px] font-semibold text-st-awas-fg">
            di atas skala ({formatGasValue(gas, value)} ppm)
          </span>
        )}
      </div>
    </div>
  );
}

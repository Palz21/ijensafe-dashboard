import { Lightbulb, Megaphone, Siren, VolumeX } from 'lucide-react';
import { formatTimeWib } from '../../domain/format';
import { isNodeOffline } from '../../domain/hazard';
import type {
  DeviceState,
  LoRaMetrics,
  SensorNode,
  SirenState,
} from '../../services/telemetry/types';

interface WarningDevicesPanelProps {
  nodes: SensorNode[];
  sirens: Record<string, SirenState>;
  loras: Record<string, LoRaMetrics>;
  loading?: boolean;
  commandFeedback: { ok: boolean; text: string } | null;
  onRequestTest: (nodeId: string) => void;
  onRequestOff: (nodeId: string) => void;
  now: number;
}

function DeviceStateBadge({
  label,
  state,
  kind,
}: {
  label: string;
  state: DeviceState;
  kind: 'siren' | 'lamp';
}) {
  const Icon = kind === 'siren' ? Siren : Lightbulb;

  const badgeClass =
    state === 'active'
      ? 'bg-st-awas-fill text-st-awas-on-fill'
      : state === 'test'
        ? 'border border-accent bg-accent-tint text-accent'
        : state === 'unknown'
          ? 'border border-line-strong bg-st-nodata-tint text-st-nodata-fg'
          : 'border border-line bg-surface text-ink-muted';

  const stateText =
    state === 'active'
      ? 'Aktif'
      : state === 'test'
        ? 'Uji coba'
        : state === 'unknown'
          ? 'Tidak diketahui'
          : 'Siaga';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 text-xs font-semibold ${badgeClass}`}
    >
      <Icon
        size={13}
        strokeWidth={2}
        className={kind === 'siren' && state === 'active' ? 'animate-siren-onset' : ''}
        aria-hidden="true"
      />
      <span>
        {label}: {stateText}
      </span>
      {state === 'standby' && (
        <span className="font-normal opacity-80">(tidak berbunyi)</span>
      )}
    </span>
  );
}

export function WarningDevicesPanel({
  nodes,
  sirens,
  loras,
  loading = false,
  commandFeedback,
  onRequestTest,
  onRequestOff,
  now,
}: WarningDevicesPanelProps) {
  const sirenNodes = nodes.filter((n) => n.hasSiren || n.hasLamp);

  return (
    <section
      id="perangkat"
      aria-labelledby="perangkat-heading"
      className="scroll-mt-[68px] rounded-[12px] border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <div>
          <h2 id="perangkat-heading" className="text-lg font-bold text-ink">
            Sirene & lampu peringatan
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Aktif otomatis saat ambang batas terlampaui; dapat diuji atau diredam petugas.
          </p>
        </div>
        <a
          href="#jaringan"
          className="text-xs font-semibold text-accent underline hover:opacity-85"
        >
          Lihat sinyal LoRa dan baterai
        </a>
      </div>

      {commandFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-3 rounded-[8px] border px-3 py-2 text-xs font-medium ${
            commandFeedback.ok
              ? 'border-st-aman-fill/45 bg-st-aman-tint text-st-aman-fg'
              : 'border-st-awas-fill/45 bg-st-awas-tint text-st-awas-fg'
          }`}
        >
          {commandFeedback.text}
        </div>
      )}

      {loading && sirenNodes.length === 0 ? (
        <div className="mt-3 space-y-2.5" role="status" aria-label="Memuat daftar sirene">
          <div className="h-16 rounded-[8px] bg-surface-2" />
          <div className="h-16 rounded-[8px] bg-surface-2" />
        </div>
      ) : (
        <div className="mt-3 divide-y divide-line">
        {sirenNodes.map((node) => {
          const state = sirens[node.id];
          const offline = isNodeOffline(node, loras[node.id], now);
          const sirenState: DeviceState = offline
            ? 'unknown'
            : (state?.siren ?? 'standby');
          const lampState: DeviceState = offline
            ? 'unknown'
            : (state?.lamp ?? 'standby');

          const canTest = sirenState === 'standby' && !offline;
          const canTurnOff =
            (sirenState === 'active' || sirenState === 'test') && !offline;

          const suppressedActive =
            state?.suppressedUntil !== null &&
            state !== undefined &&
            (state.suppressedUntil ?? 0) > now;

          return (
            <div key={node.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink">
                    <span className="num">{node.id}</span> · {node.area}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <DeviceStateBadge label="Sirene" state={sirenState} kind="siren" />
                    <DeviceStateBadge label="Lampu" state={lampState} kind="lamp" />
                  </div>
                </div>
              </div>

              {suppressedActive && state?.suppressedUntil && (
                <p className="mt-1.5 text-xs font-medium text-st-waspada-fg">
                  Dimatikan petugas, aktif otomatis lagi{' '}
                  <span className="num">{formatTimeWib(state.suppressedUntil, false)}</span>.
                </p>
              )}

              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canTest}
                  onClick={() => onRequestTest(node.id)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-line-strong bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-bg active:scale-[0.98] disabled:opacity-50"
                >
                  <Megaphone size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Uji sirene</span>
                </button>

                <button
                  type="button"
                  disabled={!canTurnOff}
                  onClick={() => onRequestOff(node.id)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-line-strong bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-bg active:scale-[0.98] disabled:opacity-50"
                >
                  <VolumeX size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Matikan</span>
                </button>
              </div>
            </div>
          );
        })}
        </div>
      )}
    </section>
  );
}

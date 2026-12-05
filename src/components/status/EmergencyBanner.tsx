import { CheckCheck, Megaphone, OctagonAlert, Send, Siren } from 'lucide-react';
import { GAS_THRESHOLDS, LEVEL_LABEL } from '../../config/thresholds';
import { formatGasValue, formatTimeWib } from '../../domain/format';
import { levelForGas, type GlobalStatusResult } from '../../domain/hazard';
import type {
  AlertLogItem,
  GasKey,
  GasReading,
  SensorNode,
  SirenState,
} from '../../services/telemetry/types';
import type { AckState } from '../../state/TelemetryStore';
import { GasLabel } from '../common/GasLabel';

interface EmergencyBannerProps {
  status: GlobalStatusResult;
  nodes: SensorNode[];
  readings: Record<string, GasReading>;
  sirens: Record<string, SirenState>;
  log: AlertLogItem[];
  ackState: AckState | null;
  connectionError: boolean;
  onAcknowledge: () => void;
  onRequestTestSiren: (nodeId: string) => void;
}

export function EmergencyBanner({
  status,
  nodes,
  readings,
  sirens,
  log,
  ackState,
  connectionError,
  onAcknowledge,
  onRequestTestSiren,
}: EmergencyBannerProps) {
  const isEmergency = !connectionError && (status.level === 'siaga' || status.level === 'awas');
  if (!isEmergency) return null;

  const isAckedForLevel =
    ackState !== null &&
    ackState.level === status.level;

  if (isAckedForLevel) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-st-awas-fill/45 bg-st-awas-tint px-4 py-2.5 text-sm text-ink"
      >
        <div className="flex items-center gap-2">
          <CheckCheck
            size={18}
            strokeWidth={2}
            className="shrink-0 text-st-awas-fg"
            aria-hidden="true"
          />
          <span>
            Dikonfirmasi petugas pukul{' '}
            <span className="num font-semibold">{formatTimeWib(ackState.at, false)}</span>.
            Status kawasan masih{' '}
            <strong className="font-bold text-st-awas-fg">{LEVEL_LABEL[status.level]}</strong>.
          </span>
        </div>
        <span className="text-xs text-ink-muted">
          Titik terdampak: {status.affectedNodeIds.join(', ')}
        </span>
      </div>
    );
  }

  const affectedNodes = nodes.filter((n) => status.affectedNodeIds.includes(n.id));

  // Ringkasan pengiriman Telegram terbaru (berdasarkan log sejak eskalasi atau 2 menit terakhir)
  const recentWindow = Date.now() - 120_000;
  const recentTg = log.filter((item) => item.kind === 'telegram' && item.timestamp >= recentWindow);
  const sentGroups = new Set(
    recentTg.filter((i) => i.telegram?.status === 'sent').map((i) => i.telegram?.recipient)
  );
  const queuedGroups = new Set(
    recentTg.filter((i) => i.telegram?.status === 'queued').map((i) => i.telegram?.recipient)
  );
  const totalGroups = Math.max(sentGroups.size, queuedGroups.size, 6);

  // Cari node terdampak yang punya sirene tapi belum aktif berbunyi untuk aksi Uji Sirene cepat
  const testableNode = affectedNodes.find((n) => {
    const s = sirens[n.id];
    return n.hasSiren && s && s.siren !== 'active' && s.siren !== 'unknown';
  });

  const allSirensActive = affectedNodes.every((n) => {
    const s = sirens[n.id];
    return !n.hasSiren || s?.siren === 'active';
  });

  const getGasTriggersForNode = (reading: GasReading | undefined): { gas: GasKey; val: number; limit: number }[] => {
    if (!reading) return [];
    const list: { gas: GasKey; val: number; limit: number }[] = [];
    const checks: [GasKey, number][] = [
      ['so2', reading.so2Ppm],
      ['h2s', reading.h2sPpm],
      ['co2', reading.co2Ppm],
    ];
    for (const [gas, val] of checks) {
      if (levelForGas(gas, val) !== 'aman') {
        const t = GAS_THRESHOLDS[gas];
        const limit = status.level === 'awas' ? t.awas : t.siaga;
        list.push({ gas, val, limit });
      }
    }
    return list;
  };

  return (
    <section
      role="alert"
      aria-labelledby="emergency-banner-title"
      className="elevated-panel rounded-[12px] border-2 border-st-awas-fill bg-surface p-4 text-ink sm:p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <OctagonAlert
              size={22}
              strokeWidth={2}
              className="shrink-0 text-st-awas-fg"
              aria-hidden="true"
            />
            <h2 id="emergency-banner-title" className="text-base font-bold text-st-awas-fg sm:text-lg">
              Peringatan darurat: gas beracun melampaui batas {LEVEL_LABEL[status.level]}
            </h2>
          </div>

          <ul className="space-y-1.5 text-sm">
            {affectedNodes.map((node) => {
              const r = readings[node.id];
              const s = sirens[node.id];
              const triggers = getGasTriggersForNode(r);
              const sirenActive = s?.siren === 'active';
              const lampActive = s?.lamp === 'active';

              return (
                <li
                  key={node.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[8px] border border-line bg-surface-2 px-3 py-2"
                >
                  <span className="font-semibold text-ink">
                    {node.id} ({node.area})
                  </span>
                  <span className="text-ink-muted">
                    {triggers.map((tr, i) => (
                      <span key={tr.gas}>
                        {i > 0 ? ', ' : ''}
                        <GasLabel gas={tr.gas} />{' '}
                        <span className="num font-semibold text-st-awas-fg">
                          {formatGasValue(tr.gas, tr.val)} ppm
                        </span>{' '}
                        <span className="text-xs text-ink-subtle">
                          (batas {formatGasValue(tr.gas, tr.limit)} ppm)
                        </span>
                      </span>
                    ))}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <Siren
                      size={14}
                      strokeWidth={2}
                      className={sirenActive ? 'animate-siren-onset text-st-awas-fg' : 'text-ink-muted'}
                      aria-hidden="true"
                    />
                    <span>
                      Sirene:{' '}
                      <strong className={sirenActive ? 'text-st-awas-fg' : 'text-ink'}>
                        {sirenActive ? 'Berbunyi' : s?.siren === 'test' ? 'Uji coba' : 'Siaga'}
                      </strong>
                      , Lampu: {lampActive ? 'Menyala' : 'Siaga'}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <Send size={14} strokeWidth={2} aria-hidden="true" />
            <span>
              Notifikasi Telegram:{' '}
              <strong className="num text-ink">
                Terkirim ke {sentGroups.size} dari {totalGroups} grup
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:flex-col lg:items-stretch">
          <button
            type="button"
            onClick={onAcknowledge}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] bg-st-awas-fill px-4 py-2.5 text-sm font-semibold text-st-awas-on-fill hover:opacity-95 active:scale-[0.98] focus-on-fill"
          >
            <CheckCheck size={18} strokeWidth={2} aria-hidden="true" />
            <span>Konfirmasi peringatan</span>
          </button>

          <div className="flex flex-col">
            <button
              type="button"
              disabled={!testableNode}
              onClick={() => {
                if (testableNode) onRequestTestSiren(testableNode.id);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-line-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink hover:bg-bg active:scale-[0.98] disabled:opacity-55"
            >
              <Megaphone size={16} strokeWidth={2} aria-hidden="true" />
              <span>Uji sirene</span>
            </button>
            {allSirensActive && (
              <span className="mt-1 text-center text-xs text-ink-muted">
                Sirene sudah aktif berbunyi
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

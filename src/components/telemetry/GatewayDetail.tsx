import { Activity, BatteryCharging, RadioTower, Send } from 'lucide-react';
import { formatRuntimeHours } from '../../domain/format';
import { isNodeOffline } from '../../domain/hazard';
import { chargeStateLabel } from '../../domain/link';
import type {
  ConnectionState,
  LoRaMetrics,
  SensorNode,
  SolarPowerStatus,
} from '../../services/telemetry/types';

interface GatewayDetailProps {
  node: SensorNode;
  nodes: SensorNode[];
  loras: Record<string, LoRaMetrics>;
  power: SolarPowerStatus | undefined;
  connection: ConnectionState;
  packetsLastMinute: number;
  now: number;
  isMock: boolean;
}

export function GatewayDetail({
  node,
  nodes,
  loras,
  power,
  connection,
  packetsLastMinute,
  now,
  isMock,
}: GatewayDetailProps) {
  const sensorNodes = nodes.filter((n) => n.role === 'sensor');
  const onlineCount = sensorNodes.filter(
    (n) => !isNodeOffline(n, loras[n.id], now) && loras[n.id] !== undefined
  ).length;

  return (
    <section
      id="detail-node"
      aria-labelledby="detail-node-heading"
      className="scroll-mt-[68px] rounded-[12px] border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <RadioTower size={20} strokeWidth={2} className="text-accent" aria-hidden="true" />
            <h2 id="detail-node-heading" className="text-lg font-bold text-ink">
              {node.id} · {node.name}
            </h2>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            Gateway penerima jaringan LoRa dan gerbang penerusan notifikasi Telegram.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-semibold ${
            connection.status === 'live'
              ? 'bg-st-aman-tint text-st-aman-fg'
              : connection.status === 'error'
                ? 'bg-st-awas-tint text-st-awas-fg'
                : 'bg-surface-2 text-ink-muted'
          }`}
        >
          {connection.status === 'live'
            ? 'Aktif menerima paket'
            : connection.status === 'error'
              ? 'Koneksi terputus'
              : 'Menghubungkan'}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[8px] border border-line bg-surface-2 p-3.5">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <Activity size={15} strokeWidth={2} aria-hidden="true" />
            <span>Paket LoRa masuk (1 menit terakhir)</span>
          </dt>
          <dd className="num mt-1 text-2xl font-bold text-ink">
            {packetsLastMinute} <span className="text-sm font-normal text-ink-muted">paket/mnt</span>
          </dd>
        </div>

        <div className="rounded-[8px] border border-line bg-surface-2 p-3.5">
          <dt className="text-xs font-medium text-ink-muted">Node sensor terhubung</dt>
          <dd className="num mt-1 text-2xl font-bold text-ink">
            {onlineCount} <span className="text-sm font-normal text-ink-muted">dari {sensorNodes.length} titik</span>
          </dd>
        </div>

        <div className="rounded-[8px] border border-line bg-surface-2 p-3.5">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <Send size={15} strokeWidth={2} aria-hidden="true" />
            <span>Tautan internet ke bot Telegram</span>
          </dt>
          <dd className="mt-1 text-base font-semibold text-ink">
            {connection.status === 'error'
              ? 'Terputus'
              : isMock
                ? 'Tersambung (simulasi)'
                : 'Tersambung'}
          </dd>
        </div>

        <div className="rounded-[8px] border border-line bg-surface-2 p-3.5">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <BatteryCharging size={15} strokeWidth={2} aria-hidden="true" />
            <span>Catu daya panel surya pos</span>
          </dt>
          <dd className="mt-1 text-base font-semibold text-ink">
            {power ? (
              <span className="num">
                {power.batteryPercent}% ({power.batteryVoltage.toFixed(1).replace('.', ',')} V) ·{' '}
                {chargeStateLabel(power.chargeState)} ({formatRuntimeHours(power.estimatedRuntimeHours)})
              </span>
            ) : (
              'Menunggu telemetri daya'
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

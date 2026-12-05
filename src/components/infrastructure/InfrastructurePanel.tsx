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
  SolarPanel,
} from 'lucide-react';
import {
  formatNumberId,
  formatRelativeAge,
  formatRuntimeHours,
} from '../../domain/format';
import {
  chargeStateLabel,
  evaluateLinkQuality,
  isBatteryLow,
  linkQualityLabel,
  type LinkQuality,
} from '../../domain/link';
import type {
  LoRaMetrics,
  SensorNode,
  SolarPowerStatus,
} from '../../services/telemetry/types';

interface InfrastructurePanelProps {
  nodes: SensorNode[];
  loras: Record<string, LoRaMetrics>;
  powers: Record<string, SolarPowerStatus>;
  loading?: boolean;
  now: number;
}

function LinkStatusCell({ quality }: { quality: LinkQuality }) {
  const Icon =
    quality === 'offline'
      ? SignalZero
      : quality === 'lemah'
        ? SignalLow
        : quality === 'sedang'
          ? SignalMedium
          : SignalHigh;

  const cls =
    quality === 'offline'
      ? 'bg-st-nodata-tint text-st-nodata-fg border-line-strong'
      : quality === 'lemah'
        ? 'bg-st-waspada-tint text-st-waspada-fg border-st-waspada-fill/50'
        : quality === 'sedang'
          ? 'bg-surface-2 text-ink border-line'
          : 'bg-st-aman-tint text-st-aman-fg border-st-aman-fill/40';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-xs font-semibold ${cls}`}
    >
      <Icon size={13} strokeWidth={2} aria-hidden="true" />
      <span>{linkQualityLabel(quality)}</span>
    </span>
  );
}

function BatteryCell({ power }: { power: SolarPowerStatus | undefined }) {
  if (!power) return <span className="text-ink-subtle">-</span>;
  const low = isBatteryLow(power);
  const Icon =
    power.chargeState === 'charging'
      ? BatteryCharging
      : low
        ? BatteryLow
        : power.batteryPercent >= 75
          ? BatteryFull
          : BatteryMedium;

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${
        low ? 'rounded-[6px] bg-st-awas-tint px-2 py-0.5 font-semibold text-st-awas-fg' : ''
      }`}
    >
      <Icon size={15} strokeWidth={2} aria-hidden="true" />
      <span className="num">
        {power.batteryPercent}% ({formatNumberId(power.batteryVoltage, 1)} V)
      </span>
    </span>
  );
}

export function InfrastructurePanel({
  nodes,
  loras,
  powers,
  loading = false,
  now,
}: InfrastructurePanelProps) {
  return (
    <section
      id="jaringan"
      aria-labelledby="jaringan-heading"
      className="scroll-mt-[68px] rounded-[12px] border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <div>
          <h2 id="jaringan-heading" className="text-lg font-bold text-ink">
            Kesehatan LoRa & panel surya
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Telemetri tautan radio LoRa tanpa seluler dan catu daya baterai LiFePO4 12,8 V di tiap
            titik. Jarak link bersifat perkiraan konfigurasi simulasi.
          </p>
        </div>
      </div>

      {loading && nodes.length === 0 ? (
        <div className="mt-3 space-y-2" role="status" aria-label="Memuat metrik LoRa dan surya">
          <div className="h-11 rounded-[8px] bg-surface-2" />
          <div className="h-11 rounded-[8px] bg-surface-2" />
          <div className="h-11 rounded-[8px] bg-surface-2" />
        </div>
      ) : (
        <>
      {/* Tampilan tabel untuk desktop (lg ke atas) */}
      <div className="mt-3 hidden overflow-x-auto lg:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">
            Daftar metrik jaringan LoRa dan daya panel surya untuk seluruh node sensor dan gateway
          </caption>
          <thead>
            <tr className="border-b border-line text-xs font-semibold text-ink-muted">
              <th scope="col" className="py-2.5 pr-3">Titik</th>
              <th scope="col" className="px-3 py-2.5">Status link</th>
              <th scope="col" className="px-3 py-2.5">RSSI</th>
              <th scope="col" className="px-3 py-2.5">SNR</th>
              <th scope="col" className="px-3 py-2.5">Paket diterima</th>
              <th scope="col" className="px-3 py-2.5">Jalur & jarak</th>
              <th scope="col" className="px-3 py-2.5">Terakhir terlihat</th>
              <th scope="col" className="px-3 py-2.5">Baterai</th>
              <th scope="col" className="px-3 py-2.5">Surya</th>
              <th scope="col" className="py-2.5 pl-3">Daya tahan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-xs">
            {nodes.map((node) => {
              const isGateway = node.role === 'gateway';
              const lora = loras[node.id];
              const power = powers[node.id];
              const quality = isGateway ? null : evaluateLinkQuality(node, lora, now);
              const lowBatt = isBatteryLow(power);
              const rowHighlight =
                quality === 'offline'
                  ? 'bg-st-nodata-tint/60'
                  : lowBatt
                    ? 'bg-st-awas-tint/40'
                    : '';

              return (
                <tr key={node.id} className={rowHighlight}>
                  <td className="py-3 pr-3 font-semibold text-ink">
                    <div className="num">{node.id}</div>
                    <div className="font-normal text-ink-muted">{node.area}</div>
                  </td>

                  <td className="px-3 py-3">
                    {isGateway ? (
                      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-line bg-surface-2 px-2 py-0.5 text-xs font-semibold text-ink">
                        <RadioTower size={13} strokeWidth={2} className="text-accent" aria-hidden="true" />
                        <span>Gateway</span>
                      </span>
                    ) : (
                      quality && <LinkStatusCell quality={quality} />
                    )}
                  </td>

                  <td className="num px-3 py-3 text-ink">
                    {isGateway || !lora ? '-' : `${lora.rssiDbm} dBm`}
                  </td>
                  <td className="num px-3 py-3 text-ink">
                    {isGateway || !lora ? '-' : `${formatNumberId(lora.snrDb, 1)} dB`}
                  </td>
                  <td className="num px-3 py-3 text-ink">
                    {isGateway || !lora ? '-' : `${Math.round(lora.packetDeliveryRate * 100)}%`}
                  </td>
                  <td className="px-3 py-3 text-ink-muted">
                    {isGateway ? (
                      'Penerima pusat'
                    ) : (
                      <span className="num">
                        {node.uplink && node.uplink !== 'GW-01' ? `via ${node.uplink}` : 'Langsung'},{' '}
                        {node.linkDistanceKm !== null
                          ? `± ${formatNumberId(node.linkDistanceKm, 1)} km`
                          : '-'}
                      </span>
                    )}
                  </td>
                  <td className="num px-3 py-3 text-ink-muted">
                    {isGateway
                      ? 'Aktif'
                      : lora
                        ? formatRelativeAge(lora.lastSeen, now)
                        : 'Menunggu'}
                  </td>
                  <td className="px-3 py-3 text-ink">
                    <BatteryCell power={power} />
                  </td>
                  <td className="px-3 py-3 text-ink-muted">
                    {power ? (
                      <span className="inline-flex items-center gap-1">
                        <SolarPanel size={14} strokeWidth={2} aria-hidden="true" />
                        <span>{chargeStateLabel(power.chargeState)}</span>
                        <span className="num">({formatNumberId(power.solarWatts, 1)} W)</span>
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="num py-3 pl-3 font-medium text-ink">
                    {power ? formatRuntimeHours(power.estimatedRuntimeHours) : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Tampilan daftar terstruktur untuk mobile & tablet (< lg) */}
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
        {nodes.map((node) => {
          const isGateway = node.role === 'gateway';
          const lora = loras[node.id];
          const power = powers[node.id];
          const quality = isGateway ? null : evaluateLinkQuality(node, lora, now);
          const lowBatt = isBatteryLow(power);

          return (
            <div
              key={node.id}
              className={`rounded-[10px] border p-3.5 ${
                quality === 'offline'
                  ? 'border-line-strong bg-st-nodata-tint/50'
                  : lowBatt
                    ? 'border-st-awas-fill/60 bg-st-awas-tint/35'
                    : 'border-line bg-surface-2'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                <div>
                  <span className="num text-xs font-bold text-ink">{node.id}</span>{' '}
                  <span className="text-sm font-semibold text-ink">{node.area}</span>
                </div>
                {isGateway ? (
                  <span className="inline-flex items-center gap-1 rounded-[6px] border border-line bg-surface px-2 py-0.5 text-xs font-semibold text-ink">
                    <RadioTower size={13} strokeWidth={2} className="text-accent" aria-hidden="true" />
                    <span>Gateway</span>
                  </span>
                ) : (
                  quality && <LinkStatusCell quality={quality} />
                )}
              </div>

              <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                {!isGateway && (
                  <>
                    <div>
                      <dt className="text-ink-muted">RSSI / SNR</dt>
                      <dd className="num font-semibold text-ink">
                        {lora
                          ? `${lora.rssiDbm} dBm / ${formatNumberId(lora.snrDb, 1)} dB`
                          : '-'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Paket diterima</dt>
                      <dd className="num font-semibold text-ink">
                        {lora ? `${Math.round(lora.packetDeliveryRate * 100)}%` : '-'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Jalur & jarak</dt>
                      <dd className="num text-ink">
                        {node.uplink && node.uplink !== 'GW-01' ? `via ${node.uplink}` : 'Langsung'},{' '}
                        {node.linkDistanceKm !== null
                          ? `± ${formatNumberId(node.linkDistanceKm, 1)} km`
                          : '-'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Terakhir terlihat</dt>
                      <dd className="num text-ink">
                        {lora ? formatRelativeAge(lora.lastSeen, now) : 'Menunggu'}
                      </dd>
                    </div>
                  </>
                )}

                <div>
                  <dt className="text-ink-muted">Baterai</dt>
                  <dd className="mt-0.5 text-ink">
                    <BatteryCell power={power} />
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Panel surya & sisa</dt>
                  <dd className="num text-ink">
                    {power
                      ? `${chargeStateLabel(power.chargeState)} (${formatNumberId(power.solarWatts, 1)} W) · ${formatRuntimeHours(power.estimatedRuntimeHours)}`
                      : '-'}
                  </dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>
        </>
      )}
    </section>
  );
}

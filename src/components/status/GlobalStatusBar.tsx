import { Ban, Clock, DoorOpen, Footprints, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LEVEL_LABEL } from '../../config/thresholds';
import { formatGasValue, formatLatencySec, formatTimeWib } from '../../domain/format';
import { accessRecommendation, type GlobalStatusResult } from '../../domain/hazard';
import type { ConnectionState, SensorNode } from '../../services/telemetry/types';
import { GasLabel } from '../common/GasLabel';
import { LevelLadder } from '../common/LevelLadder';
import { LevelIcon, StatusChip } from '../common/StatusChip';

interface GlobalStatusBarProps {
  status: GlobalStatusResult;
  lastGlobalLevel: import('../../services/telemetry/types').HazardLevel;
  nodes: SensorNode[];
  connection: ConnectionState;
  lastAlertLatencyMs: number | null;
  sectionRef: React.RefObject<HTMLElement | null>;
}

export function GlobalStatusBar({
  status,
  lastGlobalLevel,
  nodes,
  connection,
  lastAlertLatencyMs,
  sectionRef,
}: GlobalStatusBarProps) {
  const isDisconnected = connection.status === 'error';
  const isLoading =
    !isDisconnected &&
    (connection.status === 'connecting' || status.latestReceivedAt === null);
  const level = status.level;
  const recommendation = accessRecommendation(level);

  const [announcedText, setAnnouncedText] = useState('');
  const prevAnnouncedKey = useRef<string>('');

  useEffect(() => {
    if (isLoading) return;
    const key = isDisconnected ? 'error' : level;
    if (prevAnnouncedKey.current === '') {
      prevAnnouncedKey.current = key;
      return;
    }
    if (prevAnnouncedKey.current !== key) {
      prevAnnouncedKey.current = key;
      setAnnouncedText(
        isDisconnected
          ? 'Koneksi ke gateway terputus. Data tidak diperbarui.'
          : `Status kawasan Kawah Ijen berubah menjadi ${LEVEL_LABEL[level]}. Rekomendasi akses: ${recommendation.title}.`
      );
    }
  }, [isDisconnected, isLoading, level, recommendation.title]);

  const containerStyle = isDisconnected
    ? 'bg-st-nodata-fill text-st-nodata-on-fill border-st-nodata-fill'
    : isLoading
      ? 'bg-surface text-ink border-line'
      : level === 'awas'
        ? 'bg-st-awas-fill text-st-awas-on-fill border-st-awas-fill'
        : level === 'siaga'
          ? 'bg-st-siaga-fill text-st-siaga-on-fill border-st-siaga-fill'
          : level === 'waspada'
            ? 'bg-st-waspada-tint text-ink border-st-waspada-fill/70'
            : 'bg-surface text-ink border-line';

  const isSolidFill =
    isDisconnected || (!isLoading && (level === 'awas' || level === 'siaga'));
  const secondaryText = isSolidFill ? 'opacity-90' : 'text-ink-muted';

  const nodeName = (id: string) => nodes.find((n) => n.id === id)?.area ?? id;

  const AccessIcon = isLoading
    ? Clock
    : level === 'aman'
      ? DoorOpen
      : level === 'waspada'
        ? Footprints
        : Ban;

  return (
    <section
      ref={sectionRef}
      aria-labelledby="status-kawasan-heading"
      className={`rounded-[12px] border p-4 transition-colors duration-300 ease-out sm:p-6 ${containerStyle}`}
    >
      {/* Pengumuman screen reader khusus saat level bahaya berubah */}
      <div role="status" aria-live="polite" className="sr-only">
        {announcedText}
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        {/* Blok utama: status keselamatan dan pemicu */}
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2">
              {isDisconnected ? (
                <WifiOff size={28} strokeWidth={2} aria-hidden="true" />
              ) : isLoading ? (
                <Clock size={28} strokeWidth={2} className="text-ink-muted" aria-hidden="true" />
              ) : (
                <LevelIcon
                  level={level}
                  size={28}
                  className={
                    isSolidFill
                      ? ''
                      : level === 'waspada'
                        ? 'text-st-waspada-fg'
                        : 'text-st-aman-fg'
                  }
                />
              )}
              <span className="text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-none tracking-[-0.02em]">
                {isDisconnected
                  ? 'DATA TERPUTUS'
                  : isLoading
                    ? 'MEMUAT DATA'
                    : LEVEL_LABEL[level]}
              </span>
            </span>

            {!isDisconnected && (
              <LevelLadder
                level={isLoading ? 'offline' : level}
                size="lg"
                onDarkFill={isSolidFill}
              />
            )}

            {level === 'waspada' && !isDisconnected && !isLoading && (
              <StatusChip level="waspada" variant="fill" />
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1
              id="status-kawasan-heading"
              className={`text-sm font-semibold ${secondaryText}`}
            >
              Status kawasan Kawah Ijen
            </h1>

            {isDisconnected ? (
              <p className="text-sm font-medium">
                Status terakhir sebelum terputus: {LEVEL_LABEL[lastGlobalLevel]} (sejak{' '}
                <span className="num">{formatTimeWib(connection.since)}</span>)
              </p>
            ) : isLoading ? (
              <p className={`text-sm ${secondaryText}`}>
                Menunggu paket pembacaan pertama dari node sensor.
              </p>
            ) : status.trigger ? (
              <p className="text-sm font-medium sm:text-base">
                Pemicu:{' '}
                <span className="font-semibold">
                  <GasLabel gas={status.trigger.gas} />{' '}
                  <span className="num">
                    {formatGasValue(status.trigger.gas, status.trigger.value)} ppm
                  </span>
                </span>{' '}
                di {status.trigger.nodeId} ({nodeName(status.trigger.nodeId)})
              </p>
            ) : status.highest ? (
              <p className={`text-sm ${secondaryText}`}>
                Semua gas di bawah batas waspada. Tertinggi saat ini:{' '}
                <GasLabel gas={status.highest.gas} />{' '}
                <span className="num font-medium">
                  {formatGasValue(status.highest.gas, status.highest.value)} ppm
                </span>{' '}
                di {status.highest.nodeId}
              </p>
            ) : (
              <p className={`text-sm ${secondaryText}`}>
                Menunggu pembacaan paket pertama dari node sensor.
              </p>
            )}
          </div>

          {status.offlineNodeIds.length > 0 && !isDisconnected && (
            <p
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-semibold ${
                isSolidFill
                  ? 'bg-black/20 text-current'
                  : 'border border-st-waspada-fill/50 bg-st-waspada-tint text-st-waspada-fg'
              }`}
            >
              <WifiOff size={14} strokeWidth={2} aria-hidden="true" />
              <span>
                {status.offlineNodeIds.length} titik tanpa data:{' '}
                {status.offlineNodeIds.join(', ')}
              </span>
            </p>
          )}
        </div>

        {/* Blok kedua: rekomendasi akses & metrik waktu */}
        <div className="flex flex-col gap-3 lg:w-[430px] lg:shrink-0">
          <div
            className={`rounded-[8px] border p-3.5 ${
              isSolidFill
                ? 'border-white/25 bg-black/15'
                : 'border-line bg-surface-2'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <AccessIcon
                size={20}
                strokeWidth={2}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="text-xs font-medium opacity-85">
                  Rekomendasi akses wisata
                </div>
                <div className="text-base font-bold leading-snug">
                  {isDisconnected
                    ? 'Tahan konfirmasi lapangan'
                    : isLoading
                      ? 'Menunggu data sensor'
                      : recommendation.title}
                </div>
                <p className={`mt-0.5 text-xs leading-relaxed ${secondaryText}`}>
                  {isDisconnected
                    ? 'Periksa pos pengamatan karena data telemetri belum masuk.'
                    : isLoading
                      ? 'Rekomendasi akses ditampilkan setelah paket data pertama diterima.'
                      : recommendation.action}
                </p>
                <p className={`mt-1 text-[12px] ${secondaryText}`}>
                  Rekomendasi sistem. Keputusan akses oleh pengelola dan otoritas.
                </p>
              </div>
            </div>
          </div>

          <dl className={`grid grid-cols-3 gap-2 text-xs ${secondaryText}`}>
            <div>
              <dt className="flex items-center gap-1">
                <Clock size={12} strokeWidth={2} aria-hidden="true" />
                <span>Pembaruan</span>
              </dt>
              <dd className="num mt-0.5 font-semibold">
                {formatTimeWib(status.latestReceivedAt)}
              </dd>
            </div>
            <div>
              <dt>Tunda data</dt>
              <dd className="num mt-0.5 font-semibold">
                {formatLatencySec(status.latestDataLatencyMs)}
              </dd>
            </div>
            <div>
              <dt>Tunda peringatan</dt>
              <dd className="num mt-0.5 font-semibold">
                {lastAlertLatencyMs !== null
                  ? formatLatencySec(lastAlertLatencyMs)
                  : 'Belum ada'}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

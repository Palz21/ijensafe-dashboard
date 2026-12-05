import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  OctagonAlert,
  Send,
  Siren,
  UserCheck,
} from 'lucide-react';
import { formatLatencySec, formatTimeWib } from '../../domain/format';
import { recipientLabel } from '../../services/telemetry/mock/MockTelemetryAdapter';
import type { AlertLogItem } from '../../services/telemetry/types';
import { StatusChip } from '../common/StatusChip';

type LogFilter = 'all' | AlertLogItem['kind'];

interface EventLogProps {
  items: AlertLogItem[];
  openedAt: number;
}

const FILTER_OPTIONS: { id: LogFilter; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'alert', label: 'Peringatan' },
  { id: 'telegram', label: 'Telegram' },
  { id: 'device', label: 'Perangkat' },
  { id: 'system', label: 'Sistem' },
];

function KindIcon({ kind }: { kind: AlertLogItem['kind'] }) {
  switch (kind) {
    case 'alert':
      return <OctagonAlert size={15} strokeWidth={2} className="text-st-awas-fg" aria-hidden="true" />;
    case 'telegram':
      return <Send size={15} strokeWidth={2} className="text-accent" aria-hidden="true" />;
    case 'device':
      return <Siren size={15} strokeWidth={2} className="text-ink-muted" aria-hidden="true" />;
    case 'operator':
      return <UserCheck size={15} strokeWidth={2} className="text-accent" aria-hidden="true" />;
    case 'system':
      return <Info size={15} strokeWidth={2} className="text-ink-muted" aria-hidden="true" />;
  }
}

export function EventLog({ items, openedAt }: EventLogProps) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState(false);

  const visibleItems =
    filter === 'all'
      ? items
      : items.filter((item) =>
          filter === 'device'
            ? item.kind === 'device' || item.kind === 'operator'
            : item.kind === filter
        );

  const displayedItems = showAll ? visibleItems : visibleItems.slice(0, 10);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      id="log"
      aria-labelledby="log-heading"
      className="scroll-mt-[68px] rounded-[12px] border border-line bg-surface p-4 sm:p-5"
    >
      <div className="border-b border-line pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="log-heading" className="text-lg font-bold text-ink">
            Log kejadian & Telegram
          </h2>
          <span className="num text-xs text-ink-subtle">
            {visibleItems.length} entri
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label="Saring jenis log kejadian"
          className="mt-2.5 flex flex-wrap gap-1.5"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setFilter(opt.id)}
                className={`min-h-[38px] rounded-[6px] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-accent bg-accent text-on-accent'
                    : 'border-line bg-surface-2 text-ink-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-4 rounded-[8px] border border-line bg-surface-2 p-5 text-center text-sm text-ink-muted">
          Belum ada kejadian sejak dashboard dibuka pukul{' '}
          <span className="num font-medium">{formatTimeWib(openedAt, false)}</span>.
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="mt-4 rounded-[8px] border border-line bg-surface-2 p-5 text-center text-sm text-ink-muted">
          Tidak ada kejadian jenis ini.
        </div>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-line lg:max-h-[430px] lg:overflow-y-auto lg:pr-1">
            {displayedItems.map((item) => {
            const expanded = Boolean(expandedIds[item.id]);
            const tg = item.telegram;

            return (
              <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 shrink-0">
                    <KindIcon kind={item.kind} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="num inline-flex items-center gap-1 text-xs text-ink-subtle">
                        <Clock size={11} strokeWidth={2} aria-hidden="true" />
                        {formatTimeWib(item.timestamp)}
                      </span>
                      {item.level && (
                        <StatusChip
                          level={item.level}
                          variant={item.level === 'aman' ? 'tint' : 'fill'}
                        />
                      )}
                      {item.nodeId && (
                        <span className="num rounded-[4px] bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                          {item.nodeId}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-sm font-medium leading-snug text-ink">
                      {item.title}
                    </p>

                    {item.detail && (
                      <p className="mt-0.5 text-xs text-ink-muted">{item.detail}</p>
                    )}

                    {tg && (
                      <div className="mt-1.5 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-medium text-ink">
                            Tujuan: {recipientLabel(tg.recipient)}
                          </span>
                          <span
                            className={`rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold ${
                              tg.status === 'sent'
                                ? 'bg-st-aman-tint text-st-aman-fg'
                                : tg.status === 'failed'
                                  ? 'bg-st-awas-tint text-st-awas-fg'
                                  : 'bg-surface-2 text-ink-muted'
                            }`}
                          >
                            {tg.status === 'sent'
                              ? 'Terkirim'
                              : tg.status === 'failed'
                                ? 'Gagal, dicoba lagi'
                                : 'Antre'}
                          </span>
                          {tg.latencyMs !== null && (
                            <span className="num text-ink-subtle">
                              Tunda {formatLatencySec(tg.latencyMs)}
                            </span>
                          )}
                          <button
                            type="button"
                            aria-expanded={expanded}
                            onClick={() => toggleExpand(item.id)}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] px-1.5 text-xs font-semibold text-accent hover:bg-accent-tint"
                          >
                            <span>{expanded ? 'Tutup pesan' : 'Lihat pesan'}</span>
                            {expanded ? (
                              <ChevronUp size={13} strokeWidth={2} aria-hidden="true" />
                            ) : (
                              <ChevronDown size={13} strokeWidth={2} aria-hidden="true" />
                            )}
                          </button>
                        </div>

                        {expanded && (
                          <p className="rounded-[6px] border border-line bg-surface-2 p-2.5 text-xs leading-relaxed text-ink">
                            {tg.message}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
          </ul>
          {visibleItems.length > 10 && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="mt-3 min-h-[44px] w-full rounded-[8px] border border-line-strong bg-surface-2 px-3 py-2 text-xs font-semibold text-ink hover:bg-bg active:scale-[0.99]"
            >
              {showAll
                ? 'Ringkas log (10 terbaru)'
                : `Tampilkan semua (${visibleItems.length} entri)`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

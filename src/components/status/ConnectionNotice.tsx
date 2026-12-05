import { RefreshCw, WifiOff } from 'lucide-react';
import { formatTimeWib } from '../../domain/format';
import { isScenarioControl, type ConnectionState } from '../../services/telemetry/types';
import { useAdapter } from '../../state/TelemetryProvider';

interface ConnectionNoticeProps {
  connection: ConnectionState;
  nodesLoading: boolean;
  nodesError: string | null;
}

export function ConnectionNotice({
  connection,
  nodesLoading,
  nodesError,
}: ConnectionNoticeProps) {
  const adapter = useAdapter();

  const handleReconnect = () => {
    if (isScenarioControl(adapter)) {
      adapter.setGatewayFailure(false);
    } else {
      void adapter.connect();
    }
  };

  if (nodesError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-st-awas-fill bg-st-awas-tint px-4 py-3 text-sm text-ink"
      >
        <div className="flex items-center gap-2.5">
          <WifiOff size={18} strokeWidth={2} className="shrink-0 text-st-awas-fg" aria-hidden="true" />
          <div>
            <p className="font-semibold">Gagal memuat konfigurasi titik pantau</p>
            <p className="text-xs text-ink-muted">{nodesError}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void adapter.connect()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:opacity-95 active:scale-[0.98]"
        >
          <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />
          <span>Coba lagi</span>
        </button>
      </div>
    );
  }

  if (connection.status === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line-strong bg-st-nodata-tint px-4 py-3 text-sm text-ink"
      >
        <div className="flex items-center gap-2.5">
          <WifiOff size={18} strokeWidth={2} className="shrink-0 text-st-nodata-fg" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Koneksi ke gateway terputus sejak{' '}
              <span className="num">{formatTimeWib(connection.since)}</span>. Nilai di bawah adalah
              data terakhir.
            </p>
            {connection.message && (
              <p className="text-xs text-ink-muted">{connection.message}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleReconnect}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:opacity-95 active:scale-[0.98]"
        >
          <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />
          <span>Sambungkan lagi</span>
        </button>
      </div>
    );
  }

  if (connection.status === 'connecting' || nodesLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-between gap-3 rounded-[12px] border border-line bg-surface px-4 py-3 text-sm text-ink-muted"
      >
        <div className="flex items-center gap-2.5">
          <RefreshCw size={16} strokeWidth={2} className="shrink-0 text-accent" aria-hidden="true" />
          <span>
            Menghubungkan ke gateway <span className="whitespace-nowrap">GW-01</span>…
          </span>
        </div>
        <div className="h-2 w-24 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <div className="h-full w-1/2 rounded-full bg-accent" />
        </div>
      </div>
    );
  }

  return null;
}

import { useEffect, useId, useRef, useState } from 'react';
import { SlidersHorizontal, WifiOff, X } from 'lucide-react';
import type { ScenarioId } from '../../services/telemetry/types';

interface ScenarioOption {
  id: ScenarioId;
  title: string;
  description: string;
}

interface ScenarioSheetProps {
  open: boolean;
  scenarios: ScenarioOption[];
  activeScenario: ScenarioId;
  gatewayFailed: boolean;
  onApplyScenario: (id: ScenarioId) => void;
  onToggleGatewayFailure: (failed: boolean) => void;
  onClose: () => void;
}

export function ScenarioSheet({
  open,
  scenarios,
  activeScenario,
  gatewayFailed,
  onApplyScenario,
  onToggleGatewayFailure,
  onClose,
}: ScenarioSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [draftScenario, setDraftScenario] = useState<ScenarioId>(activeScenario);

  useEffect(() => {
    if (open) {
      setDraftScenario(activeScenario);
    }
  }, [open, activeScenario]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
      closeBtnRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="fixed inset-0 m-0 ml-auto mt-auto h-[88dvh] w-full max-w-none rounded-t-[16px] border-t border-line bg-surface p-0 text-ink elevated-panel md:mt-0 md:h-full md:max-h-none md:w-[440px] md:rounded-none md:border-l md:border-t-0 animate-sheet-bottom md:animate-sheet-right"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={18} strokeWidth={2} className="text-accent" aria-hidden="true" />
            <h2 id={titleId} className="text-base font-bold text-ink">
              Simulasi skenario lapangan
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup panel simulasi"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-ink-muted hover:bg-surface-2 hover:text-ink"
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <fieldset className="space-y-2.5">
            <legend className="text-xs font-semibold text-ink-muted">
              Pilih kondisi kawasan yang disimulasikan
            </legend>
            {scenarios.map((sc) => {
              const selected = draftScenario === sc.id;
              return (
                <label
                  key={sc.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-[10px] border p-3.5 transition-colors ${
                    selected
                      ? 'border-accent bg-accent-tint'
                      : 'border-line bg-surface-2 hover:border-line-strong'
                  }`}
                >
                  <input
                    type="radio"
                    name="ijensafe-scenario"
                    value={sc.id}
                    checked={selected}
                    onChange={() => setDraftScenario(sc.id)}
                    className="mt-1 h-4 w-4 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink">{sc.title}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                      {sc.description}
                    </p>
                  </div>
                </label>
              );
            })}
          </fieldset>

          <button
            type="button"
            onClick={() => {
              onApplyScenario(draftScenario);
              onClose();
            }}
            className="min-h-[44px] w-full rounded-[8px] bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent hover:opacity-95 active:scale-[0.98]"
          >
            Terapkan skenario
          </button>

          <div className="border-t border-line pt-4">
            <h3 className="text-xs font-semibold text-ink-muted">
              Uji keadaan dashboard
            </h3>
            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-[10px] border border-line bg-surface-2 p-3.5">
              <div className="flex items-start gap-2.5">
                <WifiOff size={18} strokeWidth={2} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden="true" />
                <div>
                  <div id="gw-fail-label" className="text-sm font-semibold text-ink">
                    Putuskan koneksi gateway
                  </div>
                  <p className="text-xs text-ink-muted">
                    Menguji tampilan DATA TERPUTUS dan tombol sambung ulang.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={gatewayFailed}
                aria-labelledby="gw-fail-label"
                onClick={() => onToggleGatewayFailure(!gatewayFailed)}
                className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border p-1 transition-colors ${
                  gatewayFailed
                    ? 'border-st-awas-fill bg-st-awas-fill'
                    : 'border-line-strong bg-bg'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-surface transition-transform ${
                    gatewayFailed ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <p className="rounded-[8px] border border-line bg-surface-2 p-3 text-xs leading-relaxed text-ink-muted">
            Semua data di dashboard ini berasal dari simulasi (<span className="font-mono">MockTelemetryAdapter</span>).
            Ganti adapter di <span className="font-mono">src/services/telemetry/</span> untuk
            menghubungkan gateway LoRa nyata (lihat README).
          </p>
        </div>
      </div>
    </dialog>
  );
}

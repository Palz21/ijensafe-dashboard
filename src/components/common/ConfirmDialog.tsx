import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Batal',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      cancelBtnRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onCancel();
      }}
      className="m-auto w-[calc(100%-24px)] max-w-md rounded-[12px] border border-line bg-surface p-0 text-ink elevated-panel"
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 id={titleId} className="text-lg font-semibold leading-snug text-ink">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-ink-muted hover:bg-surface-2 hover:text-ink"
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <p id={bodyId} className="mt-2.5 text-sm leading-relaxed text-ink-muted">
          {body}
        </p>

        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] rounded-[8px] border border-line-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink hover:bg-bg active:scale-[0.98] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`min-h-[44px] rounded-[8px] px-4 py-2 text-sm font-semibold active:scale-[0.98] disabled:opacity-50 ${
              destructive
                ? 'bg-st-awas-fill text-st-awas-on-fill hover:opacity-95 focus-on-fill'
                : 'bg-accent text-on-accent hover:opacity-95'
            }`}
          >
            {busy ? 'Memproses…' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

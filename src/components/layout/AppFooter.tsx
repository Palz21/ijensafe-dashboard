export function AppFooter({ isMock }: { isMock: boolean }) {
  return (
    <footer className="mt-6 border-t border-line bg-surface-2 px-3 py-5 text-xs text-ink-muted sm:px-4 lg:px-6">
      <div className="mx-auto flex max-w-[1680px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p>
          <strong>IjenSafe</strong>, prototipe dashboard sistem peringatan dini gas Kawah Ijen.{' '}
          {isMock
            ? 'Sumber data: simulasi (MockTelemetryAdapter).'
            : 'Sumber data: gateway telemetri langsung.'}
        </p>
        <p className="text-ink-subtle">
          Ambang batas gas adalah konfigurasi awal dan perlu disahkan bersama Pos Pengamatan
          Gunung Ijen (PVMBG), BKSDA, dan BPBD.
        </p>
      </div>
    </footer>
  );
}

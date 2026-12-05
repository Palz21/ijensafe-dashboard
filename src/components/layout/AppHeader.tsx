import { Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { LEVEL_LABEL } from '../../config/thresholds';
import type { ThemeMode } from '../../hooks/useTheme';
import { formatTimeWib } from '../../domain/format';
import { isScenarioControl, type HazardLevel, type ScenarioId } from '../../services/telemetry/types';
import { useAdapter, useNow } from '../../state/TelemetryProvider';
import { StatusChip } from '../common/StatusChip';

interface AppHeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  globalLevel: HazardLevel;
  connectionError: boolean;
  showCompactStatus: boolean;
  scenarioId: ScenarioId | null;
  onOpenScenario: () => void;
}

const SCENARIO_SHORT_LABEL: Record<ScenarioId, string> = {
  normal: 'Normal',
  waspada: 'Waspada',
  darurat: 'Darurat',
  gangguan: 'Gangguan',
};

export function AppHeader({
  theme,
  onToggleTheme,
  globalLevel,
  connectionError,
  showCompactStatus,
  scenarioId,
  onOpenScenario,
}: AppHeaderProps) {
  const adapter = useAdapter();
  const now = useNow(1000);
  const hasScenario = isScenarioControl(adapter);
  const nextThemeLabel = theme === 'light' ? 'Mode malam' : 'Mode siang';
  const nextThemeAria =
    theme === 'light' ? 'Ganti ke mode malam' : 'Ganti ke mode siang';

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-shell text-on-shell">
      <div className="mx-auto flex min-h-14 max-w-[1680px] items-center justify-between gap-2 px-3 py-1.5 sm:px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <a
            href="#konten-utama"
            className="focus-on-fill flex min-h-[44px] items-center gap-2.5 rounded-[8px] px-1 text-on-shell no-underline"
          >
            <span className="text-lg font-bold tracking-[-0.02em]">IjenSafe</span>
            <span className="hidden whitespace-nowrap text-xs font-medium text-on-shell-muted lg:inline">
              Pemantauan gas Kawah Ijen
            </span>
          </a>

          {adapter.id === 'mock' && (
            <span className="inline-flex rounded-[6px] border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-medium text-on-shell sm:text-xs">
              Simulasi
            </span>
          )}

          <div
            aria-hidden={!showCompactStatus}
            className={`hidden items-center gap-2 transition-opacity duration-200 sm:flex ${
              showCompactStatus ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            {connectionError ? (
              <StatusChip level="offline" />
            ) : (
              <StatusChip level={globalLevel} showLadder />
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span
            className="num hidden rounded-[6px] bg-white/8 px-2.5 py-1 text-xs font-medium text-on-shell md:inline-block"
            aria-label={`Waktu saat ini ${formatTimeWib(now)}`}
          >
            {formatTimeWib(now)}
          </span>

          {hasScenario && (
            <button
              type="button"
              onClick={onOpenScenario}
              aria-label={`Buka panel simulasi skenario (aktif: ${
                scenarioId ? SCENARIO_SHORT_LABEL[scenarioId] : 'Normal'
              })`}
              className="focus-on-fill inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-[8px] border border-white/20 bg-white/10 px-2.5 py-2 text-sm font-medium text-on-shell hover:bg-white/18 active:scale-[0.98] sm:px-3"
            >
              <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
              <span className="hidden sm:inline">
                Simulasi: {scenarioId ? SCENARIO_SHORT_LABEL[scenarioId] : 'Normal'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={nextThemeAria}
            className="focus-on-fill inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-[8px] border border-white/20 bg-white/10 px-2.5 py-2 text-sm font-medium text-on-shell hover:bg-white/18 active:scale-[0.98] sm:px-3"
          >
            {theme === 'light' ? (
              <Moon size={16} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Sun size={16} strokeWidth={2} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{nextThemeLabel}</span>
          </button>
        </div>
      </div>

      {/* Bar status ringkas khusus layar sempit saat status bar tidak terlihat */}
      {showCompactStatus && (
        <div className="flex items-center justify-between border-t border-white/10 px-3 py-1 text-xs sm:hidden">
          <span className="text-on-shell-muted">
            Status: {connectionError ? 'DATA TERPUTUS' : LEVEL_LABEL[globalLevel]}
          </span>
          <span className="num text-on-shell">{formatTimeWib(now)}</span>
        </div>
      )}
    </header>
  );
}

import { LEVEL_ORDER } from '../../config/thresholds';
import type { HazardLevel } from '../../services/telemetry/types';

interface LevelLadderProps {
  level: HazardLevel | 'offline';
  size?: 'sm' | 'md' | 'lg';
  onDarkFill?: boolean;
}

export function LevelLadder({ level, size = 'md', onDarkFill = false }: LevelLadderProps) {
  const filledCount = level === 'offline' ? 0 : LEVEL_ORDER[level] + 1;

  const fillClass =
    onDarkFill
      ? 'bg-current'
      : level === 'awas'
        ? 'bg-st-awas-fill'
        : level === 'siaga'
          ? 'bg-st-siaga-fill'
          : level === 'waspada'
            ? 'bg-st-waspada-fill'
            : level === 'aman'
              ? 'bg-st-aman-fill'
              : 'bg-st-nodata-fill';

  const emptyClass = onDarkFill
    ? 'bg-current opacity-25'
    : 'bg-surface-2 border border-line-strong';

  const heights =
    size === 'sm'
      ? ['h-1.5', 'h-2', 'h-2.5', 'h-3']
      : size === 'lg'
        ? ['h-2.5', 'h-3.5', 'h-4.5', 'h-5.5']
        : ['h-2', 'h-2.5', 'h-3', 'h-3.5'];

  const barWidth = size === 'sm' ? 'w-1' : size === 'lg' ? 'w-2' : 'w-1.5';

  return (
    <span
      className="inline-flex items-end gap-0.5 shrink-0"
      aria-hidden="true"
    >
      {heights.map((hClass, idx) => {
        const active = idx < filledCount;
        return (
          <span
            key={idx}
            className={`${barWidth} ${hClass} rounded-[2px] ${active ? fillClass : emptyClass}`}
          />
        );
      })}
    </span>
  );
}

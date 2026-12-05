import { CircleCheck, OctagonAlert, TriangleAlert, WifiOff } from 'lucide-react';
import { LEVEL_LABEL } from '../../config/thresholds';
import type { HazardLevel } from '../../services/telemetry/types';
import { LevelLadder } from './LevelLadder';

export function LevelIcon({
  level,
  size = 16,
  className = '',
}: {
  level: HazardLevel | 'offline';
  size?: number;
  className?: string;
}) {
  switch (level) {
    case 'aman':
      return <CircleCheck size={size} strokeWidth={2} className={className} aria-hidden="true" />;
    case 'waspada':
    case 'siaga':
      return <TriangleAlert size={size} strokeWidth={2} className={className} aria-hidden="true" />;
    case 'awas':
      return <OctagonAlert size={size} strokeWidth={2} className={className} aria-hidden="true" />;
    case 'offline':
      return <WifiOff size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
}

export function StatusChip({
  level,
  variant = 'fill',
  showLadder = false,
}: {
  level: HazardLevel | 'offline';
  variant?: 'fill' | 'tint';
  showLadder?: boolean;
}) {
  const label = level === 'offline' ? 'OFFLINE' : LEVEL_LABEL[level];

  const classes =
    variant === 'fill'
      ? level === 'aman'
        ? 'bg-st-aman-fill text-st-aman-on-fill'
        : level === 'waspada'
          ? 'bg-st-waspada-fill text-st-waspada-on-fill'
          : level === 'siaga'
            ? 'bg-st-siaga-fill text-st-siaga-on-fill'
            : level === 'awas'
              ? 'bg-st-awas-fill text-st-awas-on-fill'
              : 'bg-st-nodata-fill text-st-nodata-on-fill'
      : level === 'aman'
        ? 'bg-st-aman-tint text-st-aman-fg border border-st-aman-fill/40'
        : level === 'waspada'
          ? 'bg-st-waspada-tint text-st-waspada-fg border border-st-waspada-fill/50'
          : level === 'siaga'
            ? 'bg-st-siaga-tint text-st-siaga-fg border border-st-siaga-fill/45'
            : level === 'awas'
              ? 'bg-st-awas-tint text-st-awas-fg border border-st-awas-fill/45'
              : 'bg-st-nodata-tint text-st-nodata-fg border border-line-strong';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 text-xs font-semibold tracking-[0.02em] ${classes}`}
    >
      <LevelIcon level={level} size={14} />
      <span>{label}</span>
      {showLadder && <LevelLadder level={level} size="sm" onDarkFill={variant === 'fill'} />}
    </span>
  );
}

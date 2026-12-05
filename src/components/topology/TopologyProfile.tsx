import { RadioTower, WifiOff } from 'lucide-react';
import { LEVEL_LABEL } from '../../config/thresholds';
import { formatGasValue } from '../../domain/format';
import { isNodeOffline, nodeLevel } from '../../domain/hazard';
import { evaluateLinkQuality } from '../../domain/link';
import type {
  GasReading,
  LoRaMetrics,
  SensorNode,
} from '../../services/telemetry/types';
import { LevelLadder } from '../common/LevelLadder';

interface TopologyProfileProps {
  nodes: SensorNode[];
  readings: Record<string, GasReading>;
  loras: Record<string, LoRaMetrics>;
  packetPulseAt: Record<string, number>;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  now: number;
}

export function TopologyProfile({
  nodes,
  readings,
  loras,
  packetPulseAt,
  selectedNodeId,
  onSelectNode,
  now,
}: TopologyProfileProps) {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="flex flex-col gap-2.5">
      <div className="relative aspect-[1000/560] w-full overflow-hidden rounded-[10px] border border-line bg-surface-2 sm:aspect-[1000/360]">
        <svg
          viewBox="0 0 1000 360"
          className="h-full w-full select-none"
          role="img"
          aria-label="Skema penampang jalur pendakian Kawah Ijen dari Permukiman, Pos Paltuding, Pos Bunder, Bibir Kawah hingga Dasar Kawah"
        >
          {/* Langit / area latar bersih tanpa grid */}
          <rect x="0" y="0" width="1000" height="360" fill="var(--surface-2)" />

          {/* Garis referensi ketinggian tipis */}
          <line
            x1="24"
            y1="305"
            x2="976"
            y2="305"
            stroke="var(--line)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* Danau Kawah Ijen dengan warna biru-hijau air kawah (--accent) */}
          <path
            d="M 742 220 Q 810 245 882 220 L 892 238 Q 815 262 732 238 Z"
            fill="var(--accent-tint)"
            stroke="var(--accent)"
            strokeWidth="1.5"
          />

          {/* Profil kontur gunung dan jalur */}
          <path
            d="M 0 330 L 130 299 L 330 238 L 510 158 L 680 68 L 758 218 L 830 228 L 898 214 L 958 118 L 1000 132 L 1000 360 L 0 360 Z"
            fill="var(--surface)"
            fillOpacity="0.82"
          />
          <polyline
            points="0,330 130,299 330,238 510,158 680,68 758,218 830,228 898,214 958,118 1000,132"
            fill="none"
            stroke="var(--line-strong)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {/* Label zona geografis pada profil */}
          <text x="130" y="344" textAnchor="middle" fill="var(--ink-subtle)" fontSize="11">
            Permukiman
          </text>
          <text x="330" y="344" textAnchor="middle" fill="var(--ink-subtle)" fontSize="11">
            Paltuding
          </text>
          <text x="510" y="344" textAnchor="middle" fill="var(--ink-subtle)" fontSize="11">
            Pos Bunder
          </text>
          <text x="680" y="344" textAnchor="middle" fill="var(--ink-subtle)" fontSize="11">
            Bibir Kawah
          </text>
          <text x="830" y="268" textAnchor="middle" fill="var(--accent)" fontSize="11" fontWeight="600">
            Danau Kawah
          </text>

          {/* Tautan LoRa antar node menuju uplink */}
          {nodes.map((node) => {
            if (!node.uplink) return null;
            const target = nodeById.get(node.uplink);
            if (!target) return null;

            const x1 = (node.schematic.x / 100) * 1000;
            const y1 = (node.schematic.y / 100) * 360;
            const x2 = (target.schematic.x / 100) * 1000;
            const y2 = (target.schematic.y / 100) * 360;

            const quality = evaluateLinkQuality(node, loras[node.id], now);
            const pulseKey = packetPulseAt[node.id] ?? 0;

            const stroke =
              quality === 'offline'
                ? 'var(--st-nodata-fill)'
                : quality === 'lemah'
                  ? 'var(--st-waspada-fg)'
                  : 'var(--ink-muted)';

            const dashArray =
              quality === 'offline'
                ? '2 6'
                : quality === 'lemah'
                  ? '7 5'
                  : undefined;

            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;

            return (
              <g key={`link-${node.id}`}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={stroke}
                  strokeWidth={quality === 'offline' ? 2 : 1.75}
                  strokeDasharray={dashArray}
                />

                {quality !== 'offline' && pulseKey > 0 && (
                  <line
                    key={`pulse-${node.id}-${pulseKey}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    pathLength={100}
                    stroke="var(--accent)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    className="animate-packet-travel"
                  />
                )}

                {quality === 'offline' && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <circle r="9" fill="var(--surface)" stroke="var(--st-nodata-fill)" strokeWidth="1.5" />
                    <path
                      d="M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5"
                      stroke="var(--st-awas-fg)"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Marker tombol interaktif HTML di atas SVG agar tap target minimal 44x44 px */}
        {nodes.map((node) => {
          const isGateway = node.role === 'gateway';
          const reading = readings[node.id];
          const offline = isNodeOffline(node, loras[node.id], now);
          const lvl = offline ? 'offline' : nodeLevel(reading);
          const selected = selectedNodeId === node.id;

          const ariaLabel = isGateway
            ? `${node.id} ${node.name}, gateway penerima LoRa`
            : offline
              ? `${node.id} ${node.name}, status Offline`
              : `${node.id} ${node.name}, status ${LEVEL_LABEL[nodeLevel(reading)]}${
                  reading ? `, SO2 ${formatGasValue('so2', reading.so2Ppm)} ppm` : ''
                }`;

          const badgeBorder = selected
            ? 'border-accent bg-accent-tint text-ink ring-2 ring-accent/40'
            : lvl === 'awas'
              ? 'border-st-awas-fill bg-st-awas-tint text-ink'
              : lvl === 'siaga'
                ? 'border-st-siaga-fill bg-st-siaga-tint text-ink'
                : lvl === 'waspada'
                  ? 'border-st-waspada-fill bg-st-waspada-tint text-ink'
                  : lvl === 'offline'
                    ? 'border-st-nodata-fill bg-st-nodata-tint text-ink'
                    : 'border-line-strong bg-surface text-ink';

          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node.id)}
              aria-label={ariaLabel}
              aria-pressed={selected}
              style={{
                left: `${node.schematic.x}%`,
                top: `${node.schematic.y}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-[8px] border px-1.5 py-1 text-left transition-colors active:scale-[0.98] sm:px-2 ${badgeBorder}`}
            >
              <span className="flex items-center gap-1 sm:gap-1.5">
                {isGateway ? (
                  <RadioTower size={13} strokeWidth={2} className="shrink-0 text-accent sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                ) : offline ? (
                  <WifiOff size={13} strokeWidth={2} className="shrink-0 text-st-nodata-fg sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                ) : (
                  <LevelLadder level={lvl} size="sm" />
                )}
                <span className="num whitespace-nowrap text-[10px] font-bold leading-none sm:text-xs">
                  {node.id}
                </span>
              </span>
              <span className="mt-0.5 hidden truncate text-[11px] leading-none text-ink-muted sm:block">
                {node.area}
              </span>
            </button>
          );
        })}
      </div>

      {/* Legenda garis LoRa dan catatan skema */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5 bg-ink-muted" aria-hidden="true" />
            <span>Link baik</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-5 border-t-2 border-dashed border-st-waspada-fg"
              aria-hidden="true"
            />
            <span>Sinyal lemah</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-5 border-t-2 border-dotted border-st-nodata-fill"
              aria-hidden="true"
            />
            <span>Offline</span>
          </span>
        </div>
        <span>Skema penampang jalur, tidak berskala</span>
      </div>
    </div>
  );
}

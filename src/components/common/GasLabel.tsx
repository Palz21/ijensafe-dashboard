import type { GasKey } from '../../services/telemetry/types';

export function GasLabel({ gas, className = '' }: { gas: GasKey; className?: string }) {
  switch (gas) {
    case 'so2':
      return (
        <span className={className}>
          SO<sub className="text-[0.72em] leading-none">2</sub>
        </span>
      );
    case 'h2s':
      return (
        <span className={className}>
          H<sub className="text-[0.72em] leading-none">2</sub>S
        </span>
      );
    case 'co2':
      return (
        <span className={className}>
          CO<sub className="text-[0.72em] leading-none">2</sub>
        </span>
      );
  }
}

export function gasPlainText(gas: GasKey): string {
  switch (gas) {
    case 'so2':
      return 'SO2';
    case 'h2s':
      return 'H2S';
    case 'co2':
      return 'CO2';
  }
}

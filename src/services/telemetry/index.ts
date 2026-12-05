import type { TelemetryAdapter } from './types';
import { MockTelemetryAdapter } from './mock/MockTelemetryAdapter';
import { WebSocketTelemetryAdapter } from './websocket/WebSocketTelemetryAdapter';

/**
 * Factory tunggal untuk menghubungkan dashboard ke sumber data telemetri.
 * Untuk mengganti simulasi ke perangkat nyata tanpa mengubah komponen UI:
 * 1) Set VITE_TELEMETRY_SOURCE=websocket (plus VITE_TELEMETRY_WS_URL dan VITE_TELEMETRY_API_URL), atau
 * 2) Buat adapter baru (mis. MqttTelemetryAdapter) yang mengimplementasikan TelemetryAdapter, lalu daftarkan di sini.
 */
export function createTelemetryAdapter(): TelemetryAdapter {
  const source = (import.meta.env.VITE_TELEMETRY_SOURCE ?? 'mock').trim().toLowerCase();

  switch (source) {
    case 'mock':
    case '':
      return new MockTelemetryAdapter();
    case 'websocket': {
      const wsUrl = import.meta.env.VITE_TELEMETRY_WS_URL ?? '';
      const apiUrl = import.meta.env.VITE_TELEMETRY_API_URL ?? '';
      return new WebSocketTelemetryAdapter(wsUrl, apiUrl);
    }
    default:
      throw new Error(
        `Sumber telemetri "${source}" tidak dikenali. Gunakan "mock" atau "websocket" pada VITE_TELEMETRY_SOURCE.`
      );
  }
}

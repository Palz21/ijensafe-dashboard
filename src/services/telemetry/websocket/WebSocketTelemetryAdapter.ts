// Belum diuji dengan perangkat.
// Untuk MQTT gunakan broker dengan WebSocket (mqtt.js) dan petakan topik ke TelemetryEvent; lihat README.

import type {
  DeviceCommand,
  GasReading,
  SensorNode,
  TelemetryAdapter,
  TelemetryEvent,
} from '../types';

const VALID_EVENT_TYPES = new Set<TelemetryEvent['type']>([
  'reading',
  'lora',
  'power',
  'siren',
  'log',
  'connection',
]);

export class WebSocketTelemetryAdapter implements TelemetryAdapter {
  readonly id = 'websocket';
  readonly label = 'Gateway Langsung';

  private readonly wsUrl: string;
  private readonly apiUrl: string;
  private ws: WebSocket | null = null;
  private listeners = new Set<(event: TelemetryEvent) => void>();
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private closedByCaller = false;

  constructor(wsUrl: string, apiUrl: string) {
    this.wsUrl = wsUrl;
    this.apiUrl = apiUrl.replace(/\/+$/, '');
  }

  async connect(): Promise<void> {
    if (!this.wsUrl) {
      this.emit({
        type: 'connection',
        state: {
          status: 'error',
          since: Date.now(),
          message: 'Alamat WebSocket gateway (VITE_TELEMETRY_WS_URL) belum diatur.',
        },
      });
      return;
    }
    this.closedByCaller = false;
    this.openSocket();
  }

  disconnect(): void {
    this.closedByCaller = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  async getNodes(): Promise<SensorNode[]> {
    if (!this.apiUrl) {
      throw new Error('Alamat REST API (VITE_TELEMETRY_API_URL) belum diatur.');
    }
    const res = await fetch(`${this.apiUrl}/nodes`);
    if (!res.ok) {
      throw new Error(`Gagal memuat daftar node (${res.status}).`);
    }
    return (await res.json()) as SensorNode[];
  }

  async getHistory(nodeId: string, from: number, to: number): Promise<GasReading[]> {
    if (!this.apiUrl) {
      throw new Error('Alamat REST API (VITE_TELEMETRY_API_URL) belum diatur.');
    }
    const qs = new URLSearchParams({
      node: nodeId,
      from: String(from),
      to: String(to),
    });
    const res = await fetch(`${this.apiUrl}/history?${qs.toString()}`);
    if (!res.ok) {
      throw new Error(`Gagal memuat riwayat sensor (${res.status}).`);
    }
    return (await res.json()) as GasReading[];
  }

  subscribe(listener: (event: TelemetryEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async sendCommand(cmd: DeviceCommand): Promise<{ ok: boolean; message?: string }> {
    if (!this.apiUrl) {
      return {
        ok: false,
        message: 'Alamat REST API (VITE_TELEMETRY_API_URL) belum diatur.',
      };
    }
    try {
      const res = await fetch(`${this.apiUrl}/commands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cmd),
      });
      if (!res.ok) {
        return { ok: false, message: `Gateway menolak perintah (${res.status}).` };
      }
      const data = (await res.json()) as { ok?: boolean; message?: string };
      return { ok: Boolean(data.ok), message: data.message };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal mengirim perintah ke gateway.',
      };
    }
  }

  private openSocket(): void {
    this.emit({
      type: 'connection',
      state: { status: 'connecting', since: Date.now() },
    });

    const socket = new WebSocket(this.wsUrl);
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.emit({
        type: 'connection',
        state: { status: 'live', since: Date.now() },
      });
    };

    socket.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as Partial<TelemetryEvent>;
        if (parsed && typeof parsed.type === 'string' && VALID_EVENT_TYPES.has(parsed.type)) {
          this.emit(parsed as TelemetryEvent);
        }
      } catch {
        // Abaikan payload non-JSON agar aliran telemetri tidak berhenti
      }
    };

    socket.onerror = () => {
      this.emit({
        type: 'connection',
        state: {
          status: 'error',
          since: Date.now(),
          message: 'Koneksi WebSocket ke gateway terputus.',
        },
      });
    };

    socket.onclose = () => {
      this.ws = null;
      if (this.closedByCaller) return;
      this.emit({
        type: 'connection',
        state: {
          status: 'error',
          since: Date.now(),
          message: 'Koneksi ke gateway terputus. Mencoba menyambungkan ulang.',
        },
      });
      const delayMs = Math.min(15000, 1000 * Math.pow(2, this.reconnectAttempt));
      this.reconnectAttempt += 1;
      this.reconnectTimer = window.setTimeout(() => this.openSocket(), delayMs);
    };
  }

  private emit(event: TelemetryEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

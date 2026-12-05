import {
  GAS_THRESHOLDS,
  LEVEL_LABEL,
  LEVEL_ORDER,
  LORA_THRESHOLDS,
  POWER_THRESHOLDS,
} from '../../../config/thresholds';
import type {
  AlertLogItem,
  DeviceCommand,
  GasReading,
  HazardLevel,
  RecipientGroup,
  ScenarioControl,
  ScenarioId,
  SensorNode,
  SirenState,
  TelemetryAdapter,
  TelemetryEvent,
} from '../types';
import { MOCK_NODES } from './nodes';
import { SCENARIOS, SCENARIO_LIST } from './scenarios';
import {
  buildGasReading,
  buildLoRaMetrics,
  buildSolarPower,
  createInitialSimState,
  generateBackfillHistory,
  type NodeSimState,
} from './simulation';

function computeNodeLevel(reading: GasReading): HazardLevel {
  const checks: [number, { waspada: number; siaga: number; awas: number }][] = [
    [reading.so2Ppm, GAS_THRESHOLDS.so2],
    [reading.h2sPpm, GAS_THRESHOLDS.h2s],
    [reading.co2Ppm, GAS_THRESHOLDS.co2],
  ];
  let best: HazardLevel = 'aman';
  for (const [val, t] of checks) {
    let lvl: HazardLevel = 'aman';
    if (val >= t.awas) lvl = 'awas';
    else if (val >= t.siaga) lvl = 'siaga';
    else if (val >= t.waspada) lvl = 'waspada';
    if (LEVEL_ORDER[lvl] > LEVEL_ORDER[best]) best = lvl;
  }
  return best;
}

export class MockTelemetryAdapter implements TelemetryAdapter, ScenarioControl {
  readonly id = 'mock';
  readonly label = 'Simulasi';

  private nodes = MOCK_NODES;
  private listeners = new Set<(e: TelemetryEvent) => void>();
  private scenario: ScenarioId = 'normal';
  private scenarioStartedAt = Date.now();
  private gatewayFailed = false;
  private simState: Record<string, NodeSimState> = createInitialSimState(MOCK_NODES);
  private sirens: Record<string, SirenState> = {};
  private lastLevels: Record<string, HazardLevel> = {};
  private offlineNotified = new Set<string>();
  private lowBatteryNotified = new Set<string>();
  private nodeTimers: number[] = [];
  private auxTimers: number[] = [];
  private logSeq = 0;
  private connected = false;
  private immediateStart = false;

  constructor() {
    const now = Date.now();
    for (const node of this.nodes) {
      this.lastLevels[node.id] = 'aman';
      if (node.hasSiren || node.hasLamp) {
        this.sirens[node.id] = {
          nodeId: node.id,
          siren: 'standby',
          lamp: 'standby',
          mode: 'auto',
          suppressedUntil: null,
          lastChangedAt: now,
          reason: null,
        };
      }
    }
  }

  async connect(): Promise<void> {
    this.emit({
      type: 'connection',
      state: { status: 'connecting', since: Date.now() },
    });

    if (!this.immediateStart) {
      await new Promise<void>((resolve) => {
        const t = window.setTimeout(() => resolve(), 120);
        this.auxTimers.push(t);
      });
    }

    this.connected = true;
    const now = Date.now();
    this.emit({
      type: 'connection',
      state: { status: 'live', since: now },
    });
    this.emitLog({
      timestamp: now,
      kind: 'system',
      title: 'Terhubung ke gateway GW-01 (simulasi)',
      detail: 'Seluruh angka sensor di layar ini dihasilkan oleh MockTelemetryAdapter.',
    });

    // Kirim status awal sirene, baterai, dan satu pembacaan langsung untuk seluruh titik
    for (const node of this.nodes) {
      const siren = this.sirens[node.id];
      if (siren) this.emit({ type: 'siren', state: { ...siren } });
      const state = this.simState[node.id];
      if (state) {
        const target = SCENARIOS[this.scenario].nodes[node.id];
        this.emit({
          type: 'power',
          status: buildSolarPower(node, state, target, false, now),
        });
      }
    }

    const sensorNodes = this.nodes.filter((n) => n.role === 'sensor');
    for (const node of sensorNodes) {
      this.tickNode(node, this.immediateStart ? 1 : 0.6);
    }

    // Jika ?scenario=gangguan dibuka langsung, segera perlihatkan kondisi offline pada NODE-03
    if (this.immediateStart && this.scenario === 'gangguan') {
      const n3 = this.nodes.find((n) => n.id === 'NODE-03');
      const sim3 = this.simState['NODE-03'];
      const target3 = SCENARIOS.gangguan.nodes['NODE-03'];
      if (n3 && sim3 && target3) {
        const offlineTs = now - 15_000;
        sim3.lastSentAt = offlineTs;
        this.scenarioStartedAt = offlineTs;
        this.emit({
          type: 'lora',
          metrics: {
            ...buildLoRaMetrics(n3, sim3, target3, 1, offlineTs),
            lastSeen: offlineTs,
          },
        });
        this.checkOfflineNodes();
      }
    }

    this.startEmitters();
  }

  disconnect(): void {
    this.connected = false;
    this.clearTimers();
  }

  async getNodes(): Promise<SensorNode[]> {
    return this.nodes.map((n) => ({ ...n, schematic: { ...n.schematic } }));
  }

  async getHistory(nodeId: string, from: number, to: number): Promise<GasReading[]> {
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node || node.role === 'gateway') return [];
    const target = SCENARIOS[this.scenario].nodes[nodeId] ?? {
      so2: 0.1,
      h2s: 0.2,
      co2: 450,
      rssi: -95,
      snr: 2,
      pdr: 0.98,
      sf: 9,
    };
    return generateBackfillHistory(node, from, to, target);
  }

  subscribe(listener: (event: TelemetryEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async sendCommand(cmd: DeviceCommand): Promise<{ ok: boolean; message?: string }> {
    if (this.gatewayFailed) {
      return { ok: false, message: 'Perintah gagal: gateway GW-01 tidak merespons.' };
    }
    const now = Date.now();

    if (cmd.type === 'alert.acknowledge') {
      this.emitLog({
        timestamp: now,
        kind: 'operator',
        level: cmd.level,
        title: `Petugas mengonfirmasi peringatan ${LEVEL_LABEL[cmd.level]}`,
        detail: `Titik terdampak: ${cmd.nodeIds.join(', ')}.`,
      });
      return { ok: true, message: 'Konfirmasi petugas dicatat.' };
    }

    const node = this.nodes.find((n) => n.id === cmd.nodeId);
    const current = this.sirens[cmd.nodeId];
    if (!node || !current) {
      return { ok: false, message: `Node ${cmd.nodeId} tidak memiliki perangkat sirene.` };
    }

    const sim = this.simState[cmd.nodeId];
    const isOffline =
      sim !== undefined && now - sim.lastSentAt > LORA_THRESHOLDS.offlineMultiplier * node.expectedIntervalMs;

    if (cmd.type === 'siren.test') {
      if (isOffline || current.siren === 'unknown') {
        return {
          ok: false,
          message: `${node.id} sedang offline sehingga perintah uji sirene tidak dapat dikirim.`,
        };
      }
      if (current.siren === 'active') {
        return {
          ok: false,
          message: `Sirene ${node.id} sudah aktif berbunyi karena kondisi darurat.`,
        };
      }
      const next: SirenState = {
        ...current,
        siren: 'test',
        lamp: 'test',
        mode: 'manual',
        lastChangedAt: now,
        reason: 'Uji coba manual petugas (15 detik)',
      };
      this.sirens[cmd.nodeId] = next;
      this.emit({ type: 'siren', state: next });
      this.emitLog({
        timestamp: now,
        kind: 'device',
        nodeId: node.id,
        title: `Uji sirene & lampu di ${node.id} dimulai (15 detik)`,
      });

      const timer = window.setTimeout(() => {
        const latest = this.sirens[cmd.nodeId];
        if (!latest || latest.siren !== 'test') return;
        const level = this.lastLevels[cmd.nodeId] ?? 'aman';
        const restored = this.resolveAutoDeviceState(node.id, level, Date.now(), false);
        this.sirens[cmd.nodeId] = restored;
        this.emit({ type: 'siren', state: restored });
        this.emitLog({
          timestamp: Date.now(),
          kind: 'device',
          nodeId: node.id,
          title: `Uji sirene di ${node.id} selesai`,
        });
      }, 15_000);
      this.auxTimers.push(timer);

      return { ok: true, message: `Uji sirene di ${node.id} aktif selama 15 detik.` };
    }

    if (cmd.type === 'siren.off') {
      if (current.siren === 'test') {
        const level = this.lastLevels[cmd.nodeId] ?? 'aman';
        const restored = this.resolveAutoDeviceState(node.id, level, now, false);
        this.sirens[cmd.nodeId] = restored;
        this.emit({ type: 'siren', state: restored });
        this.emitLog({
          timestamp: now,
          kind: 'device',
          nodeId: node.id,
          title: `Uji sirene di ${node.id} dihentikan lebih awal`,
        });
        return { ok: true, message: `Uji sirene di ${node.id} dihentikan.` };
      }

      if (current.siren === 'active') {
        const suppressedUntil = now + 10 * 60_000;
        const next: SirenState = {
          ...current,
          siren: 'standby',
          lamp: current.lamp,
          mode: 'manual',
          suppressedUntil,
          lastChangedAt: now,
          reason: 'Dimatikan sementara oleh petugas (10 menit)',
        };
        this.sirens[cmd.nodeId] = next;
        this.emit({ type: 'siren', state: next });
        this.emitLog({
          timestamp: now,
          kind: 'operator',
          nodeId: node.id,
          title: `Sirene ${node.id} dimatikan sementara oleh petugas (10 menit)`,
          detail: 'Lampu peringatan tetap mengikuti status gas, sirene kembali otomatis setelah masa jeda.',
        });
        return { ok: true, message: `Sirene ${node.id} dimatikan selama 10 menit.` };
      }

      return { ok: false, message: `Sirene ${node.id} tidak sedang berbunyi.` };
    }

    return { ok: false, message: 'Perintah tidak dikenali.' };
  }

  listScenarios(): { id: ScenarioId; title: string; description: string }[] {
    return SCENARIO_LIST.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
    }));
  }

  getScenario(): ScenarioId {
    return this.scenario;
  }

  setScenario(id: ScenarioId, opts?: { immediate?: boolean }): void {
    this.scenario = id;
    this.scenarioStartedAt = Date.now();
    this.offlineNotified.clear();
    this.lowBatteryNotified.clear();

    const def = SCENARIOS[id];
    const now = Date.now();

    if (opts?.immediate) {
      this.immediateStart = true;
      for (const node of this.nodes) {
        const target = def.nodes[node.id];
        const sim = this.simState[node.id];
        if (!sim || !target) continue;
        sim.so2 = target.so2;
        sim.h2s = target.h2s;
        sim.co2 = target.co2;
        sim.rssi = target.rssi;
        sim.snr = target.snr;
        sim.pdr = target.pdr;
        sim.sf = target.sf;
        if (target.batteryTarget !== undefined) {
          sim.batteryPercent = target.batteryTarget;
        }
        sim.lastSentAt = now;
      }
    }

    if (this.connected && !this.gatewayFailed) {
      this.emitLog({
        timestamp: now,
        kind: 'system',
        title: `Skenario simulasi diubah ke: ${def.title}`,
      });
      // Segera kirim satu siklus paket agar respons UI cepat setelah memilih skenario
      for (const node of this.nodes) {
        if (node.role === 'sensor') {
          this.tickNode(node, opts?.immediate ? 1 : 0.35);
        }
      }
    }
  }

  setGatewayFailure(failed: boolean): void {
    if (failed === this.gatewayFailed) return;
    this.gatewayFailed = failed;
    const now = Date.now();

    if (failed) {
      this.clearTimers();
      this.emit({
        type: 'connection',
        state: {
          status: 'error',
          since: now,
          message: 'Gateway GW-01 tidak merespons (simulasi gangguan koneksi).',
        },
      });
      this.emitLog({
        timestamp: now,
        kind: 'system',
        level: 'waspada',
        nodeId: 'GW-01',
        title: 'Koneksi ke gateway GW-01 terputus',
      });
    } else {
      this.emit({
        type: 'connection',
        state: { status: 'connecting', since: now },
      });
      const t = window.setTimeout(() => {
        if (this.gatewayFailed) return;
        const okNow = Date.now();
        this.emit({
          type: 'connection',
          state: { status: 'live', since: okNow },
        });
        this.emitLog({
          timestamp: okNow,
          kind: 'system',
          nodeId: 'GW-01',
          title: 'Koneksi ke gateway GW-01 pulih',
        });
        this.startEmitters();
      }, 1200);
      this.auxTimers.push(t);
    }
  }

  private startEmitters(): void {
    this.clearNodeTimers();
    const sensorNodes = this.nodes.filter((n) => n.role === 'sensor');
    // Interval 3 detik per node (dipercepat untuk demo lapangan) dan dibuat staggered ~750 ms
    sensorNodes.forEach((node, index) => {
      const initialDelay = 1200 + index * 750;
      const starter = window.setTimeout(() => {
        if (!this.connected || this.gatewayFailed) return;
        this.tickNode(node);
        const interval = window.setInterval(() => {
          if (!this.connected || this.gatewayFailed) return;
          this.tickNode(node);
        }, node.expectedIntervalMs);
        this.nodeTimers.push(interval);
      }, initialDelay);
      this.nodeTimers.push(starter);
    });

    // Pembaruan daya gateway dan pemeriksaan timeout offline tiap 2 detik
    const watchdog = window.setInterval(() => {
      if (!this.connected || this.gatewayFailed) return;
      this.checkOfflineNodes();
    }, 2000);
    this.nodeTimers.push(watchdog);
  }

  private tickNode(node: SensorNode, overrideAlpha?: number): void {
    const now = Date.now();
    const def = SCENARIOS[this.scenario];
    const target = def.nodes[node.id];
    const state = this.simState[node.id];
    if (!target || !state) return;

    // Jika skenario gangguan mematikan node ini setelah jeda tertentu, hentikan pengiriman paket
    if (target.offlineAfterMs !== undefined && now - this.scenarioStartedAt >= target.offlineAfterMs) {
      return;
    }

    const elapsed = Math.max(0, now - this.scenarioStartedAt);
    const alpha =
      overrideAlpha ?? Math.min(0.45, Math.max(0.12, (node.expectedIntervalMs / def.rampDurationMs) * 1.4));
    void elapsed;

    state.lastSentAt = now;
    state.readingCount += 1;

    const reading = buildGasReading(node, state, target, alpha, now);
    const lora = buildLoRaMetrics(node, state, target, alpha, now);

    this.emit({ type: 'reading', reading });
    this.emit({ type: 'lora', metrics: lora });

    const sirenState = this.sirens[node.id];
    const isSirenActive = sirenState?.siren === 'active';

    if (state.readingCount % 5 === 1 || target.batteryTarget !== undefined) {
      const power = buildSolarPower(node, state, target, isSirenActive, now);
      this.emit({ type: 'power', status: power });

      if (
        power.batteryPercent < POWER_THRESHOLDS.batteryLowPercent &&
        !this.lowBatteryNotified.has(node.id)
      ) {
        this.lowBatteryNotified.add(node.id);
        this.emitLog({
          timestamp: now,
          kind: 'device',
          level: 'waspada',
          nodeId: node.id,
          title: `Baterai ${node.id} rendah (${power.batteryPercent}%)`,
          detail: `Tegangan ${power.batteryVoltage.toFixed(1).replace('.', ',')} V, estimasi sisa ${power.estimatedRuntimeHours.toFixed(0)} jam.`,
        });
        this.dispatchTelegram(
          ['pos-pengamatan'],
          `[TEKNIS] IjenSafe ${node.id} ${node.area}: baterai surya ${power.batteryPercent}% (${power.batteryVoltage.toFixed(1).replace('.', ',')} V), estimasi ${power.estimatedRuntimeHours.toFixed(0)} jam.`,
          now,
          'waspada',
          node.id
        );
      }
    }

    const nextLevel = computeNodeLevel(reading);
    const prevLevel = this.lastLevels[node.id] ?? 'aman';
    this.lastLevels[node.id] = nextLevel;

    // Kembalikan perangkat dari 'unknown' jika node baru pulih dari offline
    if (this.offlineNotified.has(node.id)) {
      this.offlineNotified.delete(node.id);
      this.emitLog({
        timestamp: now,
        kind: 'system',
        nodeId: node.id,
        title: `Paket LoRa dari ${node.id} diterima kembali`,
      });
    }

    this.syncAutoSiren(node, nextLevel, now);

    if (nextLevel !== prevLevel) {
      const latencyMs = reading.receivedAt - reading.timestamp;
      if (LEVEL_ORDER[nextLevel] > LEVEL_ORDER[prevLevel]) {
        const triggerText = `SO2 ${reading.so2Ppm.toFixed(1).replace('.', ',')} ppm, H2S ${reading.h2sPpm.toFixed(1).replace('.', ',')} ppm, CO2 ${Math.round(reading.co2Ppm).toLocaleString('id-ID')} ppm`;
        this.emitLog({
          timestamp: now,
          kind: 'alert',
          level: nextLevel,
          nodeId: node.id,
          latencyMs,
          title: `Status ${node.id} (${node.area}) naik ke ${LEVEL_LABEL[nextLevel]}`,
          detail: triggerText,
        });

        const recipients: RecipientGroup[] =
          nextLevel === 'waspada'
            ? ['pos-pengamatan', 'bksda', 'bpbd', 'pengelola-wisata']
            : ['pos-pengamatan', 'bksda', 'bpbd', 'pengelola-wisata', 'penambang', 'warga'];

        const actionAdvice =
          nextLevel === 'awas'
            ? 'Sirene aktif. Tinggalkan dasar kawah dan ikuti jalur evakuasi ke Paltuding.'
            : nextLevel === 'siaga'
              ? 'Lampu peringatan aktif. Tutup akses pendakian kawah.'
              : 'Batasi aktivitas di dasar kawah.';

        const msg = `[${LEVEL_LABEL[nextLevel]}] IjenSafe ${node.id} ${node.area}: SO2 ${reading.so2Ppm.toFixed(1).replace('.', ',')} ppm, H2S ${reading.h2sPpm.toFixed(1).replace('.', ',')} ppm. ${actionAdvice}`;
        this.dispatchTelegram(recipients, msg, reading.timestamp, nextLevel, node.id);
      } else if (nextLevel === 'aman') {
        this.emitLog({
          timestamp: now,
          kind: 'alert',
          level: 'aman',
          nodeId: node.id,
          latencyMs,
          title: `Konsentrasi gas di ${node.id} (${node.area}) kembali AMAN`,
        });
        this.dispatchTelegram(
          ['pos-pengamatan', 'bksda', 'bpbd', 'pengelola-wisata'],
          `[AMAN] IjenSafe ${node.id} ${node.area}: konsentrasi gas kembali di bawah batas waspada (SO2 ${reading.so2Ppm.toFixed(1).replace('.', ',')} ppm).`,
          reading.timestamp,
          'aman',
          node.id
        );
      }
    }
  }

  private checkOfflineNodes(): void {
    const now = Date.now();
    for (const node of this.nodes) {
      if (node.role === 'gateway') continue;
      const sim = this.simState[node.id];
      if (!sim) continue;
      const isOffline = now - sim.lastSentAt > LORA_THRESHOLDS.offlineMultiplier * node.expectedIntervalMs;
      if (isOffline && !this.offlineNotified.has(node.id)) {
        this.offlineNotified.add(node.id);
        const currentSiren = this.sirens[node.id];
        if (currentSiren && currentSiren.siren !== 'unknown') {
          const unknownState: SirenState = {
            ...currentSiren,
            siren: 'unknown',
            lamp: 'unknown',
            lastChangedAt: now,
            reason: 'Node tidak mengirim paket LoRa',
          };
          this.sirens[node.id] = unknownState;
          this.emit({ type: 'siren', state: unknownState });
        }
        this.emitLog({
          timestamp: now,
          kind: 'system',
          level: 'waspada',
          nodeId: node.id,
          title: `${node.id} (${node.area}) tidak mengirim paket LoRa (Offline)`,
          detail: 'Periksa tautan LoRa, antena, dan catu daya surya di titik pantau.',
        });
        this.dispatchTelegram(
          ['pos-pengamatan'],
          `[OFFLINE] IjenSafe ${node.id} ${node.area}: tidak ada paket LoRa lebih dari 9 detik.`,
          now,
          'waspada',
          node.id
        );
      }
    }
  }

  private resolveAutoDeviceState(
    nodeId: string,
    level: HazardLevel,
    now: number,
    keepSuppression: boolean
  ): SirenState {
    const prev = this.sirens[nodeId];
    const suppressed =
      keepSuppression && prev?.suppressedUntil !== null && prev !== undefined && (prev.suppressedUntil ?? 0) > now;

    const wantLamp = LEVEL_ORDER[level] >= LEVEL_ORDER.siaga ? 'active' : 'standby';
    const wantSiren = level === 'awas' && !suppressed ? 'active' : 'standby';

    return {
      nodeId,
      siren: wantSiren,
      lamp: wantLamp,
      mode: suppressed ? 'manual' : 'auto',
      suppressedUntil: suppressed ? prev.suppressedUntil : null,
      lastChangedAt: now,
      reason:
        wantSiren === 'active'
          ? 'Peringatan otomatis level AWAS'
          : wantLamp === 'active'
            ? 'Lampu peringatan aktif (level SIAGA)'
            : suppressed
              ? 'Sirene diredam sementara oleh petugas'
              : null,
    };
  }

  private syncAutoSiren(node: SensorNode, level: HazardLevel, now: number): void {
    if (!node.hasSiren && !node.hasLamp) return;
    const prev = this.sirens[node.id];
    if (!prev) return;
    if (prev.siren === 'test') return;

    const next = this.resolveAutoDeviceState(node.id, level, now, true);
    if (prev.siren !== next.siren || prev.lamp !== next.lamp || prev.mode !== next.mode) {
      this.sirens[node.id] = next;
      this.emit({ type: 'siren', state: next });

      if (next.siren === 'active' && prev.siren !== 'active') {
        this.emitLog({
          timestamp: now,
          kind: 'device',
          level: 'awas',
          nodeId: node.id,
          title: `Sirene & lampu ${node.id} aktif otomatis`,
        });
      } else if (next.lamp === 'active' && prev.lamp !== 'active') {
        this.emitLog({
          timestamp: now,
          kind: 'device',
          level: 'siaga',
          nodeId: node.id,
          title: `Lampu peringatan ${node.id} aktif otomatis`,
        });
      } else if (next.siren === 'standby' && next.lamp === 'standby' && prev.siren !== 'unknown') {
        this.emitLog({
          timestamp: now,
          kind: 'device',
          level: 'aman',
          nodeId: node.id,
          title: `Sirene & lampu ${node.id} kembali ke mode siaga`,
        });
      }
    }
  }

  private dispatchTelegram(
    recipients: RecipientGroup[],
    message: string,
    triggerSampleTs: number,
    level: HazardLevel,
    nodeId: string
  ): void {
    recipients.forEach((recipient, idx) => {
      const queuedAt = Date.now();
      this.emitLog({
        timestamp: queuedAt,
        kind: 'telegram',
        level,
        nodeId,
        title: `Mengirim notifikasi Telegram ke ${recipientLabel(recipient)}`,
        telegram: {
          recipient,
          status: 'queued',
          latencyMs: null,
          message,
        },
      });

      const delay = 600 + idx * 380 + Math.round(Math.random() * 550);
      const timer = window.setTimeout(() => {
        if (this.gatewayFailed) return;
        const sentAt = Date.now();
        const shouldSimulateRetry = Math.random() < 0.08;
        if (shouldSimulateRetry) {
          this.emitLog({
            timestamp: sentAt,
            kind: 'telegram',
            level,
            nodeId,
            title: `Pengiriman ke ${recipientLabel(recipient)} gagal, mencoba ulang`,
            telegram: {
              recipient,
              status: 'failed',
              latencyMs: null,
              message,
            },
          });
          const retryTimer = window.setTimeout(() => {
            if (this.gatewayFailed) return;
            const retrySentAt = Date.now();
            const latencyMs = retrySentAt - triggerSampleTs;
            this.emitLog({
              timestamp: retrySentAt,
              kind: 'telegram',
              level,
              nodeId,
              latencyMs,
              title: `Telegram terkirim ke ${recipientLabel(recipient)}`,
              telegram: {
                recipient,
                status: 'sent',
                latencyMs,
                message,
              },
            });
          }, 1100);
          this.auxTimers.push(retryTimer);
          return;
        }

        const latencyMs = sentAt - triggerSampleTs;
        this.emitLog({
          timestamp: sentAt,
          kind: 'telegram',
          level,
          nodeId,
          latencyMs,
          title: `Telegram terkirim ke ${recipientLabel(recipient)}`,
          telegram: {
            recipient,
            status: 'sent',
            latencyMs,
            message,
          },
        });
      }, delay);
      this.auxTimers.push(timer);
    });
  }

  private emitLog(partial: Omit<AlertLogItem, 'id'>): void {
    this.logSeq += 1;
    const item: AlertLogItem = {
      id: `log-${partial.timestamp}-${this.logSeq}`,
      ...partial,
    };
    this.emit({ type: 'log', item });
  }

  private emit(event: TelemetryEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  private clearNodeTimers(): void {
    for (const id of this.nodeTimers) {
      window.clearInterval(id);
      window.clearTimeout(id);
    }
    this.nodeTimers = [];
  }

  private clearTimers(): void {
    this.clearNodeTimers();
    for (const id of this.auxTimers) {
      window.clearTimeout(id);
    }
    this.auxTimers = [];
  }
}

export function recipientLabel(group: RecipientGroup): string {
  switch (group) {
    case 'pos-pengamatan':
      return 'Pos Pengamatan Gunung Ijen';
    case 'bksda':
      return 'BKSDA';
    case 'bpbd':
      return 'BPBD';
    case 'pengelola-wisata':
      return 'Pengelola wisata';
    case 'penambang':
      return 'Penambang belerang';
    case 'warga':
      return 'Warga sekitar';
  }
}

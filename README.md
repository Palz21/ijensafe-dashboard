# IjenSafe Dashboard

Dashboard operasional untuk Sistem Peringatan Dini Gas Beracun Kawah Ijen (SO2, H2S, CO2 NDIR, suhu, kelembapan) berbasis jaringan LoRa bertenaga surya, sirene dan lampu peringatan otomatis, serta distribusi notifikasi Telegram.

## Cara Menjalankan

```bash
npm install
npm run dev
```

Untuk build produksi dan pengecekan tipe TypeScript:

```bash
npm run build
```

## Tautan Demo Cepat (Mode Simulasi)

Saat menggunakan `MockTelemetryAdapter` (bawaan), skenario dan tema dapat dibuka langsung lewat parameter URL:

- `?scenario=normal` : kondisi aman di seluruh titik pantau
- `?scenario=waspada` : peningkatan SO2 dan H2S di dasar kawah
- `?scenario=darurat` : semburan gas beracun (status AWAS, sirene dan notifikasi Telegram aktif)
- `?scenario=gangguan` : gangguan sinyal LoRa hingga node offline dan baterai rendah
- `?theme=light` atau `?theme=night` : memaksa Mode Siang (lapangan) atau Mode Malam (ruang kontrol)

Contoh: `http://localhost:5173/?scenario=darurat&theme=night`

## Struktur Folder

- `src/config/thresholds.ts` : ambang gas SO2/H2S/CO2, rujukan Hazard Quotient SO2 WHO, batas sinyal LoRa, dan kapasitas baterai
- `src/services/telemetry/types.ts` : kontrak TypeScript `TelemetryAdapter`, `TelemetryEvent`, `DeviceCommand`, `SensorNode`, `GasReading`, `LoRaMetrics`, `SolarPowerStatus`, `SirenState`, dan `AlertLogItem`
- `src/services/telemetry/mock/` : `MockTelemetryAdapter` beserta profil node dan skenario uji lapangan
- `src/services/telemetry/websocket/` : `WebSocketTelemetryAdapter` untuk gateway nyata (siap disambungkan ke backend WebSocket/REST)
- `src/domain/` : perhitungan status bahaya, rekomendasi akses, kualitas link LoRa, agregasi bucket grafik, dan pemformatan waktu WIB (`id-ID`)
- `src/state/` : `TelemetryStore` (`useSyncExternalStore`) dan `TelemetryProvider`
- `src/components/` : komponen UI yang terpisah sepenuhnya dari sumber data
- `src/styles/index.css` : token semantik Mode Siang dan Mode Malam

## Arsitektur Adapter (Protocol-Agnostic)

UI tidak pernah berkomunikasi langsung dengan WebSocket, MQTT, ataupun REST API. Seluruh data mengalir melalui satu kontrak:

```
[Gateway LoRa / Simulasi]
          |
          v
  TelemetryAdapter  (MockTelemetryAdapter / WebSocketTelemetryAdapter / MqttTelemetryAdapter)
          |  emit TelemetryEvent
          v
    TelemetryStore  (useSyncExternalStore)
          |
          v
   Komponen UI React
```

### Mengganti Simulasi ke Perangkat Nyata

#### 1. Menggunakan WebSocket + REST API
1. Salin `.env.example` menjadi `.env`.
2. Set variabel berikut:
   ```env
   VITE_TELEMETRY_SOURCE=websocket
   VITE_TELEMETRY_WS_URL=wss://gateway.ijensafe.example/ws
   VITE_TELEMETRY_API_URL=https://gateway.ijensafe.example/api
   ```
3. Pastikan backend gateway menyediakan endpoint:
   - `GET /nodes` : mengembalikan `SensorNode[]`
   - `GET /history?node=NODE-01&from=<epochMs>&to=<epochMs>` : mengembalikan `GasReading[]`
   - `POST /commands` : menerima `DeviceCommand` dan mengembalikan `{ "ok": true, "message": "..." }`
4. Kirim pesan JSON lewat WebSocket sesuai union `TelemetryEvent`:

```json
{
  "type": "reading",
  "reading": {
    "nodeId": "NODE-01",
    "timestamp": 1765000000000,
    "receivedAt": 1765000001850,
    "so2Ppm": 3.4,
    "h2sPpm": 6.2,
    "co2Ppm": 1850,
    "temperatureC": 14.2,
    "humidityRh": 88
  }
}
```

Contoh event `lora`, `power`, `siren`, dan `log`:

```json
{ "type": "lora", "metrics": { "nodeId": "NODE-01", "rssiDbm": -107, "snrDb": -1.5, "packetDeliveryRate": 0.96, "spreadingFactor": 10, "hopVia": "NODE-02", "linkDistanceKm": 3.4, "lastSeen": 1765000001850 } }
{ "type": "power", "status": { "nodeId": "NODE-01", "batteryPercent": 82, "batteryVoltage": 13.2, "chargeState": "charging", "solarWatts": 12.4, "estimatedRuntimeHours": 140, "timestamp": 1765000001850 } }
{ "type": "siren", "state": { "nodeId": "NODE-01", "siren": "active", "lamp": "active", "mode": "auto", "suppressedUntil": null, "lastChangedAt": 1765000001850, "reason": "Peringatan otomatis level AWAS" } }
{ "type": "log", "item": { "id": "tg-101", "timestamp": 1765000004200, "kind": "telegram", "level": "awas", "nodeId": "NODE-01", "latencyMs": 4200, "title": "Telegram terkirim ke BPBD", "telegram": { "recipient": "bpbd", "status": "sent", "latencyMs": 4200, "message": "[AWAS] SO2 24,8 ppm di Dasar Kawah." } } }
```

#### 2. Menggunakan MQTT (via WebSocket Broker)
1. Pasang `mqtt` (`npm install mqtt`) dan aktifkan listener WebSocket di broker MQTT (mis. Mosquitto/EMQX).
2. Buat kelas `MqttTelemetryAdapter implements TelemetryAdapter` di `src/services/telemetry/mqtt/MqttTelemetryAdapter.ts`.
3. Subscribe topik seperti `ijensafe/+/gas`, `ijensafe/+/lora`, `ijensafe/+/power`, dan `ijensafe/+/siren`, lalu petakan payload menjadi `TelemetryEvent` dan teruskan ke listener.
4. Daftarkan `case 'mqtt':` di `src/services/telemetry/index.ts`. Komponen UI tidak perlu diubah.

#### 3. Menggunakan REST Polling
Buat adapter baru yang menjalankan `setInterval` memanggil endpoint `/latest`, membandingkan timestamp sampel terbaru, lalu memanggil listener dengan event `reading`, `lora`, `power`, dan `siren`.

## Konfigurasi Ambang Batas

Nilai awal di `src/config/thresholds.ts` merujuk pada batas paparan kerja NIOSH/OSHA dan pedoman WHO 10 menit untuk SO2 (`500 ug/m3`). Nilai tersebut adalah konfigurasi awal prototipe dan wajib disahkan bersama Pos Pengamatan Gunung Ijen (PVMBG), BKSDA, dan BPBD sebelum dipakai dalam operasi resmi.

## Sistem Tema & Aksesibilitas

- **Tanpa flash saat muat ulang:** skrip inline di `<head>` (`index.html`) membaca `?theme=`, lalu `localStorage['ijensafe-theme']`, lalu `prefers-color-scheme`, dan langsung menyetel `data-theme="light"` atau `data-theme="night"` sebelum CSS dirender.
- **Keterbacaan & aksesibilitas:** seluruh angka sensor dan waktu memakai `Atkinson Hyperlegible Mono` dengan `tabular-nums`, status bahaya selalu dipadukan dengan ikon, teks, dan tangga 4 segmen (tidak hanya warna), semua target sentuh minimal 44x44 px, dialog memakai elemen `<dialog>` bawaan dengan dukungan `Escape`, serta menghormati `prefers-reduced-motion`.

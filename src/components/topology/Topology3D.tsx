import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RadioTower, RotateCcw, WifiOff } from 'lucide-react';
import { LEVEL_LABEL } from '../../config/thresholds';
import { formatGasValue } from '../../domain/format';
import { isNodeOffline, nodeLevel } from '../../domain/hazard';
import { evaluateLinkQuality, type LinkQuality } from '../../domain/link';
import type { ThemeMode } from '../../hooks/useTheme';
import type {
  GasReading,
  HazardLevel,
  LoRaMetrics,
  SensorNode,
} from '../../services/telemetry/types';
import { LevelLadder } from '../common/LevelLadder';
import {
  applyTerrainVertexColors,
  buildContourLinesGeometry,
  buildLoRaArcCurve,
  buildTerrainGeometry,
  buildTerrainSkirtGeometry,
  buildTrailPoints,
  CAMERA_PRESETS,
  CRATER_CENTER,
  getNodeWorldPosition,
  getTerrainPalette,
  LAKE_LEVEL,
  type CameraPreset,
} from './ijenTerrain';

export interface Topology3DProps {
  nodes: SensorNode[];
  readings: Record<string, GasReading>;
  loras: Record<string, LoRaMetrics>;
  packetPulseAt: Record<string, number>;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  theme: ThemeMode;
  now: number;
  onFallbackTo2D?: () => void;
}

function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

function statusHexColor(level: HazardLevel | 'offline' | 'gateway', theme: ThemeMode): number {
  if (level === 'gateway') return theme === 'night' ? 0x4fc3c9 : 0x00727a;
  if (level === 'offline') return theme === 'night' ? 0x666f6b : 0x6b726d;
  if (level === 'awas') return theme === 'night' ? 0xd93d45 : 0xc21e1e;
  if (level === 'siaga') return theme === 'night' ? 0xf08a2c : 0xe26a00;
  if (level === 'waspada') return theme === 'night' ? 0xe9c02a : 0xb38900;
  return theme === 'night' ? 0x2e9e52 : 0x1e7a3c;
}

function createSoftPlumeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      4,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface NodeMeshHandles {
  mastMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  selectRing: THREE.Mesh;
  worldTop: THREE.Vector3;
}

interface LinkMeshHandles {
  curve: THREE.QuadraticBezierCurve3;
  solidLine: THREE.Line;
  dashedLine: THREE.Line;
  solidMat: THREE.LineBasicMaterial;
  dashedMat: THREE.LineDashedMaterial;
  pulseMesh: THREE.Mesh;
  pulseMat: THREE.MeshBasicMaterial;
}

interface CameraAnim {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startedAt: number;
  durationMs: number;
}

interface PlumeSpriteInfo {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  scale: number;
}

export default function Topology3D({
  nodes,
  readings,
  loras,
  packetPulseAt,
  selectedNodeId,
  onSelectNode,
  theme,
  now,
  onFallbackTo2D,
}: Topology3DProps) {
  const [webglError, setWebglError] = useState<string | null>(() =>
    isWebGLAvailable() ? null : 'Browser tidak mendukung akselerasi WebGL.'
  );
  const [activePreset, setActivePreset] = useState<CameraPreset['id'] | null>('ikhtisar');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const markerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lakeLabelRef = useRef<HTMLDivElement | null>(null);

  const sceneObjectsRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    terrainGeo: THREE.BufferGeometry;
    contourMinorMat: THREE.LineBasicMaterial;
    contourMajorMat: THREE.LineBasicMaterial;
    skirtMat: THREE.MeshStandardMaterial;
    lakeMat: THREE.MeshStandardMaterial;
    trailMat: THREE.LineBasicMaterial;
    hemiLight: THREE.HemisphereLight;
    dirLight: THREE.DirectionalLight;
    nodeHandles: Map<string, NodeMeshHandles>;
    linkHandles: Map<string, LinkMeshHandles>;
    plumeSprites: PlumeSpriteInfo[];
    plumeMat: THREE.SpriteMaterial;
    activePulses: Map<string, number>;
    lastSeenPulseAt: Record<string, number>;
    cameraAnim: CameraAnim | null;
    lakeAnchor: THREE.Vector3;
  } | null>(null);

  const prevSelectedRef = useRef<string>(selectedNodeId);
  const reducedMotionRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const animateCameraTo = useCallback(
    (pos: [number, number, number], target: [number, number, number], durationMs = 520) => {
      const obj = sceneObjectsRef.current;
      if (!obj) return;
      const endPos = new THREE.Vector3(pos[0], pos[1], pos[2]);
      const endTarget = new THREE.Vector3(target[0], target[1], target[2]);
      if (reducedMotionRef.current || durationMs <= 0) {
        obj.camera.position.copy(endPos);
        obj.controls.target.copy(endTarget);
        obj.controls.update();
        obj.cameraAnim = null;
        return;
      }
      obj.cameraAnim = {
        startPos: obj.camera.position.clone(),
        endPos,
        startTarget: obj.controls.target.clone(),
        endTarget,
        startedAt: performance.now(),
        durationMs,
      };
    },
    []
  );

  const handlePresetClick = useCallback(
    (preset: CameraPreset) => {
      setActivePreset(preset.id);
      animateCameraTo(preset.position, preset.target, 520);
    },
    [animateCameraTo]
  );

  // Inisialisasi WebGL scene satu kali saat komponen terpasang
  useEffect(() => {
    if (webglError) return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglError('Gagal menginisialisasi konteks WebGL.');
      return;
    }

    const palette = getTerrainPalette(theme);
    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 240);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Konteks grafis WebGL terputus.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(palette.bg);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.2, 120);
    const defaultPreset = CAMERA_PRESETS[0]!;
    camera.position.set(...defaultPreset.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...defaultPreset.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 6.5;
    controls.maxDistance = 30;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI / 2 - 0.12;
    controls.enablePan = true;
    controls.update();

    // Pencahayaan kartografi lembut
    const hemiLight = new THREE.HemisphereLight(
      palette.ambientSky,
      palette.ambientGround,
      0.95
    );
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(palette.sunColor, palette.sunIntensity);
    dirLight.position.set(-14, 22, 12);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x8bb8ba, 0.35);
    rimLight.position.set(14, 10, -12);
    scene.add(rimLight);

    // 1. Mesh Topografi Kawah Ijen
    const terrainGeo = buildTerrainGeometry(96, 68);
    applyTerrainVertexColors(terrainGeo, palette);
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: false,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrainMesh);

    // 2. Garis kontur elevasi (minor & mayor)
    const contours = buildContourLinesGeometry(terrainGeo, 0.55);
    const contourMinorMat = new THREE.LineBasicMaterial({
      color: palette.contourMinor,
      transparent: true,
      opacity: 0.38,
    });
    const contourMajorMat = new THREE.LineBasicMaterial({
      color: palette.contourMajor,
      transparent: true,
      opacity: 0.68,
    });
    scene.add(new THREE.LineSegments(contours.minor, contourMinorMat));
    scene.add(new THREE.LineSegments(contours.major, contourMajorMat));

    // 3. Dinding dasar blok maket (plinth skirt)
    const skirtGeo = buildTerrainSkirtGeometry(96, 68);
    const skirtMat = new THREE.MeshStandardMaterial({
      color: palette.plinth,
      roughness: 0.95,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    scene.add(new THREE.Mesh(skirtGeo, skirtMat));

    // 4. Danau Kawah Ijen (permukaan air biru-hijau di dasar kaldera)
    const lakeGeo = new THREE.CircleGeometry(2.75, 48);
    lakeGeo.scale(1.14, 0.8, 1);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMat = new THREE.MeshStandardMaterial({
      color: palette.lake,
      emissive: theme === 'night' ? 0x164a4e : 0x053a3e,
      emissiveIntensity: theme === 'night' ? 0.55 : 0.15,
      roughness: 0.22,
      metalness: 0.14,
      transparent: true,
      opacity: 0.95,
    });
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
    lakeMesh.position.set(CRATER_CENTER.x + 0.12, LAKE_LEVEL, CRATER_CENTER.z - 0.1);
    scene.add(lakeMesh);

    // 5. Garis jalur pendakian Permukiman -> Paltuding -> Pos Bunder -> Bibir -> Dasar Kawah
    const trailPts = buildTrailPoints();
    const trailGeo = new THREE.BufferGeometry().setFromPoints(trailPts);
    const trailMat = new THREE.LineBasicMaterial({
      color: palette.trail,
      transparent: true,
      opacity: 0.72,
    });
    scene.add(new THREE.Line(trailGeo, trailMat));

    // 6. Pylon 3D per node
    const nodeHandles = new Map<string, NodeMeshHandles>();
    const mastGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.65, 10);
    const headGeo = new THREE.SphereGeometry(0.18, 16, 12);
    const ringGeo = new THREE.RingGeometry(0.24, 0.36, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const selectRingGeo = new THREE.RingGeometry(0.42, 0.56, 32);
    selectRingGeo.rotateX(-Math.PI / 2);

    const accentHex = theme === 'night' ? 0x4fc3c9 : 0x00727a;
    const selectRingMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      side: THREE.DoubleSide,
    });

    for (const node of nodes) {
      const pos = getNodeWorldPosition(node.id);
      const group = new THREE.Group();
      group.position.copy(pos);

      const initialColor = statusHexColor(
        node.role === 'gateway' ? 'gateway' : 'aman',
        theme
      );
      const mastMat = new THREE.MeshStandardMaterial({
        color: initialColor,
        roughness: 0.45,
      });
      const headMat = new THREE.MeshStandardMaterial({
        color: initialColor,
        roughness: 0.35,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: initialColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });

      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.y = 0.32;
      group.add(mast);

      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 0.66;
      group.add(head);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.05;
      group.add(ring);

      const selectRing = new THREE.Mesh(selectRingGeo, selectRingMat);
      selectRing.position.y = 0.08;
      selectRing.visible = node.id === selectedNodeId;
      group.add(selectRing);

      scene.add(group);

      nodeHandles.set(node.id, {
        mastMat,
        headMat,
        ringMat,
        selectRing,
        worldTop: new THREE.Vector3(pos.x, pos.y + 0.92, pos.z),
      });
    }

    // 7. Busur tautan LoRa 3D & bola pulsa paket
    const linkHandles = new Map<string, LinkMeshHandles>();
    const pulseGeo = new THREE.SphereGeometry(0.14, 12, 10);

    for (const node of nodes) {
      if (!node.uplink) continue;
      const curve = buildLoRaArcCurve(node.id, node.uplink);
      const arcPts = curve.getPoints(36);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);

      const solidMat = new THREE.LineBasicMaterial({
        color: theme === 'night' ? 0xa9b2ad : 0x4a524c,
        transparent: true,
        opacity: 0.78,
      });
      const solidLine = new THREE.Line(arcGeo, solidMat);
      scene.add(solidLine);

      const dashedGeo = arcGeo.clone();
      const dashedMat = new THREE.LineDashedMaterial({
        color: theme === 'night' ? 0xf0cd4a : 0x7a5b00,
        dashSize: 0.35,
        gapSize: 0.25,
        transparent: true,
        opacity: 0.9,
      });
      const dashedLine = new THREE.Line(dashedGeo, dashedMat);
      dashedLine.computeLineDistances();
      dashedLine.visible = false;
      scene.add(dashedLine);

      const pulseMat = new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.95,
      });
      const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
      pulseMesh.visible = false;
      scene.add(pulseMesh);

      linkHandles.set(node.id, {
        curve,
        solidLine,
        dashedLine,
        solidMat,
        dashedMat,
        pulseMesh,
        pulseMat,
      });
    }

    // 8. Lapisan kabut gas lembut di sekitar dasar kawah (aktif saat Waspada/Siaga/Awas)
    const plumeTex = createSoftPlumeTexture();
    const plumeMat = new THREE.SpriteMaterial({
      map: plumeTex,
      color: 0xe26a00,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const plumeSprites: PlumeSpriteInfo[] = [];
    const n1Pos = getNodeWorldPosition('NODE-01');
    const plumeOffsets: [number, number, number, number][] = [
      [0.1, 1.2, -0.2, 3.2],
      [-0.55, 1.95, -0.45, 3.9],
      [0.65, 1.8, -0.75, 3.5],
      [-1.15, 2.75, -0.65, 4.6],
      [0.2, 2.85, -0.15, 4.2],
    ];
    plumeOffsets.forEach(([ox, oy, oz, scale], i) => {
      const sprite = new THREE.Sprite(plumeMat);
      sprite.position.set(n1Pos.x + ox, n1Pos.y + oy, n1Pos.z + oz);
      sprite.scale.set(scale, scale * 0.72, 1);
      sprite.visible = false;
      scene.add(sprite);
      plumeSprites.push({
        sprite,
        baseX: n1Pos.x + ox,
        baseY: n1Pos.y + oy,
        baseZ: n1Pos.z + oz,
        phase: i * 1.3,
        scale,
      });
    });

    sceneObjectsRef.current = {
      scene,
      camera,
      controls,
      terrainGeo,
      contourMinorMat,
      contourMajorMat,
      skirtMat,
      lakeMat,
      trailMat,
      hemiLight,
      dirLight,
      nodeHandles,
      linkHandles,
      plumeSprites,
      plumeMat,
      activePulses: new Map(),
      lastSeenPulseAt: {},
      cameraAnim: null,
      lakeAnchor: new THREE.Vector3(
        CRATER_CENTER.x + 1.55,
        LAKE_LEVEL + 0.35,
        CRATER_CENTER.z - 0.5
      ),
    };

    const onControlsStart = () => {
      if (sceneObjectsRef.current) {
        sceneObjectsRef.current.cameraAnim = null;
      }
      setActivePreset(null);
    };
    controls.addEventListener('start', onControlsStart);

    // ResizeObserver agar kanvas selalu tajam dan tidak memicu horizontal overflow
    let currentW = width;
    let currentH = height;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 240);
      const h = Math.max(Math.floor(entry.contentRect.height), 220);
      if (w === currentW && h === currentH) return;
      currentW = w;
      currentH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    // Loop render 60fps
    let rafId = 0;
    const projVec = new THREE.Vector3();

    const tick = (frameTime: number) => {
      rafId = window.requestAnimationFrame(tick);
      const obj = sceneObjectsRef.current;
      if (!obj) return;

      // Interpolasi kamera halus saat memilih preset atau klik node
      if (obj.cameraAnim) {
        const elapsed = frameTime - obj.cameraAnim.startedAt;
        const rawT = Math.min(1, elapsed / obj.cameraAnim.durationMs);
        const eased = 1 - Math.pow(1 - rawT, 3); // ease-out cubic
        camera.position.lerpVectors(obj.cameraAnim.startPos, obj.cameraAnim.endPos, eased);
        controls.target.lerpVectors(obj.cameraAnim.startTarget, obj.cameraAnim.endTarget, eased);
        if (rawT >= 1) obj.cameraAnim = null;
      }

      controls.update();

      // Animasi pulsa paket LoRa satu kali jalan (650 ms ease-out)
      const pulseDuration = 650;
      for (const [nodeId, startedAt] of obj.activePulses.entries()) {
        const handle = obj.linkHandles.get(nodeId);
        if (!handle) {
          obj.activePulses.delete(nodeId);
          continue;
        }
        const t = (frameTime - startedAt) / pulseDuration;
        if (t >= 1 || reducedMotionRef.current) {
          handle.pulseMesh.visible = false;
          obj.activePulses.delete(nodeId);
        } else {
          const eased = 1 - Math.pow(1 - t, 2);
          handle.curve.getPoint(eased, handle.pulseMesh.position);
          handle.pulseMesh.visible = true;
          handle.pulseMat.opacity = 1 - eased * 0.45;
        }
      }

      // Gerakan halus kabut gas saat aktif (diam di bawah prefers-reduced-motion)
      if (obj.plumeMat.opacity > 0.01 && !reducedMotionRef.current) {
        const sec = frameTime * 0.00055;
        for (const p of obj.plumeSprites) {
          p.sprite.position.y = p.baseY + Math.sin(sec + p.phase) * 0.16;
          p.sprite.position.x = p.baseX + Math.cos(sec * 0.7 + p.phase) * 0.18;
        }
      }

      renderer.render(scene, camera);

      // Proyeksi koordinat 3D ke tombol HTML overlay tanpa memicu re-render React
      for (const [nodeId, handle] of obj.nodeHandles.entries()) {
        const el = markerRefs.current[nodeId];
        if (!el) continue;
        projVec.copy(handle.worldTop).project(camera);
        if (projVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        } else {
          const sx = (projVec.x * 0.5 + 0.5) * currentW;
          const sy = (-projVec.y * 0.5 + 0.5) * currentH;
          const clampedX = Math.max(46, Math.min(currentW - 46, sx));
          const clampedY = Math.max(26, Math.min(currentH - 26, sy));
          el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
        }
      }

      const lakeEl = lakeLabelRef.current;
      if (lakeEl) {
        projVec.copy(obj.lakeAnchor).project(camera);
        if (projVec.z > 1) {
          lakeEl.style.opacity = '0';
        } else {
          const lx = (projVec.x * 0.5 + 0.5) * currentW;
          const ly = (-projVec.y * 0.5 + 0.5) * currentH;
          lakeEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0) translate(-50%, -50%)`;
          lakeEl.style.opacity = '1';
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      terrainGeo.dispose();
      terrainMat.dispose();
      contours.minor.dispose();
      contours.major.dispose();
      contourMinorMat.dispose();
      contourMajorMat.dispose();
      skirtGeo.dispose();
      skirtMat.dispose();
      lakeGeo.dispose();
      lakeMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      mastGeo.dispose();
      headGeo.dispose();
      ringGeo.dispose();
      selectRingGeo.dispose();
      selectRingMat.dispose();
      pulseGeo.dispose();
      plumeTex.dispose();
      plumeMat.dispose();

      for (const h of nodeHandles.values()) {
        h.mastMat.dispose();
        h.headMat.dispose();
        h.ringMat.dispose();
      }
      for (const l of linkHandles.values()) {
        l.solidLine.geometry.dispose();
        l.dashedLine.geometry.dispose();
        l.solidMat.dispose();
        l.dashedMat.dispose();
        l.pulseMat.dispose();
      }

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneObjectsRef.current = null;
    };
    // Sengaja hanya di-mount sekali per struktur daftar node
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes.length, webglError]);

  // Sinkronisasi warna tema Light / Night pada scene 3D tanpa remount WebGL
  useEffect(() => {
    const obj = sceneObjectsRef.current;
    if (!obj) return;
    const palette = getTerrainPalette(theme);
    obj.scene.background = new THREE.Color(palette.bg);
    applyTerrainVertexColors(obj.terrainGeo, palette);
    obj.contourMinorMat.color.copy(palette.contourMinor);
    obj.contourMajorMat.color.copy(palette.contourMajor);
    obj.skirtMat.color.setHex(palette.plinth);
    obj.lakeMat.color.setHex(palette.lake);
    obj.lakeMat.emissive.setHex(theme === 'night' ? 0x164a4e : 0x053a3e);
    obj.lakeMat.emissiveIntensity = theme === 'night' ? 0.55 : 0.15;
    obj.trailMat.color.setHex(palette.trail);
    obj.hemiLight.color.setHex(palette.ambientSky);
    obj.hemiLight.groundColor.setHex(palette.ambientGround);
    obj.dirLight.color.setHex(palette.sunColor);
    obj.dirLight.intensity = palette.sunIntensity;

    const accentHex = theme === 'night' ? 0x4fc3c9 : 0x00727a;
    for (const h of obj.nodeHandles.values()) {
      (h.selectRing.material as THREE.MeshBasicMaterial).color.setHex(accentHex);
    }
    for (const l of obj.linkHandles.values()) {
      l.pulseMat.color.setHex(accentHex);
    }
  }, [theme]);

  // Sinkronisasi warna status node, link LoRa, pulsa paket, dan kabut gas
  useEffect(() => {
    const obj = sceneObjectsRef.current;
    if (!obj) return;

    let craterHazard: HazardLevel = 'aman';

    for (const node of nodes) {
      const handle = obj.nodeHandles.get(node.id);
      const reading = readings[node.id];
      const lora = loras[node.id];
      const offline = isNodeOffline(node, lora, now);

      if (handle) {
        const statusKey: HazardLevel | 'offline' | 'gateway' =
          node.role === 'gateway' ? 'gateway' : offline ? 'offline' : nodeLevel(reading);
        const colorHex = statusHexColor(statusKey, theme);
        handle.mastMat.color.setHex(colorHex);
        handle.headMat.color.setHex(colorHex);
        handle.ringMat.color.setHex(colorHex);
        handle.selectRing.visible = node.id === selectedNodeId;

        if ((node.id === 'NODE-01' || node.id === 'NODE-02') && !offline && reading) {
          const lvl = nodeLevel(reading);
          if (lvl === 'awas') craterHazard = 'awas';
          else if (lvl === 'siaga' && craterHazard !== 'awas') craterHazard = 'siaga';
          else if (lvl === 'waspada' && craterHazard === 'aman') craterHazard = 'waspada';
        }
      }

      const link = obj.linkHandles.get(node.id);
      if (link) {
        const quality: LinkQuality = evaluateLinkQuality(node, lora, now);
        if (quality === 'offline') {
          link.solidLine.visible = false;
          link.dashedLine.visible = true;
          link.dashedMat.color.setHex(theme === 'night' ? 0x666f6b : 0x6b726d);
          link.dashedMat.opacity = 0.55;
        } else if (quality === 'lemah') {
          link.solidLine.visible = false;
          link.dashedLine.visible = true;
          link.dashedMat.color.setHex(theme === 'night' ? 0xf0cd4a : 0x8f6b00);
          link.dashedMat.opacity = 0.95;
        } else {
          link.solidLine.visible = true;
          link.dashedLine.visible = false;
          link.solidMat.color.setHex(theme === 'night' ? 0xa9b2ad : 0x4a524c);
          link.solidMat.opacity = 0.78;
        }

        const pulseAt = packetPulseAt[node.id] ?? 0;
        if (
          quality !== 'offline' &&
          pulseAt > 0 &&
          pulseAt !== obj.lastSeenPulseAt[node.id]
        ) {
          obj.lastSeenPulseAt[node.id] = pulseAt;
          if (!reducedMotionRef.current) {
            obj.activePulses.set(node.id, performance.now());
          }
        }
      }
    }

    // Perbarui intensitas dan warna kabut gas di kawah
    if (craterHazard === 'aman') {
      obj.plumeMat.opacity = 0;
      for (const p of obj.plumeSprites) p.sprite.visible = false;
    } else {
      const cfg =
        craterHazard === 'awas'
          ? { color: theme === 'night' ? 0xf25c5c : 0xc21e1e, opacity: 0.56 }
          : craterHazard === 'siaga'
            ? { color: 0xe26a00, opacity: 0.42 }
            : { color: 0xd4a400, opacity: 0.28 };
      obj.plumeMat.color.setHex(cfg.color);
      obj.plumeMat.opacity = cfg.opacity;
      for (const p of obj.plumeSprites) p.sprite.visible = true;
    }
  }, [loras, nodes, now, packetPulseAt, readings, selectedNodeId, theme]);

  // Geser kamera halus saat user mengganti node terpilih (dari marker 3D maupun NodeList)
  useEffect(() => {
    if (prevSelectedRef.current === selectedNodeId) return;
    prevSelectedRef.current = selectedNodeId;
    const pos = getNodeWorldPosition(selectedNodeId);
    setActivePreset(null);
    animateCameraTo(
      [pos.x - 4.2, pos.y + 5.2, pos.z + 7.4],
      [pos.x, pos.y + 0.3, pos.z],
      520
    );
  }, [animateCameraTo, selectedNodeId]);

  if (webglError) {
    return (
      <div className="rounded-[10px] border border-line bg-surface-2 p-5 text-sm text-ink-muted">
        <p className="font-semibold text-ink">Tampilan 3D tidak tersedia di perangkat ini</p>
        <p className="mt-1 text-xs">{webglError}</p>
        {onFallbackTo2D && (
          <button
            type="button"
            onClick={onFallbackTo2D}
            className="mt-3 min-h-[44px] rounded-[8px] bg-accent px-4 py-2 text-xs font-semibold text-on-accent"
          >
            Beralih ke skema 2D
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {/* Bar preset sudut kamera */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Sudut kamera topografi 3D"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CAMERA_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => handlePresetClick(preset)}
                className={`min-h-[40px] rounded-[8px] border px-3 py-1.5 text-xs font-semibold transition-colors active:scale-[0.98] ${
                  active
                    ? 'border-accent bg-accent text-on-accent'
                    : 'border-line bg-surface-2 text-ink-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => handlePresetClick(CAMERA_PRESETS[0]!)}
          aria-label="Reset sudut pandang 3D"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:border-line-strong hover:text-ink active:scale-[0.98]"
        >
          <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* Kanvas WebGL + tombol marker HTML terproyeksi */}
      <div
        ref={containerRef}
        className="relative aspect-[4/3] w-full overflow-hidden rounded-[10px] border border-line bg-surface-2 sm:aspect-[16/10]"
        aria-label="Model topografi 3D Kawah Ijen interaktif"
      >
        {/* Label Danau Kawah terproyeksi */}
        <div
          ref={lakeLabelRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 select-none rounded-[4px] bg-surface/85 px-1.5 py-0.5 text-[10px] font-semibold text-accent opacity-0"
        >
          Danau Kawah
        </div>

        {/* Tombol marker interaktif HTML untuk aksesibilitas keyboard & sentuh */}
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
            ? 'border-accent bg-accent-tint text-ink ring-2 ring-accent/45'
            : lvl === 'awas'
              ? 'border-st-awas-fill bg-st-awas-tint text-ink'
              : lvl === 'siaga'
                ? 'border-st-siaga-fill bg-st-siaga-tint text-ink'
                : lvl === 'waspada'
                  ? 'border-st-waspada-fill bg-st-waspada-tint text-ink'
                  : lvl === 'offline'
                    ? 'border-st-nodata-fill bg-st-nodata-tint text-ink'
                    : 'border-line-strong bg-surface/95 text-ink';

          return (
            <button
              key={node.id}
              ref={(el) => {
                markerRefs.current[node.id] = el;
              }}
              type="button"
              onClick={() => onSelectNode(node.id)}
              aria-label={ariaLabel}
              aria-pressed={selected}
              style={{ opacity: 0 }}
              className={`absolute left-0 top-0 min-h-[44px] min-w-[44px] rounded-[8px] border px-2 py-1 text-left transition-colors active:scale-[0.98] ${badgeBorder}`}
            >
              <span className="flex items-center gap-1.5">
                {isGateway ? (
                  <RadioTower size={13} strokeWidth={2} className="shrink-0 text-accent" aria-hidden="true" />
                ) : offline ? (
                  <WifiOff size={13} strokeWidth={2} className="shrink-0 text-st-nodata-fg" aria-hidden="true" />
                ) : (
                  <LevelLadder level={lvl} size="sm" />
                )}
                <span className="num whitespace-nowrap text-[11px] font-bold leading-none sm:text-xs">
                  {node.id}
                </span>
              </span>
              <span className="mt-0.5 hidden whitespace-nowrap text-[11px] leading-none text-ink-muted sm:block">
                {node.area}
              </span>
            </button>
          );
        })}
      </div>

      {/* Legenda garis LoRa dan petunjuk interaksi */}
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
        <span>Seret untuk putar, gulir untuk zoom. Model topografi representatif.</span>
      </div>
    </div>
  );
}

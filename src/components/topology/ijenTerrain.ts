import * as THREE from 'three';

export interface NodeWorldCoord {
  x: number;
  z: number;
}

// Koordinat 3D representatif kawasan Kawah Ijen (X: barat ke timur, Z: utara ke selatan)
export const NODE_WORLD_COORDS: Record<string, NodeWorldCoord> = {
  'NODE-04': { x: -8.6, z: 4.3 }, // Permukiman & Jalur Evakuasi (lereng bawah barat)
  'GW-01': { x: -4.4, z: 2.8 }, // Pos Paltuding / Pos Pengamatan
  'NODE-03': { x: -0.6, z: 1.4 }, // Pos Bunder (tengah jalur pendakian)
  'NODE-02': { x: 2.35, z: 0.45 }, // Bibir Kawah / Sunrise Point (puncak tepi barat kaldera)
  'NODE-01': { x: 4.15, z: 1.25 }, // Dasar Kawah / Area Belerang (tepi danau di dalam kaldera)
};

export const CRATER_CENTER = { x: 5.1, z: -0.25 };
export const LAKE_LEVEL = 2.85;
export const TERRAIN_WIDTH = 24;
export const TERRAIN_DEPTH = 17;

/**
 * Fungsi elevasi deterministik untuk relief topografi Kawah Ijen.
 * Menghasilkan lembah Permukiman -> Paltuding -> Pos Bunder -> punggungan Bibir Kawah
 * -> cekungan kaldera dalam dengan Danau Kawah dan tepi timur.
 */
export function sampleElevation(x: number, z: number): number {
  const dx = x - CRATER_CENTER.x;
  const dz = z - CRATER_CENTER.z;

  // Kerucut vulkanik utama (bergeser elips ke arah barat tempat jalur pendakian)
  const coneDist = Math.sqrt(dx * dx * 0.0115 + dz * dz * 0.022);
  let h = 5.45 * Math.exp(-coneDist * coneDist * 1.12);

  // Punggungan jalur pendakian dari Paltuding -> Pos Bunder -> Bibir Kawah
  const trailLineZ = 0.55 - (x - 2.2) * 0.34;
  const distToTrail = Math.abs(z - trailLineZ);
  if (x < 3.2 && x > -10.5) {
    const alongFactor = THREE.MathUtils.clamp((x + 10.5) / 13.7, 0, 1);
    const ridgeBoost = Math.exp(-distToTrail * distToTrail * 0.24) * 0.85 * alongFactor;
    h += ridgeBoost;
  }

  // Cincin bibir kaldera (sedikit lebih tinggi di tepi selatan-barat dan timur-utara)
  const rEllip = Math.sqrt((dx / 3.45) ** 2 + (dz / 2.55) ** 2);
  const rimRing = Math.exp(-((rEllip - 0.98) ** 2) / 0.065) * 0.95;
  h += rimRing;

  // Cekungan kaldera dalam (menciptakan dinding curam menuju Danau Kawah)
  const craterBowl = 3.55 * Math.exp(-Math.pow(rEllip / 0.88, 3.0));
  h -= craterBowl;

  // Teras tambang belerang di sekitar NODE-01 (sisi barat-selatan dalam kaldera)
  const dN1 = Math.hypot(x - 4.15, z - 1.25);
  h += 0.55 * Math.exp(-dN1 * dN1 * 0.85);

  // Relief lembah dan punggungan erosi vulkanik alami (halus, deterministik)
  const detail =
    Math.sin(x * 0.42 + z * 0.31) * 0.16 +
    Math.cos(x * 0.78 - z * 0.64) * 0.09 +
    Math.sin(x * 1.35 + z * 1.1) * 0.035;
  const detailMask = THREE.MathUtils.clamp(rEllip - 0.55, 0.15, 1);
  h += detail * detailMask;

  return Math.max(0.32, h);
}

export function getNodeWorldPosition(nodeId: string): THREE.Vector3 {
  const coord = NODE_WORLD_COORDS[nodeId] ?? { x: 0, z: 0 };
  const y = sampleElevation(coord.x, coord.z);
  return new THREE.Vector3(coord.x, y, coord.z);
}

export interface TerrainPalette {
  bg: number;
  lowRock: THREE.Color;
  midRock: THREE.Color;
  highRock: THREE.Color;
  craterSulfur: THREE.Color;
  contourMinor: THREE.Color;
  contourMajor: THREE.Color;
  plinth: number;
  lake: number;
  trail: number;
  ambientSky: number;
  ambientGround: number;
  sunColor: number;
  sunIntensity: number;
}

export function getTerrainPalette(theme: 'light' | 'night'): TerrainPalette {
  if (theme === 'night') {
    return {
      bg: 0x161c1a,
      lowRock: new THREE.Color('#212927'),
      midRock: new THREE.Color('#2e3835'),
      highRock: new THREE.Color('#424e4a'),
      craterSulfur: new THREE.Color('#4a4834'),
      contourMinor: new THREE.Color('#495854'),
      contourMajor: new THREE.Color('#6b807a'),
      plinth: 0x121716,
      lake: 0x2b8c93,
      trail: 0x9fb0a8,
      ambientSky: 0x9db4ad,
      ambientGround: 0x1b2321,
      sunColor: 0xdbe6e2,
      sunIntensity: 1.35,
    };
  }
  return {
    bg: 0xeff1ef,
    lowRock: new THREE.Color('#cdd3cd'),
    midRock: new THREE.Color('#dde1dc'),
    highRock: new THREE.Color('#ecefec'),
    craterSulfur: new THREE.Color('#ded8be'),
    contourMinor: new THREE.Color('#9fa7a0'),
    contourMajor: new THREE.Color('#6d776f'),
    plinth: 0xbac0ba,
    lake: 0x0b858e,
    trail: 0x455049,
    ambientSky: 0xffffff,
    ambientGround: 0x9aa39c,
    sunColor: 0xfffdf7,
    sunIntensity: 1.45,
  };
}

/**
 * Membangun mesh topografi ber-vertex-color + garis kontur elevasi anti-aliased di fragment shader.
 */
export function buildTerrainGeometry(
  segX = 96,
  segZ = 68
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(TERRAIN_WIDTH, TERRAIN_DEPTH, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, sampleElevation(x, z));
  }
  geo.computeVertexNormals();
  return geo;
}

export function applyTerrainVertexColors(
  geo: THREE.BufferGeometry,
  palette: TerrainPalette
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  let colorAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!colorAttr) {
    colorAttr = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    geo.setAttribute('color', colorAttr);
  }

  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const t = THREE.MathUtils.clamp((y - 0.4) / 5.4, 0, 1);
    if (t < 0.5) {
      tmp.copy(palette.lowRock).lerp(palette.midRock, t * 2);
    } else {
      tmp.copy(palette.midRock).lerp(palette.highRock, (t - 0.5) * 2);
    }

    // Sedikit nuansa belerang/endapan di sekitar dasar kawah & fumarol (NODE-01)
    const dCrater = Math.hypot((x - CRATER_CENTER.x) / 3.2, (z - CRATER_CENTER.z) / 2.4);
    if (dCrater < 0.95 && y > LAKE_LEVEL - 0.1 && y < 3.6) {
      const sulfurBlend = (1 - Math.abs(dCrater - 0.65) / 0.5) * 0.45;
      if (sulfurBlend > 0) tmp.lerp(palette.craterSulfur, sulfurBlend);
    }

    colorAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  colorAttr.needsUpdate = true;
}

/**
 * Membuat dinding samping (plinth/skirt) di 4 sisi blok DEM agar tampak seperti maket kartografi utuh.
 */
export function buildTerrainSkirtGeometry(segX = 96, segZ = 68): THREE.BufferGeometry {
  const halfW = TERRAIN_WIDTH / 2;
  const halfD = TERRAIN_DEPTH / 2;
  const positions: number[] = [];

  const addWall = (pts: [number, number][]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      if (!p0 || !p1) continue;
      const y0 = sampleElevation(p0[0], p0[1]);
      const y1 = sampleElevation(p1[0], p1[1]);
      // Dua segitiga membentuk sisi vertikal ke y = 0
      positions.push(p0[0], y0, p0[1], p0[0], 0, p0[1], p1[0], y1, p1[1]);
      positions.push(p1[0], y1, p1[1], p0[0], 0, p0[1], p1[0], 0, p1[1]);
    }
  };

  const front: [number, number][] = [];
  const back: [number, number][] = [];
  for (let i = 0; i <= segX; i++) {
    const x = -halfW + (i / segX) * TERRAIN_WIDTH;
    front.push([x, halfD]);
    back.unshift([x, -halfD]);
  }

  const right: [number, number][] = [];
  const left: [number, number][] = [];
  for (let i = 0; i <= segZ; i++) {
    const z = halfD - (i / segZ) * TERRAIN_DEPTH;
    right.push([halfW, z]);
    left.unshift([-halfW, z]);
  }

  addWall(front);
  addWall(right);
  addWall(back);
  addWall(left);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Kurva jalur pendakian yang menempel di permukaan medan dari Permukiman -> Dasar Kawah.
 */
export function buildTrailPoints(): THREE.Vector3[] {
  const waypoints = [
    NODE_WORLD_COORDS['NODE-04']!,
    { x: -6.5, z: 3.6 },
    NODE_WORLD_COORDS['GW-01']!,
    { x: -2.4, z: 2.1 },
    NODE_WORLD_COORDS['NODE-03']!,
    { x: 1.0, z: 0.9 },
    NODE_WORLD_COORDS['NODE-02']!,
    { x: 3.3, z: 0.95 },
    NODE_WORLD_COORDS['NODE-01']!,
  ].map((p) => new THREE.Vector3(p.x, sampleElevation(p.x, p.z) + 0.06, p.z));

  const curve = new THREE.CatmullRomCurve3(waypoints);
  return curve.getPoints(90).map((pt) => {
    pt.y = sampleElevation(pt.x, pt.z) + 0.06;
    return pt;
  });
}

/**
 * Membuat garis kontur elevasi bersih langsung pada permukaan medan (marching segments).
 */
export function buildContourLinesGeometry(
  terrainGeo: THREE.BufferGeometry,
  interval = 0.55
): { minor: THREE.BufferGeometry; major: THREE.BufferGeometry } {
  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const idx = terrainGeo.index;
  const minorPts: number[] = [];
  const majorPts: number[] = [];
  if (!idx) {
    return {
      minor: new THREE.BufferGeometry(),
      major: new THREE.BufferGeometry(),
    };
  }

  const levels: number[] = [];
  for (let h = 0.85; h <= 5.8; h += interval) {
    levels.push(Number(h.toFixed(2)));
  }

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const hits: THREE.Vector3[] = [];

  const interpEdge = (p1: THREE.Vector3, p2: THREE.Vector3, h: number) => {
    if ((p1.y < h && p2.y >= h) || (p2.y < h && p1.y >= h)) {
      const denom = p2.y - p1.y;
      if (Math.abs(denom) < 1e-6) return;
      const t = (h - p1.y) / denom;
      hits.push(
        new THREE.Vector3(
          p1.x + (p2.x - p1.x) * t,
          h + 0.025,
          p1.z + (p2.z - p1.z) * t
        )
      );
    }
  };

  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    vA.fromBufferAttribute(pos, a);
    vB.fromBufferAttribute(pos, b);
    vC.fromBufferAttribute(pos, c);

    const minY = Math.min(vA.y, vB.y, vC.y);
    const maxY = Math.max(vA.y, vB.y, vC.y);

    for (let li = 0; li < levels.length; li++) {
      const h = levels[li]!;
      if (h < minY || h > maxY) continue;
      // Lewati kontur di bawah permukaan danau di dalam kaldera
      const cx = (vA.x + vB.x + vC.x) / 3;
      const cz = (vA.z + vB.z + vC.z) / 3;
      const rEllip = Math.hypot((cx - CRATER_CENTER.x) / 3.1, (cz - CRATER_CENTER.z) / 2.2);
      if (rEllip < 0.72 && h <= LAKE_LEVEL + 0.06) continue;

      hits.length = 0;
      interpEdge(vA, vB, h);
      interpEdge(vB, vC, h);
      interpEdge(vC, vA, h);

      if (hits.length === 2) {
        const target = li % 2 === 0 ? majorPts : minorPts;
        target.push(
          hits[0]!.x,
          hits[0]!.y,
          hits[0]!.z,
          hits[1]!.x,
          hits[1]!.y,
          hits[1]!.z
        );
      }
    }
  }

  const minor = new THREE.BufferGeometry();
  minor.setAttribute('position', new THREE.Float32BufferAttribute(minorPts, 3));
  const major = new THREE.BufferGeometry();
  major.setAttribute('position', new THREE.Float32BufferAttribute(majorPts, 3));
  return { minor, major };
}

/**
 * Kurva busur 3D untuk tautan LoRa agar terlihat melintasi punggungan / dinding kaldera.
 */
export function buildLoRaArcCurve(
  fromId: string,
  toId: string
): THREE.QuadraticBezierCurve3 {
  const start = getNodeWorldPosition(fromId);
  const end = getNodeWorldPosition(toId);
  start.y += 0.55;
  end.y += 0.55;

  const mid = start.clone().add(end).multiplyScalar(0.5);
  const dist = start.distanceTo(end);
  const midGround = sampleElevation(mid.x, mid.z);
  mid.y = Math.max(mid.y, midGround) + Math.min(2.4, 0.8 + dist * 0.16);

  return new THREE.QuadraticBezierCurve3(start, mid, end);
}

export interface CameraPreset {
  id: 'ikhtisar' | 'kawah' | 'jalur';
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'ikhtisar',
    label: 'Semua titik',
    position: [-1.6, 14.8, 16.2],
    target: [-0.2, 2.3, 0.8],
  },
  {
    id: 'kawah',
    label: 'Dasar kawah',
    position: [1.6, 10.2, 8.6],
    target: [4.6, 2.9, -0.1],
  },
  {
    id: 'jalur',
    label: 'Jalur Paltuding',
    position: [-9.8, 9.2, 12.2],
    target: [-3.6, 1.8, 2.6],
  },
];

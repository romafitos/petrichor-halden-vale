// PETRICHOR world: Halden Vale in a dry autumn — Corran Ridge (where the fire
// runs), Lake Merrow (where you scoop), the town of Halden, the Vale
// Observatory and Corran strip. Seeded and deterministic. heightAt() is the
// single source of truth for terrain height (geometry, collision, fire, water).
import * as THREE from 'three';
import { mulberry32, makeNoise } from './rng.js';

export const WORLD = 2400;            // terrain spans x,z in [-1200, 1200]
export const WATER_LEVEL = 8;
export const LAKE = { x: 480, z: 260, r: 280 };
export const TOWN = { x: 350, z: -520 };
export const OBS = { x: -250, z: 470 };   // Vale Observatory on the north shoulder
export const STRIP = { x: -120, z: -720, heading: 0, len: 420, w: 26, y: 47 };
export const FIRE_X = -470;           // fire line runs along Corran Ridge
export const FIRE_Z0 = -420, FIRE_Z1 = 620;

// Five lighting moods, one per sortie.
export const TIMES = {
  morning: { top: 0x3f6fb0, mid: 0x9cc2e0, low: 0xf6d6a8, sun: [-0.55, 0.42, 0.7], sunCol: 0xfff0d6, sunInt: 3.2,
    hemiSky: 0xbfd8ff, hemiGround: 0x6a5a40, hemiInt: 1.35, fog: 0xc9d6dc, fogNear: 700, fogFar: 4200, exposure: 1.05, water: 0x2f6f8f },
  noon: { top: 0x3a6aa8, mid: 0xa4b8c4, low: 0xd9b48a, sun: [0.3, 0.85, 0.25], sunCol: 0xfff2dc, sunInt: 3.4,
    hemiSky: 0xd2dcea, hemiGround: 0x6a5634, hemiInt: 1.25, fog: 0xc8b49a, fogNear: 500, fogFar: 3600, exposure: 1.0, water: 0x2e6a84 },
  afternoon: { top: 0x35588f, mid: 0xc0a48e, low: 0xffb878, sun: [-0.7, 0.32, 0.45], sunCol: 0xffd2a0, sunInt: 3.4,
    hemiSky: 0xc8b8c8, hemiGround: 0x6a4c30, hemiInt: 1.25, fog: 0xdcae86, fogNear: 550, fogFar: 3800, exposure: 1.1, water: 0x356a86 },
  dusk: { top: 0x24356a, mid: 0xc07a78, low: 0xffa552, sun: [-0.3, 0.125, -0.95], sunCol: 0xffb36b, sunInt: 3.2,
    hemiSky: 0xe6c0b0, hemiGround: 0x8a6a48, hemiInt: 1.95, fog: 0xe0a47a, fogNear: 600, fogFar: 3800, exposure: 1.78, water: 0x3a5a7a },
  night: { top: 0x070b1a, mid: 0x1a2440, low: 0x3a3450, sun: [0.4, 0.55, -0.5], sunCol: 0x9fb4ff, sunInt: 1.1,
    hemiSky: 0x4a5a8a, hemiGround: 0x2a2018, hemiInt: 0.9, fog: 0x1c2232, fogNear: 400, fogFar: 3000, exposure: 1.5, water: 0x1a2a40 },
};

function smoothstep(a, b, t) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

export function makeHeightAt(seed) {
  const fbm = makeNoise(seed);
  return function heightAt(x, z) {
    let h = 26 + fbm(x * 0.0016, z * 0.0016, 4) * 55 + fbm(x * 0.006, z * 0.006, 3) * 10;
    const ridge = Math.exp(-((x + 520) * (x + 520)) / (2 * 170 * 170));
    h += ridge * 150 * (0.75 + 0.25 * fbm(x * 0.002, z * 0.004, 2));
    const east = Math.exp(-((x - 950) * (x - 950)) / (2 * 200 * 200));
    h += east * 90;
    const north = Math.exp(-((z + 1050) * (z + 1050)) / (2 * 260 * 260));
    h += north * 70;
    const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
    h = h * smoothstep(LAKE.r * 0.55, LAKE.r * 1.05, dl) + (-6) * (1 - smoothstep(LAKE.r * 0.55, LAKE.r * 1.05, dl));
    const rx = 480 + (z - 260) * -0.12;
    const dr = Math.abs(x - rx);
    if (z < 300 && z > -700) h -= 7 * (1 - smoothstep(18, 60, dr)) * smoothstep(-700, -500, z) * (1 - smoothstep(200, 300, z));
    const dt = Math.hypot(x - TOWN.x, z - TOWN.z);
    h = h * smoothstep(120, 220, dt) + 22 * (1 - smoothstep(120, 220, dt));
    const dxs = x - STRIP.x, dzs = z - STRIP.z;
    const es = (dxs * dxs) / (110 * 110) + (dzs * dzs) / (280 * 280);
    const bs = 1 - smoothstep(0.55, 1.0, es);
    h = h * (1 - bs) + STRIP.y * bs;
    return h;
  };
}

export function buildWorld(scene, seed) {
  const heightAt = makeHeightAt(seed);
  const rand = mulberry32(seed * 7 + 13);
  const updaters = [];

  // ---- Sky dome (sun disc, haze, moon + stars at night) ----
  const skyU = {
    top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 }, glowAmt: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top, mid, low, sunDir; uniform float night, glowAmt;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vP);
        float h = clamp(d.y, -0.1, 1.0);
        vec3 c = mix(low, mid, smoothstep(-0.05, 0.22, h));
        c = mix(c, top, smoothstep(0.18, 0.65, h));
        float s = max(dot(d, sunDir), 0.0);
        c += vec3(1.0, 0.62, 0.3) * pow(s, 220.0) * 2.2 * (1.0 - night);
        c += vec3(1.0, 0.55, 0.25) * pow(s, 9.0) * 0.25 * (1.0 - night);
        c += vec3(1.0, 0.5, 0.22) * pow(s, 3.0) * glowAmt * (1.0 - smoothstep(0.0, 0.5, h));
        c += vec3(0.85, 0.9, 1.0) * pow(s, 900.0) * 3.0 * night;
        float st = step(0.9975, hash(floor(d * 420.0))) * smoothstep(0.05, 0.4, h);
        c += vec3(st) * night * 0.9;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(4200, 32, 18), skyMat));

  // ---- Lights ----
  scene.fog = new THREE.Fog(0xd89a72, 600, 3800);
  const sun = new THREE.DirectionalLight(0xffb36b, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -900; sun.shadow.camera.right = 900;
  sun.shadow.camera.top = 900; sun.shadow.camera.bottom = -900;
  sun.shadow.camera.far = 4200;
  sun.shadow.bias = -0.0006;
  scene.add(sun); scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0x8a7bb8, 0x5a4230, 1.15);
  scene.add(hemi);

  // ---- Terrain (vertex colours; the fire scorches them as it burns) ----
  const SEG = 180;
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const base = new Float32Array(pos.count * 3);
  const charAmt = new Float32Array(pos.count);
  const pinkAmt = new Float32Array(pos.count);
  const cGrass = new THREE.Color(0x7d8a45), cGrass2 = new THREE.Color(0xa89650), cGreen = new THREE.Color(0x587a3c);
  const cRock = new THREE.Color(0x8a7462), cSand = new THREE.Color(0xc8ac7a), cDirt = new THREE.Color(0x9a7a52);
  const tmp = new THREE.Color();
  const colourNoise = makeNoise(seed + 99);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const slope = Math.abs(heightAt(x + 8, z) - h) + Math.abs(heightAt(x, z + 8) - h);
    const v = colourNoise(x * 0.01, z * 0.01), v2 = colourNoise(x * 0.003 + 7, z * 0.003);
    tmp.copy(cGrass).lerp(cGrass2, (v + 1) / 2);
    tmp.lerp(cGreen, Math.max(0, v2) * 0.9);
    if (slope > 9 || h > 150) tmp.lerp(cRock, Math.min(1, slope / 16));
    if (h < WATER_LEVEL + 4) tmp.lerp(cSand, 0.7);
    if (Math.abs(x - STRIP.x) < 20 && Math.abs(z - STRIP.z) < 215) tmp.copy(cDirt);
    base[i * 3] = colors[i * 3] = tmp.r; base[i * 3 + 1] = colors[i * 3 + 1] = tmp.g; base[i * 3 + 2] = colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  terrain.receiveShadow = true;
  scene.add(terrain);
  const cChar = new THREE.Color(0x1c1714), cAsh = new THREE.Color(0x5a534c), cPink = new THREE.Color(0xf29ab4);
  // Paint burn scars (ash at the edge, char at the core) or a pink retardant
  // stripe onto the terrain around (x, z).
  function paint(x, z, r, k, pink) {
    const step = WORLD / SEG;
    const ix0 = Math.max(0, Math.floor((x - r + WORLD / 2) / step)), ix1 = Math.min(SEG, Math.ceil((x + r + WORLD / 2) / step));
    const iz0 = Math.max(0, Math.floor((z - r + WORLD / 2) / step)), iz1 = Math.min(SEG, Math.ceil((z + r + WORLD / 2) / step));
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const i = iz * (SEG + 1) + ix;
      const d = Math.hypot(pos.getX(i) - x, pos.getZ(i) - z);
      if (d > r) continue;
      const f = k * (1 - d / r);
      if (pink) pinkAmt[i] = Math.min(1, pinkAmt[i] + f); else charAmt[i] = Math.min(1, charAmt[i] + f);
      tmp.setRGB(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]);
      const c = charAmt[i];
      tmp.lerp(cAsh, Math.min(1, c * 1.6) * 0.8).lerp(cChar, Math.max(0, c - 0.45) * 1.6);
      tmp.lerp(cPink, pinkAmt[i] * (0.45 + 0.2 * Math.sin(ix * 1.7 + iz * 0.9)));
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.attributes.color.needsUpdate = true;
  }
  function clearPaint() { charAmt.fill(0); pinkAmt.fill(0); colors.set(base); geo.attributes.color.needsUpdate = true; }

  // ---- Lake Merrow: sheen, ripples, sun glint (own shader, manual fog) ----
  const waterU = {
    time: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() },
    skyCol: { value: new THREE.Color() }, deep: { value: new THREE.Color() },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 600 }, fogFar: { value: 3800 },
  };
  const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r * 1.02, 64), new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform float time, fogNear, fogFar; uniform vec3 sunDir, sunCol, skyCol, deep, fogColor;
      void main(){
        vec2 p = vW.xz;
        float a = sin(p.x*0.11 + time*1.3) + sin(p.y*0.13 - time*1.1) + 0.6*sin((p.x+p.y)*0.31 + time*2.1) + 0.4*sin((p.x-p.y)*0.53 - time*2.7);
        float b = cos(p.x*0.09 - time*0.9) + cos(p.y*0.17 + time*1.4) + 0.5*cos((p.x*0.7-p.y)*0.41 + time*2.3);
        vec3 n = normalize(vec3(a*0.06, 1.0, b*0.06));
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 c = mix(deep, skyCol, 0.25 + fres * 0.65);
        vec3 r = reflect(-normalize(sunDir), n);
        c += sunCol * pow(max(dot(r, v), 0.0), 90.0) * 1.6;
        c += vec3(0.06) * smoothstep(1.4, 2.4, a + b);
        float fd = smoothstep(fogNear, fogFar, length(cameraPosition - vW));
        gl_FragColor = vec4(mix(c, fogColor, fd), 1.0);
      }`,
  }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE.x, WATER_LEVEL, LAKE.z);
  scene.add(water);
  updaters.push((dt, t) => { waterU.time.value = t; });

  // Scoop wake: a foam ribbon laid on the water behind the floats.
  const WAKE = 90;
  const wakePos = new Float32Array(WAKE * 2 * 3), wakeA = new Float32Array(WAKE * 2);
  const wakeGeo = new THREE.BufferGeometry();
  wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
  wakeGeo.setAttribute('alpha', new THREE.BufferAttribute(wakeA, 1));
  const wIdx = [];
  for (let i = 0; i < WAKE - 1; i++) { const a = i * 2; wIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  wakeGeo.setIndex(wIdx);
  const wakeMesh = new THREE.Mesh(wakeGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.93,0.97,1.0, vA); }',
  }));
  wakeMesh.frustumCulled = false;
  scene.add(wakeMesh);
  const wakePts = [];
  function addWake(x, z, hx, hz) {
    wakePts.unshift({ x, z, rx: -hz, rz: hx, age: 0 });
    if (wakePts.length > WAKE) wakePts.pop();
  }
  function clearWake() { wakePts.length = 0; }
  function stepWake(dt) {
    let last = null;
    for (let i = 0; i < WAKE; i++) {
      const w = wakePts[i] || null;
      if (!w) {
        // Collapse unused pairs onto the ribbon tail so no triangle spans the map.
        for (const s of [0, 1]) {
          const j = (i * 2 + s) * 3;
          wakePos[j] = last ? last.x : 0; wakePos[j + 1] = WATER_LEVEL + 0.12; wakePos[j + 2] = last ? last.z : 0;
          wakeA[i * 2 + s] = 0;
        }
        continue;
      }
      last = w;
      w.age += dt;
      const half = 1.4 + w.age * 1.6;
      for (const s of [0, 1]) {
        const sg = s ? 1 : -1;
        wakePos[(i * 2 + s) * 3] = w.x + w.rx * half * sg;
        wakePos[(i * 2 + s) * 3 + 1] = WATER_LEVEL + 0.12;
        wakePos[(i * 2 + s) * 3 + 2] = w.z + w.rz * half * sg;
        wakeA[i * 2 + s] = Math.max(0, 0.85 - w.age * 0.09);
      }
    }
    wakeGeo.attributes.position.needsUpdate = true;
    wakeGeo.attributes.alpha.needsUpdate = true;
  }

  // ---- Forest: three smooth low-poly species, varied size and autumn colour ----
  const pineGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0.0), new THREE.Vector2(1.0, 0.08), new THREE.Vector2(0.42, 0.34),
    new THREE.Vector2(0.82, 0.38), new THREE.Vector2(0.3, 0.62), new THREE.Vector2(0.58, 0.66),
    new THREE.Vector2(0.001, 1.0),
  ], 9);
  const broadGeo = new THREE.IcosahedronGeometry(1, 1);
  const poplarGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.62, 0.12), new THREE.Vector2(0.8, 0.4),
    new THREE.Vector2(0.62, 0.75), new THREE.Vector2(0.3, 0.93), new THREE.Vector2(0.001, 1),
  ], 9);
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.6, 1, 6); trunkGeo.translate(0, 0.5, 0);
  const species = [
    { geo: pineGeo, cols: [0x2f5a34, 0x3c6a3a, 0x24482c, 0x4a6e3a], list: [] },
    { geo: broadGeo, cols: [0x8a8a3a, 0xb07a2e, 0x9a4e28, 0x6e7e34, 0xc49a3a], list: [] },
    { geo: poplarGeo, cols: [0xd0a838, 0xb8902c, 0x7a8a38], list: [] },
  ];
  let guard = 0, placed = 0;
  while (placed < 1100 && guard++ < 30000) {
    const x = (rand() - 0.5) * 2250, z = (rand() - 0.5) * 2250;
    const h = heightAt(x, z);
    if (h < WATER_LEVEL + 3) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 20) continue;
    if (Math.abs(x - STRIP.x) < 60 && Math.abs(z - STRIP.z) < 300) continue;
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < 170) continue;
    if (Math.hypot(x - OBS.x, z - OBS.z) < 45) continue;
    if (x < FIRE_X - 20 && x > FIRE_X - 170 && z > FIRE_Z0 - 40 && z < FIRE_Z1 + 40) continue; // burnt side
    const dens = colourNoise(x * 0.004 + 3, z * 0.004 - 5);
    if (rand() > 0.35 + dens * 0.8) continue;                            // clumped stands
    const r = rand();
    const sp = h > 120 || r < 0.5 ? 0 : r < 0.82 ? 1 : 2;
    species[sp].list.push([x, h, z, 0.7 + rand() * 0.8, rand()]);
    placed++;
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a3423, roughness: 1 }), placed);
  let ti = 0;
  const col = new THREE.Color();
  for (const s of species) {
    const mesh = new THREE.InstancedMesh(s.geo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), s.list.length);
    s.list.forEach(([x, h, z, k, c], i) => {
      q.setFromAxisAngle(up, c * 6.28);
      let tH, cy, sx, sy;
      if (s.geo === pineGeo) { tH = 3 * k; cy = 2.2 * k; sx = 4.2 * k; sy = 13 * k; }
      else if (s.geo === broadGeo) { tH = 4 * k; cy = 6.5 * k; sx = 4.6 * k; sy = 3.8 * k; }
      else { tH = 3 * k; cy = 2.5 * k; sx = 2.6 * k; sy = 12 * k; }
      m4.compose(pv.set(x, h - 0.3, z), q, sc.set(k * 1.4, tH, k * 1.4));
      trunks.setMatrixAt(ti++, m4);
      m4.compose(pv.set(x, h + cy, z), q, sc.set(sx, sy, sx * (0.85 + c * 0.3)));
      mesh.setMatrixAt(i, m4);
      col.setHex(s.cols[Math.floor(c * s.cols.length) % s.cols.length]).offsetHSL(0, 0, (c - 0.5) * 0.08);
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = true;
    scene.add(mesh);
  }
  trunks.castShadow = true;
  scene.add(trunks);
  // Burnt snags on the black side of the ridge.
  const snagGeo = new THREE.CylinderGeometry(0.35, 0.8, 1, 6); snagGeo.translate(0, 0.5, 0);
  const snags = new THREE.InstancedMesh(snagGeo, new THREE.MeshStandardMaterial({ color: 0x2e2622, roughness: 1 }), 160);
  for (let i = 0; i < 160; i++) {
    const x = FIRE_X - 30 - rand() * 130, z = FIRE_Z0 + rand() * (FIRE_Z1 - FIRE_Z0);
    q.setFromAxisAngle(new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5).normalize(), (rand() - 0.5) * 0.3);
    m4.compose(pv.set(x, heightAt(x, z) - 0.3, z), q, sc.set(1.3, 2.5 + rand() * 3.5, 1.3));
    snags.setMatrixAt(i, m4);
  }
  scene.add(snags);

  // ---- Halden: houses with bevelled gable roofs, church, lit windows ----
  const townGroup = new THREE.Group();
  const wallCols = [0xe6cfa2, 0xd2a878, 0xf0e2c0, 0xc89878, 0xb8c0b0];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8a3b2a, roughness: 0.8 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9a2e, emissiveIntensity: 1.6 });
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.55, 0); roofShape.lineTo(0, 0.42); roofShape.lineTo(0.55, 0); roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  roofGeo.translate(0, 0, -0.5);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rand() * 0.4;
    const r = 30 + rand() * 120;
    const hx = TOWN.x + Math.cos(a) * r, hz = TOWN.z + Math.sin(a) * r * 0.8;
    const hy = heightAt(hx, hz);
    const w = 9 + rand() * 7, d = 11 + rand() * 8, hh = 5 + rand() * 4;
    const house = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), new THREE.MeshStandardMaterial({ color: wallCols[i % wallCols.length], roughness: 0.9 }));
    walls.position.y = hh / 2; walls.castShadow = true;
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.scale.set(w * 1.15, w * 1.0, d * 1.08); roof.position.y = hh; roof.castShadow = true;
    house.add(walls, roof);
    for (const sx of [-0.25, 0.25]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), winMat);
      win.position.set(w * sx, hh * 0.5, d / 2 + 0.06);
      house.add(win);
    }
    house.position.set(hx, hy, hz);
    house.rotation.y = rand() * Math.PI;
    townGroup.add(house);
  }
  const church = new THREE.Group();
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 22), new THREE.MeshStandardMaterial({ color: 0xf0e6cc, roughness: 0.9 }));
  cBody.position.y = 5; cBody.castShadow = true;
  const cRoof = new THREE.Mesh(roofGeo, roofMat); cRoof.scale.set(16, 10, 23); cRoof.position.y = 10;
  const ctower = new THREE.Mesh(new THREE.BoxGeometry(6, 18, 6), cBody.material); ctower.position.set(0, 9, -12);
  const steeple = new THREE.Mesh(new THREE.ConeGeometry(4.4, 12, 8), roofMat); steeple.position.set(0, 24, -12);
  church.add(cBody, cRoof, ctower, steeple);
  church.position.set(TOWN.x - 20, heightAt(TOWN.x - 20, TOWN.z + 30), TOWN.z + 30);
  townGroup.add(church);
  scene.add(townGroup);

  // ---- Vale Observatory: white dome on a drum, lit door ----
  const obs = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.35, metalness: 0.2 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(12, 13, 12, 28), new THREE.MeshStandardMaterial({ color: 0xd8cbb0, roughness: 0.8 }));
  drum.position.y = 6; drum.castShadow = true;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(12.4, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), white);
  dome.position.y = 12; dome.castShadow = true;
  const slit = new THREE.Mesh(new THREE.BoxGeometry(3, 1, 12.6), new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.4 }));
  slit.position.set(0, 18.5, 0); slit.rotation.x = 0.5;
  const door = new THREE.Mesh(new THREE.PlaneGeometry(3, 4.5), winMat); door.position.set(0, 2.3, 13.05);
  obs.add(drum, dome, slit, door);
  obs.position.set(OBS.x, heightAt(OBS.x, OBS.z) - 0.5, OBS.z);
  obs.rotation.y = -0.6;
  scene.add(obs);

  // Corran Lookout tower (Old Bram's) on the shoulder above town.
  const look = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
  for (const [lx, lz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 16, 5), legMat);
    leg.position.set(lx, 8, lz); look.add(leg);
  }
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 9), new THREE.MeshStandardMaterial({ color: 0x8a6b48, roughness: 0.9 }));
  cabin.position.y = 18; cabin.castShadow = true;
  const cabRoof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 3.5, 4), roofMat);
  cabRoof.position.y = 22; cabRoof.rotation.y = Math.PI / 4;
  const cabWin = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.4), winMat);
  cabWin.position.set(0, 18.5, 4.56);
  look.add(cabin, cabRoof, cabWin);
  look.position.set(TOWN.x - 160, heightAt(TOWN.x - 160, TOWN.z - 120), TOWN.z - 120);
  scene.add(look);

  // ---- Corran strip: runway, markings, edge/threshold/approach lights, PAPI ----
  const stripGroup = new THREE.Group();
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(STRIP.w, STRIP.len), new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 1 }));
  runway.rotation.x = -Math.PI / 2; runway.position.set(STRIP.x, STRIP.y + 0.4, STRIP.z); runway.receiveShadow = true;
  stripGroup.add(runway);
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 1 });
  for (let d = -180; d <= 160; d += 30) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 14), paintMat);
    dash.rotation.x = -Math.PI / 2; dash.position.set(STRIP.x, STRIP.y + 0.5, STRIP.z + d);
    stripGroup.add(dash);
  }
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue;
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 16), paintMat);
    bar.rotation.x = -Math.PI / 2; bar.position.set(STRIP.x + k * 2.6, STRIP.y + 0.5, STRIP.z + 196);
    stripGroup.add(bar);
  }
  const lightGeo = new THREE.SphereGeometry(0.42, 8, 6);   // small fixtures; the halos carry them at range
  const lit = (c, e) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: 2.4 });
  const edgeMat = lit(0xffd38a, 0xffb347), thrMat = lit(0x37e08a, 0x18c86a), endMat = lit(0xff5040, 0xe02a1a), appMat = lit(0xffffff, 0xfff4d8);
  for (let s = -1; s <= 1; s += 2) for (let d = -200; d <= 200; d += 25) {
    const l = new THREE.Mesh(lightGeo, edgeMat);
    l.position.set(STRIP.x + s * (STRIP.w / 2 + 2), STRIP.y + 1, STRIP.z + d);
    stripGroup.add(l);
  }
  for (let k = -3; k <= 3; k++) {
    const g = new THREE.Mesh(lightGeo, thrMat); g.position.set(STRIP.x + k * 3.6, STRIP.y + 1, STRIP.z + 210); stripGroup.add(g);
    const r = new THREE.Mesh(lightGeo, endMat); r.position.set(STRIP.x + k * 3.6, STRIP.y + 1, STRIP.z - 210); stripGroup.add(r);
  }
  const appGeo = new THREE.SphereGeometry(0.32, 8, 6);
  for (let d = 30; d <= 180; d += 30) for (let k = -2; k <= 2; k++) {
    const a = new THREE.Mesh(appGeo, appMat);
    const z = STRIP.z + 210 + d;
    a.position.set(STRIP.x + k * 2.4, Math.max(heightAt(STRIP.x, z), STRIP.y) + 1.5, z);
    stripGroup.add(a);
  }
  // PAPI: four lights left of the touchdown zone. Each shows white above its
  // angle and red below: two white + two red = on the 3° glide slope.
  const papiRed = lit(0xff2a1a, 0xff1a08), papiWhite = lit(0xffffff, 0xfff8ee);
  papiRed.emissiveIntensity = 2.05; papiWhite.emissiveIntensity = 2.05;
  const papi = [];
  const PAPI_Z = STRIP.z + 60;   // ~150 m past the threshold, by the touchdown zone
  for (let k = 0; k < 4; k++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(1.9, 12, 10), papiRed);
    p.position.set(STRIP.x - STRIP.w / 2 - 7 - k * 4.2, STRIP.y + 1.3, PAPI_Z);
    stripGroup.add(p); papi.push(p);
  }
  const PAPI_ANG = [3.5, 3.17, 2.83, 2.5];
  // Soft halos on every runway, approach and PAPI light so the strip reads
  // from a long final at dusk and night.
  const haloSrc = stripGroup.children.filter((m) => m.material && m.material.emissive && m.material.emissiveIntensity > 2);
  const hc = document.createElement('canvas'); hc.width = hc.height = 64;
  const hg = hc.getContext('2d'), hgr = hg.createRadialGradient(32, 32, 0, 32, 32, 32);
  hgr.addColorStop(0, 'rgba(255,255,255,1)'); hgr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); hgr.addColorStop(1, 'rgba(255,255,255,0)');
  hg.fillStyle = hgr; hg.fillRect(0, 0, 64, 64);
  const hPos = new Float32Array(haloSrc.length * 3), hCol = new Float32Array(haloSrc.length * 3);
  haloSrc.forEach((m, i) => { m.position.toArray(hPos, i * 3); m.material.emissive.toArray(hCol, i * 3); });
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
  haloGeo.setAttribute('color', new THREE.BufferAttribute(hCol, 3));
  // Halo size in screen pixels is capped, so a light right under the camera on
  // short final stays a light, not a white disc over the aeroplane.
  const haloMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { map: { value: new THREE.CanvasTexture(hc) } },
    vertexShader: `varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = clamp(9.0 * 700.0 / max(1.0, -mv.z), 3.0, 18.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(min(vC, vec3(1.0)) * t.rgb, t.a * 0.85); }`,
  });
  const halos = new THREE.Points(haloGeo, haloMat);
  stripGroup.add(halos);
  const papiHalo = papi.map((p) => haloSrc.indexOf(p));
  let papiState = 'low', papiWhites = 0;
  function stepPapi(plane) {
    if (!plane) return;
    const dz = plane.z - PAPI_Z;
    const ang = dz > 5 ? Math.atan2(plane.y - STRIP.y, dz) * 180 / Math.PI : 0;
    let whites = 0;
    papi.forEach((p, k) => {
      const w = ang > PAPI_ANG[k]; p.material = w ? papiWhite : papiRed; if (w) whites++;
      const j = papiHalo[k];
      if (j >= 0) { (w ? papiWhite : papiRed).emissive.toArray(hCol, j * 3); }
    });
    haloGeo.attributes.color.needsUpdate = true;
    papiWhites = whites;
    papiState = whites <= 1 ? 'low' : whites >= 3 ? 'high' : 'on slope';
  }
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 9, 6), new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.6, metalness: 0.4 }));
  sockPole.position.set(STRIP.x + 24, STRIP.y + 4.5, STRIP.z + 120);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(1.6, 6, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.8, side: THREE.DoubleSide }));
  sock.rotation.z = Math.PI / 2; sock.position.set(STRIP.x + 27, STRIP.y + 8.6, STRIP.z + 120);
  stripGroup.add(sockPole, sock);
  updaters.push((dt, t) => { sock.rotation.y = Math.sin(t * 0.7) * 0.5; sock.rotation.z = Math.PI / 2 + Math.sin(t * 1.3) * 0.12; });
  const hangar = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 22, 16, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xc4bba8, roughness: 0.55, metalness: 0.2, emissive: 0x2a2418, emissiveIntensity: 0.6 }));
  hangar.rotation.z = Math.PI / 2; hangar.rotation.y = Math.PI / 2;
  hangar.position.set(STRIP.x - 34, STRIP.y + 0.5, STRIP.z + 150); hangar.castShadow = true;
  stripGroup.add(hangar);
  scene.add(stripGroup);

  // ---- Clouds: soft flat bands, tinted by the time of day ----
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf6b98a, transparent: true, opacity: 0.32, depthWrite: false });
  const clouds = [];
  for (let i = 0; i < 22; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(18 + rand() * 26, 10, 6), cloudMat);
      s.position.set(j * 22 - n * 10 + rand() * 8, rand() * 4, rand() * 16 - 8); s.scale.y = 0.22;
      g.add(s);
    }
    g.position.set((rand() - 0.5) * 2600, 420 + rand() * 160, (rand() - 0.5) * 2600);
    scene.add(g); clouds.push(g);
  }
  updaters.push((dt) => { for (const c of clouds) { c.position.x += dt * 2.2; if (c.position.x > 1400) c.position.x = -1400; } });

  let timeName = 'dusk';
  function setTime(name, renderer) {
    const T = TIMES[name]; timeName = name;
    skyU.top.value.setHex(T.top); skyU.mid.value.setHex(T.mid); skyU.low.value.setHex(T.low);
    const sd = new THREE.Vector3(...T.sun).normalize();
    skyU.sunDir.value.copy(sd); skyU.night.value = name === 'night' ? 1 : 0; skyU.glowAmt.value = name === 'dusk' ? 0.55 : name === 'afternoon' ? 0.2 : 0;
    sun.color.setHex(T.sunCol); sun.intensity = T.sunInt;
    sun.position.copy(sd).multiplyScalar(1700); sun.target.position.set(0, 0, 0);
    hemi.color.setHex(T.hemiSky); hemi.groundColor.setHex(T.hemiGround); hemi.intensity = T.hemiInt;
    scene.fog.color.setHex(T.fog); scene.fog.near = T.fogNear; scene.fog.far = T.fogFar;
    waterU.sunDir.value.copy(sd); waterU.sunCol.value.setHex(T.sunCol); waterU.skyCol.value.setHex(T.mid);
    waterU.deep.value.setHex(T.water); waterU.fogColor.value.setHex(T.fog); waterU.fogNear.value = T.fogNear; waterU.fogFar.value = T.fogFar;
    cloudMat.color.setHex(name === 'night' ? 0x3a4060 : name === 'dusk' ? 0xf6b98a : 0xfff4ea);
    cloudMat.opacity = name === 'night' ? 0.2 : 0.4;
    if (renderer) renderer.toneMappingExposure = T.exposure;
  }
  setTime('dusk');

  return {
    heightAt, paint, clearPaint, addWake, clearWake, setTime,
    get papiState() { return papiState; }, get papiWhites() { return papiWhites; }, get timeName() { return timeName; },
    update(dt, t, plane) { for (const u of updaters) u(dt, t); stepWake(dt); stepPapi(plane); },
  };
}

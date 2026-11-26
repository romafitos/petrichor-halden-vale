// Corran Ridge fire: a burning line plus ember spot fires, driven by the
// sortie's wind. Four behaviours: wind-driven spread and creep, ember spot
// fires thrown downwind, crown runs in dense timber, and re-ignition of
// ground that was wetted but has dried out. Water and pink foam retardant
// knock cells down; retardant zones block ignition for a long time.
// Visuals: layered flame tongues (nested-tongue point sprites from a drawn atlas),
// ground glow, embers, dark smoke columns that lean with the wind, steam where
// water hits flame, a falling water curtain, scoop spray. All procedural.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';
import { FIRE_X, FIRE_Z0, FIRE_Z1, TOWN, OBS, WATER_LEVEL } from './world.js';

const NLINE = 48;
const NSPOT = 20;

// ---- Textures drawn on canvases ----
function flameAtlas(rand) {
  // Four frames, each a small fire: three nested tongues per frame (deep red
  // outer, orange body, yellow-white core) plus side licks, so a flame keeps
  // a readable shape and inner structure instead of a soft blob.
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const g = c.getContext('2d');
  function tongue(cx, base, w, h, lean, wob) {
    g.beginPath();
    g.moveTo(cx, base);
    g.bezierCurveTo(cx - w * 1.05, base - h * 0.04, cx - w * 0.95 - wob, base - h * 0.42, cx - w * 0.42, base - h * 0.62);
    g.bezierCurveTo(cx - w * 0.2 + wob * 0.4, base - h * 0.76, cx - w * 0.1, base - h * 0.86, cx + lean, base - h);
    g.bezierCurveTo(cx + w * 0.22 + lean * 0.5, base - h * 0.8, cx + w * 0.4 - wob * 0.3, base - h * 0.7, cx + w * 0.5, base - h * 0.55);
    g.bezierCurveTo(cx + w * 0.98 + wob, base - h * 0.38, cx + w * 1.05, base - h * 0.04, cx, base);
    g.closePath();
  }
  for (let f = 0; f < 4; f++) {
    const ox = (f % 2) * S, oy = Math.floor(f / 2) * S;
    g.save(); g.translate(ox, oy);
    const base = S * 0.97, lean = (rand() - 0.5) * 20, wob = 4 + rand() * 7;
    // side licks first (behind)
    for (let k = 0; k < 2; k++) {
      const sx = S * (k ? 0.72 : 0.28) + (rand() - 0.5) * 6;
      tongue(sx, base, S * 0.15, S * (0.42 + rand() * 0.2), (k ? 1 : -1) * (6 + rand() * 8), wob * 0.5);
      g.fillStyle = 'rgba(214,58,22,0.85)'; g.fill();
    }
    const layers = [
      [S * 0.36, S * 0.95, 'rgba(200,44,16,0.92)', 'rgba(255,110,30,0.96)'],
      [S * 0.27, S * 0.74, 'rgba(255,120,28,0.97)', 'rgba(255,186,60,1)'],
      [S * 0.17, S * 0.5, 'rgba(255,210,90,1)', 'rgba(255,250,215,1)'],
      [S * 0.09, S * 0.26, 'rgba(255,248,220,1)', 'rgba(255,255,250,1)'],
    ];
    for (const [w, h, cTop, cBase] of layers) {
      tongue(S * 0.5 + lean * 0.15, base, w, h, lean * (h / S), wob * (w / S) * 3);
      const gr = g.createLinearGradient(0, base - h, 0, base);
      gr.addColorStop(0, cTop); gr.addColorStop(1, cBase);
      g.fillStyle = gr; g.fill();
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function softTex(inner, outer, noisy, rand) {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const blobs = noisy ? 7 : 1;
  for (let i = 0; i < blobs; i++) {
    const x = noisy ? S * (0.3 + rand() * 0.4) : S / 2, y = noisy ? S * (0.3 + rand() * 0.4) : S / 2;
    const r = noisy ? S * (0.18 + rand() * 0.16) : S * 0.48;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, inner); grad.addColorStop(1, outer);
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

// A pool of point sprites with per-point size (world metres), alpha and tint.
function makePoints(scene, n, map, additive, atlas) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n), tint = new Float32Array(n * 3), frame = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  geo.setAttribute('frame', new THREE.BufferAttribute(frame, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { map: { value: map }, uScale: { value: 600 }, uMax: { value: 900 }, atlas: { value: atlas ? 1 : 0 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 tint; attribute float frame;
      uniform float uScale; uniform float uMax; varying float vA; varying vec3 vT; varying float vF;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = alpha; vT = tint; vF = frame;
        gl_PointSize = clamp(size * uScale / max(1.0, -mv.z), 0.0, uMax); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform float atlas; varying float vA; varying vec3 vT; varying float vF;
      void main(){ vec2 uv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
        if (atlas > 0.5) { float f = mod(vF, 4.0); if (vF >= 4.0) uv.x = 1.0 - uv.x; uv = (uv + vec2(mod(f, 2.0), 1.0 - floor(f / 2.0))) * 0.5; }
        vec4 c = texture2D(map, uv); gl_FragColor = vec4(c.rgb * vT, c.a * vA); if (gl_FragColor.a < 0.004) discard; }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return { n, pos, size, alpha, tint, frame, geo, mat, dirty() {
    for (const k of ['position', 'size', 'alpha', 'tint', 'frame']) geo.attributes[k].needsUpdate = true;
  } };
}

export function makeFire(scene, world, seed) {
  const heightAt = world.heightAt;
  const rand = mulberry32(seed * 31 + 7);
  const runRand = mulberry32(seed * 101 + 3);
  const cells = [];
  for (let i = 0; i < NLINE; i++) {
    const z = FIRE_Z0 + (i / (NLINE - 1)) * (FIRE_Z1 - FIRE_Z0) + (rand() - 0.5) * 10;
    const x = FIRE_X + (rand() - 0.5) * 30;
    cells.push({ kind: 'line', i, x, z, x0: x, z0: z, y: heightAt(x, z), intensity: 0, wet: 0, burned: 0, age: 0,
      phase: rand() * 6.28, spreadClock: rand() * 2, paintClock: rand(), crown: false, out: false, reignited: false, active: true });
  }
  for (let i = 0; i < NSPOT; i++) {
    cells.push({ kind: 'spot', i: NLINE + i, x: 0, z: 0, x0: 0, z0: 0, y: -100, intensity: 0, wet: 0, burned: 0, age: 0,
      phase: rand() * 6.28, spreadClock: 0, paintClock: 0, crown: false, out: false, reignited: false, active: false });
  }

  const zones = []; // wetted / retardant ground: {x, z, r, life, foam}
  let sortie = null;
  const wind = new THREE.Vector2(1, 0);

  const flameTex = flameAtlas(rand);
  const FL_PER = 5;
  const flames = makePoints(scene, cells.length * FL_PER, flameTex, false, true);
  flames.mat.uniforms.uMax.value = 300;   // a flame right under the camera must not swallow the frame
  const glow = makePoints(scene, cells.length, softTex('rgba(255,150,60,0.9)', 'rgba(255,90,20,0)', false), true, false);
  const NEMB = 320, embers = makePoints(scene, NEMB, softTex('rgba(255,230,160,1)', 'rgba(255,120,30,0)', false), true, false);
  const NSMOKE = 420, smoke = makePoints(scene, NSMOKE, softTex('rgba(255,255,255,0.75)', 'rgba(255,255,255,0)', true, rand), false, false);
  const NSTEAM = 140, steam = makePoints(scene, NSTEAM, softTex('rgba(255,255,255,0.8)', 'rgba(255,255,255,0)', true, rand), false, false);
  const NDROP = 900, drops = makePoints(scene, NDROP, softTex('rgba(255,255,255,1)', 'rgba(220,240,255,0)', false), false, false);
  drops.mat.uniforms.uMax.value = 150;   // spray right beside the cockpit must not fill the screen
  const allPts = [flames, glow, embers, smoke, steam, drops];

  const puffs = []; for (let i = 0; i < NSMOKE; i++) puffs.push({ cell: i % cells.length, age: rand() * 12, life: 9 + rand() * 6, drift: rand() - 0.5 });
  const emb = []; for (let i = 0; i < NEMB; i++) emb.push({ cell: i % cells.length, age: rand() * 4, life: 2 + rand() * 3, vx: 0, vy: 0, vz: 0, x: 0, y: -100, z: 0 });
  const stm = []; for (let i = 0; i < NSTEAM; i++) stm.push({ x: 0, y: -100, z: 0, age: 99, life: 4 });
  const dr = []; for (let i = 0; i < NDROP; i++) dr.push({ x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, life: 0, pink: 0, spray: 0 });
  let stmCur = 0, drCur = 0;

  // ---- Water curtain: a ribbon through the falling water, released each frame ----
  const NCV = 48;
  const cev = []; for (let i = 0; i < NCV; i++) cev.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, pink: 0 });
  let cevHead = 0, relCount = 0;
  const cPos = new Float32Array(NCV * 2 * 3), cUV = new Float32Array(NCV * 2 * 2), cA = new Float32Array(NCV * 2);
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  cGeo.setAttribute('uv', new THREE.BufferAttribute(cUV, 2));
  cGeo.setAttribute('alpha', new THREE.BufferAttribute(cA, 1));
  const cIdx = []; for (let i = 0; i < NCV - 1; i++) { const a = i * 2; cIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  cGeo.setIndex(cIdx);
  const curtainU = { tint: { value: new THREE.Color(0xf4f8ff) } };
  const curtain = new THREE.Mesh(cGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: curtainU,
    vertexShader: 'attribute float alpha; varying float vA; varying vec2 vUv; void main(){ vA = alpha; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 tint; varying float vA; varying vec2 vUv;
      void main(){ float e = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float s = 0.55 + 0.25 * sin(vUv.x * 61.0 + vUv.y * 5.0) + 0.2 * sin(vUv.x * 23.0 - vUv.y * 9.0);
        gl_FragColor = vec4(mix(tint, vec3(1.0), 0.35 * s), vA * e * (0.45 + 0.55 * s)); }`,
  }));
  curtain.frustumCulled = false;
  scene.add(curtain);

  const glowLights = [];
  for (let i = 0; i < 3; i++) {
    const l = new THREE.PointLight(0xff6a1a, 700, 360, 1.6);
    scene.add(l); glowLights.push(l);
  }

  const stats = { quickSpot: false, reignitesKilled: 0, spotsLit: 0, reignites: 0 };
  const events = [];

  function protectPoint() { return sortie && sortie.protect === 'observatory' ? OBS : TOWN; }
  function inZone(x, z) {
    for (const zn of zones) if (zn.life > 0 && Math.hypot(zn.x - x, zn.z - z) < zn.r) return zn;
    return null;
  }
  function ignite(c, k) {
    c.intensity = Math.max(c.intensity, k); c.out = false; c.age = 0;
  }
  function inCrown(z) { return !!(sortie && sortie.crown.some(([a, b]) => z > a && z < b)); }

  const state = {
    cells, zones, stats, events, wind, won: false, lost: false, frontDistance: 1e9, totalIntensity: 0, burning: 0, spots: 0,
    get protect() { return sortie ? sortie.protect : 'town'; },
    configure(s) {
      sortie = s;
      wind.set(s.wind.x, s.wind.z);
      state.reset();
    },
    reset() {
      world.clearPaint();
      zones.length = 0; events.length = 0;
      const r2 = mulberry32(seed * 57 + (sortie ? sortie.id : 0));
      for (const c of cells) {
        c.x = c.x0; c.z = c.z0; c.wet = 0; c.burned = 0; c.age = 0; c.out = false; c.reignited = false; c.intensity = 0;
        if (c.kind === 'line') {
          c.crown = inCrown(c.z);
          const on = sortie && c.z > sortie.line[0] && c.z < sortie.line[1];
          c.intensity = on ? sortie.heat * (0.7 + r2() * 0.45) : 0;
          // The ground behind the original front is already black.
          c.y = heightAt(c.x, c.z);
          world.paint(c.x - 60, c.z, 70, 0.9, false);
        } else { c.active = false; c.y = -100; }
      }
      for (const c of cells) if (c.kind === 'line' && c.intensity > 0) world.paint(c.x - 10, c.z, 45, 0.7, false);
      for (const e of cev) e.alive = false;
      for (const d of dr) { d.life = 0; d.y = -100; }
      stats.quickSpot = false; stats.reignitesKilled = 0; stats.spotsLit = 0; stats.reignites = 0;
      state.won = false; state.lost = false;
    },
    // Water (or foam) arrives at (x, z). Returns the fire intensity knocked down.
    dropWater(x, z, y, amount, foam) {
      let knocked = 0;
      for (const c of cells) {
        if (!c.active) continue;
        const d = Math.hypot(c.x - x, c.z - z);
        if (d < 48) {
          const before = c.intensity;
          c.intensity = Math.max(0, c.intensity - amount * 0.013 * (1 - d / 60) * (foam ? 1.25 : 1));
          knocked += before - c.intensity;
          if (before > 0.05) for (let k = 0; k < 2; k++) state.steamAt(c.x + (runRand() - 0.5) * 10, c.y + 3, c.z + (runRand() - 0.5) * 10);
          c.wet = Math.min(1, c.wet + amount * 0.02 * (foam ? 2 : 1));
          if (before > 0 && c.intensity === 0) {
            c.out = true;
            if (c.kind === 'spot' && c.age < 20) stats.quickSpot = true;
            if (c.reignited) { stats.reignitesKilled++; c.reignited = false; }
          }
        }
      }
      const zn = zones.find((q) => Math.hypot(q.x - x, q.z - z) < 14 && q.foam === !!foam);
      if (zn) zn.life = Math.min(zn.life + amount * 0.5, foam ? 140 : 45);
      else zones.push({ x, z, r: foam ? 30 : 24, life: foam ? 90 : 35, foam: !!foam });
      if (zones.length > 160) zones.shift();
      if (foam) world.paint(x, z, 16, 0.12, true);
      return knocked;
    },
    // A frame of release from the belly: the curtain and the particles.
    release(x, y, z, vx, vz, n, foam) {
      // One curtain vertex pair every 4th frame keeps ~3 s of falling sheet.
      if ((relCount++ & 3) === 0) {
        const e = cev[cevHead]; cevHead = (cevHead + 1) % NCV;
        Object.assign(e, { alive: true, x, y, z, vx: vx * 0.85, vy: -3, vz: vz * 0.85, age: 0, pink: foam ? 1 : 0 });
      }
      for (let k = 0; k < n; k++) {
        const d = dr[drCur]; drCur = (drCur + 1) % NDROP;
        Object.assign(d, { x: x + (runRand() - 0.5) * 3, y: y - 1, z: z + (runRand() - 0.5) * 3,
          vx: vx * 0.8 + (runRand() - 0.5) * 6, vy: -2 - runRand() * 5, vz: vz * 0.8 + (runRand() - 0.5) * 6, life: 4, pink: foam ? 1 : 0, spray: 0 });
      }
      curtainU.tint.value.setHex(foam ? 0xff6f8e : 0xf4f8ff);
    },
    // Scoop spray kicked up behind the floats.
    spray(x, y, z, vx, vz, n) {
      for (let k = 0; k < n; k++) {
        const d = dr[drCur]; drCur = (drCur + 1) % NDROP;
        Object.assign(d, { x: x + (runRand() - 0.5) * 2, y: y, z: z + (runRand() - 0.5) * 2,
          vx: vx + (runRand() - 0.5) * 5, vy: 6 + runRand() * 8, vz: vz + (runRand() - 0.5) * 5, life: 1.4, pink: 0, spray: 1 });
      }
    },
    steamAt(x, y, z) {
      const s = stm[stmCur]; stmCur = (stmCur + 1) % NSTEAM;
      s.x = x; s.y = y; s.z = z; s.age = 0; s.life = 3 + runRand() * 2.5;
    },
    // Staging helper: light a spot fire at a place (used by shots and tests).
    lightSpot(x, z, k) {
      const c = cells.find((q) => q.kind === 'spot' && !q.active);
      if (!c) return null;
      c.active = true; c.x = x; c.z = z; c.y = heightAt(x, z); c.crown = false; ignite(c, k); stats.spotsLit++;
      return c;
    },
  };

  function update(dt, t, planePos, opts = {}) {
    const frozen = !!opts.freezeDrops;
    const live = !opts.ambientOnly;
    let total = 0, minFront = 1e9, burning = 0, spots = 0;
    const P = protectPoint();
    const wlen = Math.max(0.01, wind.length());
    const wx = wind.x / wlen, wz = wind.y / wlen;
    for (const zn of zones) zn.life -= live ? dt : 0;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (!c.active) continue;
      if (live) {
        c.wet = Math.max(0, c.wet - dt * 0.022);
        if (c.intensity > 0) {
          c.age += dt;
          c.intensity = Math.min(1, c.intensity + dt * 0.012 * (c.crown ? 2.4 : 1));
          c.burned = Math.min(1, c.burned + dt * 0.03 * c.intensity);
          // Spread along the line, faster downwind.
          c.spreadClock += dt * (1 + wlen * 0.35);
          if (c.kind === 'line' && c.spreadClock > 2.6 && c.intensity > 0.5) {
            c.spreadClock = 0;
            for (const j of [c.i - 1, c.i + 1]) {
              if (j < 0 || j >= NLINE) continue;
              const n = cells[j];
              if (n.intensity > 0 || n.wet > 0.05 || inZone(n.x, n.z)) continue;
              const toward = (cells[j].z - c.z) * wz > 0 ? 1.4 : 0.7;
              if (runRand() < 0.55 * toward) ignite(n, 0.14);
            }
          }
          // Creep downwind once fully involved; crown runs creep twice as fast.
          if (c.intensity > 0.6) {
            const nx = c.x + wind.x * dt * 0.8 * (c.crown ? 2.2 : 1), nz = c.z + wind.y * dt * 0.8 * (c.crown ? 2.2 : 1);
            const zn = inZone(nx, nz);
            if (!zn) { c.x = nx; c.z = nz; c.y = heightAt(c.x, c.z); }
            else if (zn.foam) c.intensity = Math.max(0.05, c.intensity - dt * 0.05);   // retardant starves the head
          }
          // Ember spot fires thrown downwind.
          if (sortie && sortie.spot > 0 && c.intensity > 0.8 && runRand() < sortie.spot * dt * wlen) {
            const dist = 90 + runRand() * 120, lat = (runRand() - 0.5) * 70;
            const sx = c.x + wx * dist - wz * lat, sz = c.z + wz * dist + wx * lat;
            if (!inZone(sx, sz) && heightAt(sx, sz) > WATER_LEVEL + 2) {
              const sp = state.lightSpot(sx, sz, 0.2);
              if (sp) events.push({ type: 'spot', x: sx, z: sz });
            }
          }
          c.paintClock += dt;
          if (c.paintClock > 1.6) { c.paintClock = 0; world.paint(c.x, c.z, 30, 0.22 * c.intensity, false); }
        } else if (c.out && c.wet <= 0 && c.burned > 0.15 && !inZone(c.x, c.z)) {
          // Re-ignition: dried-out ground over a deep burn wakes up.
          const rate = 0.012 + (sortie && sortie.id === 5 ? 0.03 : 0);
          if (runRand() < rate * dt * 4) { ignite(c, 0.25); c.reignited = true; stats.reignites++; events.push({ type: 'reignite', x: c.x, z: c.z }); }
        }
      }
      total += c.intensity;
      if (c.intensity > 0.05) { burning++; if (c.kind === 'spot') spots++; }
      if (c.intensity > 0.3) minFront = Math.min(minFront, Math.hypot(c.x - P.x, c.z - P.z));
    }

    // ---- Flames + glow ----
    let fi = 0;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const on = c.active && c.intensity > 0.02;
      const gi = i;
      if (!on) {
        for (let k = 0; k < FL_PER; k++) { flames.alpha[fi + k] = 0; flames.pos[(fi + k) * 3 + 1] = -200; }
        glow.alpha[gi] = 0; glow.pos[gi * 3 + 1] = -200;
        fi += FL_PER; continue;
      }
      const H = (7 + c.intensity * 24) * (c.crown ? 1.45 : 1);
      for (let k = 0; k < FL_PER; k++) {
        const ph = c.phase + k * 1.7;
        const fl = 0.72 + 0.28 * Math.sin(t * (7 + k) + ph) * Math.sin(t * 4.3 + ph * 2);
        const ox = Math.sin(ph * 3.1) * 7, oz = Math.cos(ph * 2.3) * 9;
        const h = H * fl * (k === 0 ? 1.15 : 0.55 + 0.12 * k);
        const j = (fi + k) * 3;
        flames.pos[j] = c.x + ox + wind.x * h * 0.08; flames.pos[j + 1] = heightAt(c.x + ox, c.z + oz) + h * 0.42; flames.pos[j + 2] = c.z + oz + wind.y * h * 0.08;
        flames.size[fi + k] = h * (0.8 + 0.4 * (0.5 + 0.5 * Math.sin(ph * 5.7 + c.i)));
        flames.alpha[fi + k] = Math.min(1, 0.7 + c.intensity * 0.5);
        const hot = k === 0 ? 0.78 : k < 3 ? 0.92 : 1.0;
        flames.tint[j] = 1.0; flames.tint[j + 1] = hot * (0.9 + 0.1 * Math.sin(ph)); flames.tint[j + 2] = hot * 0.85;
        flames.frame[fi + k] = ((i * 3 + k) % 4) + (((i + k * 2) % 3 === 0) ? 4 : 0);   // mirrored variants too
      }
      fi += FL_PER;
      glow.pos[gi * 3] = c.x; glow.pos[gi * 3 + 1] = c.y + 3; glow.pos[gi * 3 + 2] = c.z;
      glow.size[gi] = 44 + c.intensity * 40; glow.alpha[gi] = 0.36 + 0.24 * c.intensity;
      glow.tint[gi * 3] = 1; glow.tint[gi * 3 + 1] = 0.6; glow.tint[gi * 3 + 2] = 0.3;
    }

    // ---- Smoke columns: dark at the base, paler as they rise, leaning downwind ----
    for (let i = 0; i < NSMOKE; i++) {
      const p = puffs[i];
      p.age += dt;
      let c = cells[p.cell];
      if (p.age > p.life || !c.active || c.intensity < 0.05) {
        if (p.age > p.life || runRand() < 0.05) {
          p.age = 0; p.life = 9 + runRand() * 6; p.drift = runRand() - 0.5;
          // Respawn on a burning cell (weighted by trying a few).
          for (let k = 0; k < 4; k++) { const q = Math.floor(runRand() * cells.length); if (cells[q].active && cells[q].intensity > 0.1) { p.cell = q; break; } }
          c = cells[p.cell];
        }
      }
      const k = p.age / p.life;
      const ok = c.active && c.intensity > 0.05;
      const rise = p.age * (8 + c.intensity * 5);
      smoke.pos[i * 3] = c.x + wind.x * p.age * 6 + p.drift * 18 * k;
      smoke.pos[i * 3 + 1] = ok ? c.y + 12 + rise : -300;
      smoke.pos[i * 3 + 2] = c.z + wind.y * p.age * 6 + Math.sin(p.age * 0.7 + p.cell) * 7;
      smoke.size[i] = 14 + k * 70 * (0.6 + c.intensity * 0.6);
      smoke.alpha[i] = ok ? Math.min(1, k * 8) * (1 - k) * 0.72 : 0;
      const sh = 0.1 + k * 0.32;
      const lit = Math.max(0, 1 - k * 3.2) * (0.25 + c.intensity * 0.45);
      smoke.tint[i * 3] = sh * 1.05 + lit; smoke.tint[i * 3 + 1] = sh * 0.98 + lit * 0.42; smoke.tint[i * 3 + 2] = sh * 0.92 + lit * 0.12;
    }

    // ---- Embers ----
    for (let i = 0; i < NEMB; i++) {
      const e = emb[i];
      e.age += dt;
      const c = cells[e.cell];
      if (e.age > e.life) {
        e.age = 0; e.life = 1.5 + runRand() * 3; e.cell = Math.floor(runRand() * cells.length);
        const q = cells[e.cell];
        e.x = q.x + (runRand() - 0.5) * 16; e.y = q.y + 4; e.z = q.z + (runRand() - 0.5) * 16;
        e.vx = wind.x * 7 + (runRand() - 0.5) * 5; e.vy = 9 + runRand() * 10; e.vz = wind.y * 7 + (runRand() - 0.5) * 5;
      }
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.vy -= dt * 2;
      const ok = cells[e.cell].active && cells[e.cell].intensity > 0.3;
      embers.pos[i * 3] = e.x; embers.pos[i * 3 + 1] = ok ? e.y : -300; embers.pos[i * 3 + 2] = e.z;
      embers.size[i] = 1.9; embers.alpha[i] = ok ? (1 - e.age / e.life) : 0;
      embers.tint[i * 3] = 1; embers.tint[i * 3 + 1] = 0.7; embers.tint[i * 3 + 2] = 0.35;
    }

    // ---- Steam ----
    for (let i = 0; i < NSTEAM; i++) {
      const s = stm[i];
      if (!frozen) s.age += dt;
      const k = s.age / s.life;
      const ok = k < 1;
      if (!frozen && ok) { s.y += dt * 9; s.x += wind.x * dt * 3; s.z += wind.y * dt * 3; }
      steam.pos[i * 3] = s.x; steam.pos[i * 3 + 1] = ok ? s.y : -300; steam.pos[i * 3 + 2] = s.z;
      steam.size[i] = 10 + k * 34; steam.alpha[i] = ok ? (1 - k) * 0.7 : 0;
      steam.tint[i * 3] = 0.95; steam.tint[i * 3 + 1] = 0.95; steam.tint[i * 3 + 2] = 0.97;
    }

    // ---- Water / foam / spray particles ----
    for (let i = 0; i < NDROP; i++) {
      const d = dr[i];
      if (d.life > 0 && !frozen) {
        d.life -= dt; d.vy -= 13 * dt; if (!d.spray) { d.vx *= 1 - dt * 0.6; d.vz *= 1 - dt * 0.6; }
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        const gnd = d.spray ? WATER_LEVEL : Math.max(WATER_LEVEL, heightAt(d.x, d.z));
        if (d.y < gnd) { d.life = 0; if (!d.spray && runRand() < 0.04) state.steamAt(d.x, gnd + 2, d.z); }
      }
      const ok = d.life > 0;
      drops.pos[i * 3] = d.x; drops.pos[i * 3 + 1] = ok ? d.y : -300; drops.pos[i * 3 + 2] = d.z;
      drops.size[i] = d.spray ? 1.3 : 2.4;
      drops.alpha[i] = ok ? (d.spray ? 0.75 * Math.min(1, d.life) : 0.75) : 0;
      drops.tint[i * 3] = 1; drops.tint[i * 3 + 1] = d.pink ? 0.55 : 1; drops.tint[i * 3 + 2] = d.pink ? 0.68 : 1;
    }

    // ---- Curtain ribbon ----
    const order = [];
    for (let k = 0; k < NCV; k++) { const e = cev[(cevHead - 1 - k + NCV * 2) % NCV]; order.push(e); }
    for (const e of cev) {
      if (!e.alive || frozen) continue;
      e.age += dt; e.vy -= 11 * dt; e.vx *= 1 - dt * 0.9; e.vz *= 1 - dt * 0.9;
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      if (e.y < heightAt(e.x, e.z)) e.alive = false;
    }
    for (let k = 0; k < NCV; k++) {
      let e = order[k];
      if (!e.alive) {
        // Pin dead slots to the nearest live one so no sheet stretches across the map.
        let n = null;
        for (let q = k - 1; q >= 0 && !n; q--) if (order[q].alive) n = order[q];
        for (let q = k + 1; q < NCV && !n; q++) if (order[q].alive) n = order[q];
        if (n) { const h = Math.hypot(n.vx, n.vz) || 1; for (const s of [0, 1]) { const j = (k * 2 + s) * 3; cPos[j] = n.x; cPos[j + 1] = n.y; cPos[j + 2] = n.z; cA[k * 2 + s] = 0; } }
        else for (const s of [0, 1]) { const j = (k * 2 + s) * 3; cPos[j] = 0; cPos[j + 1] = -500; cPos[j + 2] = 0; cA[k * 2 + s] = 0; }
        continue;
      }
      const h = Math.hypot(e.vx, e.vz) || 1;
      const rx = -e.vz / h, rz = e.vx / h;
      const w = 2.0 + e.age * 4.5;
      for (const s of [0, 1]) {
        const sg = s ? 1 : -1, j = (k * 2 + s) * 3;
        cPos[j] = e.x + rx * w * sg; cPos[j + 1] = e.y; cPos[j + 2] = e.z + rz * w * sg;
        cUV[(k * 2 + s) * 2] = s; cUV[(k * 2 + s) * 2 + 1] = k / NCV;
        cA[k * 2 + s] = e.alive ? Math.min(1, 0.85 - e.age * 0.25) : 0;
      }
    }
    cGeo.attributes.position.needsUpdate = true; cGeo.attributes.uv.needsUpdate = true; cGeo.attributes.alpha.needsUpdate = true;

    for (const p of allPts) p.dirty();

    // Glow lights follow the three hottest stretches of the line.
    for (let g = 0; g < 3; g++) {
      let best = null;
      for (let i = g * 16; i < g * 16 + 16; i++) if (!best || cells[i].intensity > best.intensity) best = cells[i];
      const l = glowLights[g];
      l.position.set(best.x + 10, best.y + 30, best.z);
      l.intensity = best.intensity > 0.05 ? 450 + Math.sin(t * 11 + g * 2.4) * 200 + best.intensity * 300 : 0;
    }

    state.totalIntensity = total;
    state.burning = burning;
    state.spots = spots;
    state.frontDistance = minFront;
    if (live && !state.won && burning === 0) state.won = true;
    const loseR = sortie && sortie.protect === 'observatory' ? 60 : 130;
    if (live && !state.lost && minFront < loseR) state.lost = true;
    return state;
  }

  function setScale(s) { for (const p of allPts) p.mat.uniforms.uScale.value = s; }
  return { state, update, setScale };
}

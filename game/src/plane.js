// Kingfisher 7: the amphibious airtanker, modelled smooth low-poly (lathed
// fuselage and floats, bevelled extruded wings and tail, curved tube struts)
// in kingfisher colours — azure back, orange belly. Plus the arcade flight
// model: stall, water weight, ridge thermals and gusts, scooping with spray
// and wake, a ballistic water/foam drop, and graded touchdowns.
import * as THREE from 'three';
import { WATER_LEVEL, LAKE, STRIP, FIRE_X } from './world.js';
import { gradeLanding } from './sorties.js';

export function buildPlane() {
  const g = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({ color: 0x1d6fb8, roughness: 0.38, metalness: 0.2 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xf0842a, roughness: 0.45, metalness: 0.1 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.45, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.4, metalness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2f45, roughness: 0.08, metalness: 0.8 });

  const profile = [
    new THREE.Vector2(0.01, -4.6), new THREE.Vector2(0.55, -4.4), new THREE.Vector2(1.05, -3.6),
    new THREE.Vector2(1.25, -2.2), new THREE.Vector2(1.3, -0.6), new THREE.Vector2(1.2, 1.2),
    new THREE.Vector2(0.95, 2.8), new THREE.Vector2(0.55, 4.0), new THREE.Vector2(0.12, 4.6),
  ];
  const fus = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), blue);
  fus.rotation.x = -Math.PI / 2; fus.castShadow = true;
  g.add(fus);
  // Orange belly: the same lathe, slightly larger, clipped to the lower half.
  const belly = new THREE.Mesh(new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p.x * 1.02, p.y)), 16, Math.PI * 0.62, Math.PI * 0.76), orange);
  belly.rotation.x = -Math.PI / 2;
  g.add(belly);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 12), glass);
  canopy.scale.set(0.95, 0.62, 1.7); canopy.position.set(0, 1.05, 1.6); canopy.castShadow = true;
  g.add(canopy);
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -1.1); wingShape.lineTo(6.4, -0.7); wingShape.quadraticCurveTo(7.2, -0.55, 7.2, 0);
  wingShape.quadraticCurveTo(7.2, 0.6, 6.4, 0.75); wingShape.lineTo(0, 1.35); wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, steps: 1 });
  wingGeo.rotateX(-Math.PI / 2);
  const wingR = new THREE.Mesh(wingGeo, white);
  wingR.position.set(0.4, 0.35, 0.4);
  const wingL = wingR.clone(); wingL.scale.x = -1; wingL.position.x = -0.4;
  wingR.castShadow = wingL.castShadow = true;
  g.add(wingR, wingL);
  // Blue wingtips, a blue stripe along each wing and V wing struts down to the hull.
  const stripeMat = blue;
  for (const s of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, 0.32), stripeMat);
    stripe.position.set(s * 3.9, 0.84, 0.5); g.add(stripe);
    for (const zz of [0.9, -0.1]) {
      const strut = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.9, -0.7, zz * 0.6 + 0.2), new THREE.Vector3(s * 2.4, -0.1, zz * 0.8 + 0.25), new THREE.Vector3(s * 3.6, 0.32, zz + 0.2)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(strut, 8, 0.07, 6), dark));
    }
  }
  const tipGeo = new THREE.SphereGeometry(0.5, 12, 8);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(tipGeo, blue); tip.scale.set(1.2, 0.35, 1.6); tip.position.set(s * 7.0, 0.45, 0.45); g.add(tip);
  }
  const stabShape = new THREE.Shape();
  stabShape.moveTo(0, -0.8); stabShape.lineTo(2.6, -0.5); stabShape.lineTo(2.9, 0.1); stabShape.lineTo(2.6, 0.6); stabShape.lineTo(0, 0.9); stabShape.closePath();
  const stabGeo = new THREE.ExtrudeGeometry(stabShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
  stabGeo.rotateX(-Math.PI / 2);
  const stabR = new THREE.Mesh(stabGeo, blue); stabR.position.set(0.15, 0.55, -4.0);
  const stabL = stabR.clone(); stabL.scale.x = -1; stabL.position.x = -0.15;
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(1.7, 0.15); finShape.lineTo(1.9, 1.9); finShape.lineTo(1.2, 2.1); finShape.lineTo(0, 2.0); finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
  const fin = new THREE.Mesh(finGeo, orange);
  fin.position.set(-0.09, 0.7, -4.5); fin.rotation.y = Math.PI / 2; fin.scale.set(0.75, 0.75, 0.75); fin.castShadow = true;
  g.add(stabR, stabL, fin);
  const floatProfile = [
    new THREE.Vector2(0.01, -2.6), new THREE.Vector2(0.42, -2.4), new THREE.Vector2(0.5, -1.2),
    new THREE.Vector2(0.5, 1.4), new THREE.Vector2(0.34, 2.4), new THREE.Vector2(0.01, 2.6),
  ];
  const floatGeo = new THREE.LatheGeometry(floatProfile, 12);
  floatGeo.rotateX(-Math.PI / 2);
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(floatGeo, orange); f.position.set(s * 1.9, -1.55, 0.2); f.castShadow = true; g.add(f);
    for (const zz of [0.9, -1.1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.7, -0.9, zz), new THREE.Vector3(s * 1.3, -1.25, zz * 0.7), new THREE.Vector3(s * 1.9, -1.3, zz * 0.2),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.09, 6), dark));
    }
  }
  // Belly scoop doors (dark) and the tank hatch.
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 2.2), dark); hatch.position.set(0, -1.2, 0.2); g.add(hatch);
  const prop = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 12), orange);
  spinner.rotation.x = Math.PI / 2; spinner.position.z = 4.9; prop.add(spinner);
  const bladeGeo = new THREE.BoxGeometry(0.28, 2.6, 0.08); bladeGeo.translate(0, 1.5, 0);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(bladeGeo, dark); b.rotation.z = (i / 3) * Math.PI * 2; b.position.z = 4.85; prop.add(b); }
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.5, 2.6, 32), new THREE.MeshBasicMaterial({ color: 0xc8ccd2, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  disc.position.z = 4.85; prop.add(disc);
  g.add(prop);
  const nav = (color, x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.5 }));
    m.position.set(x, y, z); g.add(m);
  };
  nav(0xff2a2a, -7.3, 0.45, 0.45); nav(0x2aff66, 7.3, 0.45, 0.45); nav(0xffffff, 0, 0.9, -4.6);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe9a0, emissiveIntensity: 3 }));
  lamp.position.set(0, -0.9, 3.4); g.add(lamp);

  // Cockpit rig: what the pilot sees ahead of the panel — the blue cowling
  // with its orange stripe and exhaust stubs, the prop disc, and the
  // windscreen frame. Built in the same local frame as the plane.
  const cockpitRig = new THREE.Group();
  const cowlGeo = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const cowl = new THREE.Mesh(cowlGeo, blue);
  cowl.scale.set(1.05, 0.55, 3.6); cowl.position.set(0, 0.95, 2.6);
  cockpitRig.add(cowl);
  const cowlStripe = new THREE.Mesh(cowlGeo, orange);
  cowlStripe.scale.set(0.22, 0.565, 3.62); cowlStripe.position.set(0, 0.95, 2.6);
  cockpitRig.add(cowlStripe);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 8), dark);
    ex.rotation.x = Math.PI / 2 - 0.3; ex.position.set(s * 0.98, 1.05, 3.2 + k * 0.5); cockpitRig.add(ex);
  }
  // Cowl panel seams: thin dark bands across the nose so it reads as metal skin.
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x0f2a44, roughness: 0.6 });
  for (const zz of [3.3, 4.4, 5.3]) {
    const t = (zz - 2.6) / 3.6, r = Math.sqrt(Math.max(0, 1 - t * t));
    const seam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 4, 40, Math.PI), seamMat);
    seam.scale.set(1.055 * r, 0.56 * r, 1); seam.position.set(0, 0.95, zz);
    cockpitRig.add(seam);
  }
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.3 });
  for (const s of [-1, 1]) {
    const post = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 1.3, 1.45, 1.9), new THREE.Vector3(s * 1.2, 2.3, 1.6), new THREE.Vector3(s * 0.8, 3.0, 1.1)]);
    cockpitRig.add(new THREE.Mesh(new THREE.TubeGeometry(post, 10, 0.03, 6), frameMat));
  }
  const bow = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.8, 3.0, 1.1), new THREE.Vector3(0, 3.15, 1.0), new THREE.Vector3(0.8, 3.0, 1.1)]);
  cockpitRig.add(new THREE.Mesh(new THREE.TubeGeometry(bow, 10, 0.03, 6), frameMat));
  cockpitRig.visible = false;

  return { group: g, prop, cockpitRig };
}

export const FLIGHT = { stallSpeed: 28, cruiseSpeed: 55, maxSpeed: 88 };

export function makeFlightState() {
  return {
    pos: new THREE.Vector3(STRIP.x, STRIP.y + 1.6, STRIP.z + 120),
    heading: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, vy: 0,
    tank: 0, fuel: 100, foam: false,
    mods: { tank: false, scoop: false, engine: false, foam: false, stab: false, fuel: false },
    onGround: true, crashed: false, landed: false, airborneOnce: false,
    scooping: false, dropping: false, dropTimer: 0, scoops: 0, drops: 0, wasScooping: false,
    stallWarn: false, stalledEver: false, acresSaved: 0, lastLanding: null, landings: [],
    time: 0, message: '', messageTimer: 0,
  };
}

function say(st, msg, t) { st.message = msg; st.messageTimer = t; }

// input: {pitch, roll, throttleDelta, drop, rudder}; dt fixed 1/60.
export function stepFlight(st, input, world, fire, dt) {
  if (st.crashed) return;
  st.time += dt;
  const M = st.mods;
  const cap = M.tank ? 1.3 : 1;
  const mass = 1 + (st.tank / 100) * 0.4 * cap;
  st.throttle = Math.min(1, Math.max(0, st.throttle + (input.throttleDelta || 0) * dt * 0.8));
  st.fuel = Math.max(0, st.fuel - dt * (0.10 + st.throttle * 0.16) / (M.fuel ? 1.35 : 1));
  const thrust = st.fuel > 0 ? st.throttle * 34 * (M.engine ? 1.18 : 1) : 0;
  const targetRoll = (input.roll || 0) * 0.9;
  st.roll += (targetRoll - st.roll) * Math.min(1, dt * 3.2);
  const targetPitch = (input.pitch || 0) * 0.42;
  st.pitch += (targetPitch - st.pitch) * Math.min(1, dt * 2.6);
  st.heading += Math.sin(st.roll) * 0.55 * (st.speed / 55) * dt;   // bank right = turn right (heading grows clockwise)
  st.heading += (input.rudder || 0) * 0.12 * dt;
  const drag = 0.011 * st.speed * st.speed + 0.35;
  let accel = thrust / mass - drag;
  accel -= Math.sin(st.pitch) * 9.8 * 0.9;
  if (st.onGround) accel = Math.min(accel, 8);
  st.speed = Math.max(0, st.speed + accel * dt);
  const stallSpeed = FLIGHT.stallSpeed * Math.sqrt(mass);
  st.stallWarn = st.speed < stallSpeed + 4 && !st.onGround;
  if (st.stallWarn) st.stalledEver = true;
  let lift = Math.min(1, Math.max(0, (st.speed - stallSpeed * 0.55) / (FLIGHT.cruiseSpeed - stallSpeed * 0.55)));
  if (st.stallWarn) lift *= 0.45;
  let vy = Math.sin(st.pitch) * st.speed * lift;
  vy -= Math.max(0, 0.6 - lift) * 6;                                  // slow flight sinks
  const overFire = Math.abs(st.pos.x - FIRE_X) < 140;
  if (overFire && st.pos.y < 260) vy += 6.5 * lift;                    // thermal over the burn
  if (st.onGround) vy = 0;
  if (overFire || Math.abs(st.pos.x + 520) < 220) {
    const gust = (Math.sin(st.time * 1.7) * 0.5 + Math.sin(st.time * 3.1) * 0.3) * (M.stab ? 0.5 : 1);
    st.roll += gust * 0.12 * dt; vy += gust * 0.8 * dt;
  }
  st.vy = vy;
  const fx = Math.sin(st.heading), fz = -Math.cos(st.heading);
  st.pos.x += fx * Math.cos(st.pitch) * st.speed * dt;
  st.pos.z += fz * Math.cos(st.pitch) * st.speed * dt;
  st.pos.y += vy * dt;
  if (st.pos.y < 2) st.pos.y = 2;
  if (!st.onGround) st.airborneOnce = true;

  const ground = world.heightAt(st.pos.x, st.pos.z);
  const overLake = Math.hypot(st.pos.x - LAKE.x, st.pos.z - LAKE.z) < LAKE.r;
  const onStrip = Math.abs(st.pos.x - STRIP.x) < STRIP.w / 2 && Math.abs(st.pos.z - STRIP.z) < STRIP.len / 2;
  if (overLake) {
    st.scooping = st.pos.y < WATER_LEVEL + 3.2 && st.speed > 28 && st.speed < 62 && Math.abs(st.pitch) < 0.12 && !st.onGround;
    if (st.scooping) {
      st.pos.y = Math.max(st.pos.y, WATER_LEVEL + 1.5);                // hull planes on the water
      if (st.tank < 100) {
        st.tank = Math.min(100, st.tank + dt * 42 * (M.scoop ? 1.4 : 1) / cap);
        st.speed = Math.max(30, st.speed - dt * 6);
        if (st.tank >= 100) say(st, 'TANK FULL — CLIMB OUT', 2.5);
      }
      const rx = -fz, rz = fx;
      world.addWake(st.pos.x - fx * 2, st.pos.z - fz * 2, fx, fz);
      // Bow spray off both floats: thrown out sideways and up, carried
      // forward with the hull, so it fans past the cockpit windows.
      for (const s of [-1, 1]) {
        const bx = st.pos.x + rx * 3.0 * s + fx * 4.0, bz = st.pos.z + rz * 3.0 * s + fz * 4.0;
        fire.state.spray(bx, WATER_LEVEL + 0.4, bz, fx * st.speed + rx * s * 15, fz * st.speed + rz * s * 15, 5);
      }
    }
    if (st.pos.y <= WATER_LEVEL + 1.2 && !st.scooping) {
      if (st.speed > 62 || Math.abs(st.pitch) > 0.2 || st.speed < 18) { st.crashed = true; st.message = 'DITCHED IN LAKE MERROW'; }
      else st.pos.y = WATER_LEVEL + 1.2;
    }
  } else st.scooping = false;
  if (st.scooping && !st.wasScooping) st.scoops++;
  st.wasScooping = st.scooping;

  if (!overLake) {
    if (st.onGround && st.speed > stallSpeed * 0.9 && (input.pitch || 0) > 0.05) {
      st.onGround = false; st.pos.y = ground + 2.2;                      // rotate and lift off
      if (st.messageTimer <= 0) say(st, 'AIRBORNE', 1.5);
    } else if (st.pos.y <= ground + 1.6) {
      if (onStrip) {
        if (vy < -6) { st.crashed = true; st.message = 'SLAMMED INTO CORRAN STRIP'; }
        else {
          if (!st.onGround && st.airborneOnce) {
            // Touchdown: grade sink rate, centreline offset and speed.
            const L = gradeLanding(-vy, Math.abs(st.pos.x - STRIP.x), st.speed * 1.944);
            st.lastLanding = { ...L, sink: -vy, offset: Math.abs(st.pos.x - STRIP.x), kt: st.speed * 1.944, fuel: st.fuel };
            st.landings.push(st.lastLanding);
            say(st, `TOUCHDOWN ${L.grade} — ${(-vy).toFixed(1)} m/s sink · ${Math.abs(st.pos.x - STRIP.x).toFixed(1)} m off centre`, 3.5);
            st.landed = true;
          }
          st.onGround = true; st.pos.y = ground + 1.6;
          if (st.throttle < 0.3) st.speed = Math.max(0, st.speed - dt * 14);   // wheel brakes on rollout
          if (st.fuel < 100) st.fuel = Math.min(100, st.fuel + dt * 30);
        }
      } else if (st.speed < 6 && vy > -3) {
        st.onGround = true; st.pos.y = ground + 1.6; st.speed = 0;
      } else if (vy > -4 && Math.abs(st.pitch) < 0.25) {
        st.onGround = true; st.pos.y = ground + 1.6;
        st.speed = Math.max(0, st.speed - dt * 22);
        if (st.messageTimer <= 0) say(st, 'ROUGH FIELD LANDING', 2);
      } else { st.crashed = true; st.message = 'CRASHED INTO THE RIDGE'; }
    }
  }
  if (st.onGround && st.pos.y > ground + 2.5) st.onGround = false;

  // Drop: release from the belly; the load falls ballistically and lands
  // ahead of the plane, so the pilot must lead the target.
  if (input.drop && st.tank > 0 && !st.onGround) {
    if (!st.dropping) st.drops++;
    st.dropping = true; st.dropTimer = 1.1;
    const amount = Math.min(st.tank, dt * 90);
    st.tank -= amount;
    const h = Math.max(4, st.pos.y - ground);
    const tf = Math.sqrt((2 * h) / 11);
    const ix = st.pos.x + fx * st.speed * tf * 0.6, iz = st.pos.z + fz * st.speed * tf * 0.6;
    fire.state.release(st.pos.x, st.pos.y - 1.3, st.pos.z, fx * st.speed, fz * st.speed, 5, st.foam);
    const knocked = fire.state.dropWater(ix, iz, st.pos.y, amount * cap * (st.foam && M.foam ? 1.3 : 1), st.foam);
    st.acresSaved += knocked * 28;
  } else if (st.dropTimer > 0) {
    st.dropTimer -= dt;
    if (st.dropTimer <= 0) st.dropping = false;
  }
  st.pos.x = Math.max(-1150, Math.min(1150, st.pos.x));
  st.pos.z = Math.max(-1150, Math.min(1150, st.pos.z));
  if (st.pos.y > 700) st.pos.y = 700;
  if (st.messageTimer > 0) st.messageTimer -= dt;
  if (st.fuel <= 0 && st.messageTimer <= 0 && !st.onGround) say(st, 'FUEL EMPTY — GLIDE TO CORRAN STRIP', 3);
}

export function applyPlaneTransform(group, st) {
  group.position.copy(st.pos);
  group.rotation.set(0, 0, 0);
  group.rotateY(Math.PI - st.heading);   // model nose is local +z; world forward is (sin h, 0, -cos h)
  group.rotateX(-st.pitch);
  group.rotateZ(st.roll);
  if (st.onGround) group.rotation.x = 0;
}

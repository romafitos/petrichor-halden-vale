// PETRICHOR — Firebomber of Halden Vale. Boot, fixed-step 60 Hz sim, the
// five-sortie campaign (brief → fight → return and land → debrief/hangar),
// cameras, and the deterministic ?shot= staging used for the screenshots.
import * as THREE from 'three';
import { buildWorld, STRIP, WATER_LEVEL } from './world.js';
import { buildPlane, makeFlightState, stepFlight, applyPlaneTransform } from './plane.js';
import { makeFire } from './fire.js';
import { buildHud } from './hud.js';
import { bindInput } from './input.js';
import { makeAudio } from './audio.js';
import { SORTIES, UPGRADES, MEDALS, GRADE_CREDITS } from './sorties.js';

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const seed = Number(params.get('seed') || '1');
window.__shotMode = shotMode || null;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!shotMode });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd89a72, 600, 3800);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 9000);

const world = buildWorld(scene, seed);
const fire = makeFire(scene, world, seed);
const planeObj = buildPlane();
scene.add(planeObj.group);
scene.add(planeObj.cockpitRig);
const hud = buildHud();
const audio = makeAudio();

const st = makeFlightState();
// Campaign stats feed the medal checks (see sorties.js).
const campaign = { credits: 0, owned: {}, medals: {}, drops: 0, totalScoops: 0, bestGrade: null, quickSpot: false, reignitesKilled: 0,
  savedObservatory: false, wonCrown: false, landedOnFumes: false, totalAcres: 0, cleanWings: false, halfClock: false, sortiesWon: 0 };
const mission = { index: 0, sortie: SORTIES[0], timeLeft: SORTIES[0].minutes * 60, elapsed: 0, phase: 'brief', over: false, result: '', containedAt: 0 };

let camMode = 'chase';
let paused = false, started = false, muted = false;
let frames = 0, simTime = 0;
const camPos = new THREE.Vector3(-120, 46, -480);
const camLook = new THREE.Vector3(-120, 40, -520);
let shotCam = null;       // fixed camera for a staged shot
let shotFlight = false;   // shot keeps flying the plane each frame
let dropsFrozen = false;

const GRADE_ORDER = ['D', 'C', 'B', 'A', 'S'];
function medalCount() { return Object.keys(campaign.medals).length; }

function startSortie(i) {
  mission.index = i; mission.sortie = SORTIES[i];
  mission.timeLeft = mission.sortie.minutes * 60; mission.elapsed = 0;
  mission.phase = 'fight'; mission.over = false; mission.result = ''; mission.containedAt = 0;
  world.setTime(mission.sortie.time, renderer);
  world.clearWake();
  fire.state.configure(mission.sortie);
  const fresh = makeFlightState();
  Object.assign(st, fresh);
  for (const u of UPGRADES) st.mods[u.id] = !!campaign.owned[u.id];
  st.pos.set(STRIP.x, STRIP.y + 1.6, STRIP.z - 150);
  st.heading = Math.PI; st.onGround = true;        // roll out north toward the valley
  // Sorties 3 and 4 launch with a foam retardant load from the strip.
  st.foam = mission.sortie.id === 3 || mission.sortie.id === 4;
  if (st.foam) st.tank = 100;
  hud.hideBanner(); hud.hideDebrief();
}

function startGame() {
  if (started) return;
  started = true;
  document.getElementById('overlay').hidden = true;
  audio.resume();
  startSortie(0);
  hud.showBanner('SORTIE 1 · FIRST LIGHT', SORTIES[0].brief, 'info');
  setTimeout(() => hud.hideBanner(), 5200);
}

function failSortie(reason) {
  if (mission.over) return;
  mission.over = true; mission.result = 'lose'; mission.phase = 'over';
  audio.lose();
  hud.showBanner('SORTIE FAILED', reason + ' Press R to fly it again.', 'lose');
}

function finishSortie() {
  mission.over = true; mission.result = 'win'; mission.phase = 'debrief';
  audio.win();
  const L = st.lastLanding;
  const s = mission.sortie;
  const earned = Math.round(st.acresSaved / 4) + (L ? GRADE_CREDITS[L.grade] : 0) + 25;
  campaign.credits += earned;
  campaign.drops += st.drops; campaign.totalScoops += st.scoops; campaign.totalAcres += st.acresSaved;
  campaign.quickSpot ||= fire.state.stats.quickSpot;
  campaign.reignitesKilled += fire.state.stats.reignitesKilled;
  if (L && (!campaign.bestGrade || GRADE_ORDER.indexOf(L.grade) > GRADE_ORDER.indexOf(campaign.bestGrade))) campaign.bestGrade = L.grade;
  if (s.id === 3) campaign.savedObservatory = true;
  if (s.id === 4) campaign.wonCrown = true;
  if (L && L.fuel < 5) campaign.landedOnFumes = true;
  if (!st.stalledEver) campaign.cleanWings = true;
  if (mission.containedAt > s.minutes * 30) campaign.halfClock = true;
  campaign.sortiesWon++;
  const fresh = [];
  for (const m of MEDALS) if (!campaign.medals[m.id] && m.check(campaign)) { campaign.medals[m.id] = true; fresh.push(m.name); }
  const shop = UPGRADES.map((u) => `<li class="${campaign.owned[u.id] ? 'own' : ''}"><kbd>${u.key}</kbd> <b>${u.name}</b> — ${u.desc} <span>${campaign.owned[u.id] ? 'FITTED' : '✦ ' + u.cost}</span></li>`).join('');
  const next = mission.index < SORTIES.length - 1 ? `Press <kbd>N</kbd> for sortie ${s.id + 1}: ${SORTIES[mission.index + 1].name}.` : 'Halden Vale is safe. The rain is coming — you can smell it. <b>Campaign complete.</b>';
  hud.showDebrief(`<h2>SORTIE ${s.id} · ${s.name} — LINE HELD</h2>
    <p>${Math.round(st.acresSaved)} acres saved · ${st.drops} drops · ${st.scoops} scoops · touchdown <b>${L ? L.grade + ' (' + L.pts + ')' : '—'}</b> · +✦${earned}</p>
    <p>${fresh.length ? 'New medals: <b>' + fresh.join(', ') + '</b>' : 'No new medals.'} · ${medalCount()}/12 medals · ✦${campaign.credits} to spend</p>
    <ul class="shop">${shop}</ul><p>${next}</p>`);
  return { earned, fresh };
}

function buy(key) {
  if (mission.phase !== 'debrief') return false;
  const u = UPGRADES.find((q) => q.key === key);
  if (!u || campaign.owned[u.id] || campaign.credits < u.cost) return false;
  campaign.credits -= u.cost; campaign.owned[u.id] = true;
  const lis = document.querySelectorAll('#debrief .shop li');
  UPGRADES.forEach((q, k) => { if (campaign.owned[q.id] && lis[k]) { lis[k].className = 'own'; lis[k].querySelector('span').textContent = 'FITTED'; } });
  return true;
}

const inputApi = bindInput({
  toggleCamera() {
    camMode = camMode === 'chase' ? 'cockpit' : 'chase';
    document.body.classList.toggle('cockpit', camMode === 'cockpit');
  },
  togglePause() {
    if (!started) return;
    paused = !paused;
    hud.showBanner(paused ? 'PAUSED' : '', paused ? 'Press P to resume.' : '', 'info');
    if (!paused) hud.hideBanner();
  },
  restart() { if (started) startSortie(mission.index); else startGame(); },
  toggleMute() { muted = !muted; },
});
window.addEventListener('keydown', (e) => {
  if (!started) return;
  if (e.code === 'KeyN' && mission.phase === 'debrief' && mission.index < SORTIES.length - 1) startSortie(mission.index + 1);
  if (e.code === 'KeyF' && st.onGround && Math.abs(st.pos.z - STRIP.z) < STRIP.len / 2) st.foam = !st.foam;
  if (/^Digit[1-6]$/.test(e.code)) buy(e.code.slice(5));
});
document.getElementById('play').addEventListener('click', startGame);
document.getElementById('play-again').addEventListener('click', () => { if (started) startSortie(mission.index); });
document.getElementById('overlay').addEventListener('click', (e) => { if (e.target.id === 'overlay') startGame(); });

// ---- Shot modes: deterministic staged frames for the screenshots ----
const STEP = 1 / 60;
const NONE = { pitch: 0, roll: 0, rudder: 0, throttleDelta: 0, drop: false };
function preroll(n) { for (let i = 0; i < n; i++) { fire.update(STEP, simTime, st.pos); world.update(STEP, simTime, st.pos); simTime += STEP; } }
function applyShot(n) {
  started = true;
  document.body.classList.add('shot');
  document.getElementById('overlay').hidden = true;
  if (n === '1') {
    // WIND SHIFT, noon: chase dive onto the head of the run, Halden downwind.
    startSortie(1);
    preroll(900);
    fire.state.lightSpot(-330, 120, 0.7);
    fire.state.lightSpot(-300, 260, 0.5);
    preroll(120);
    campaign.credits = 70; campaign.medals = { first: 1, nostall: 1 };
    st.onGround = false;
    st.pos.set(-250, world.heightAt(-250, 190) + 150, 190); st.heading = -Math.PI / 2 + 0.25; st.pitch = -0.2; st.roll = -0.18;
    st.speed = 66; st.throttle = 0.8; st.tank = 100; st.fuel = 81; st.scoops = 2; st.drops = 1;
    st.acresSaved = 38; mission.timeLeft = 462; mission.elapsed = 78;
    camMode = 'chase';
  } else if (n === '2') {
    // FIRST LIGHT, morning: cockpit, skimming Lake Merrow with the doors open.
    startSortie(0);
    preroll(600);
    campaign.credits = 0; campaign.medals = {};
    st.onGround = false; st.pos.set(640, WATER_LEVEL + 2.0, 320); st.heading = -1.27; st.pitch = 0; st.roll = 0;
    st.speed = 44; st.throttle = 0.6; st.tank = 0; st.fuel = 88; st.acresSaved = 12;
    for (let i = 0; i < 92; i++) { stepFlight(st, NONE, world, fire, STEP); fire.update(STEP, simTime, st.pos); world.update(STEP, simTime, st.pos); simTime += STEP; }
    st.speed = 48; st.stallWarn = false;
    mission.timeLeft = 555; mission.elapsed = 45;
    shotFlight = true;
    camMode = 'cockpit'; document.body.classList.add('cockpit');
  } else if (n === '3') {
    // THE OBSERVATORY, afternoon: a pink foam curtain falling on the run
    // below the Vale Observatory, steam where it lands.
    startSortie(2);
    preroll(1200);
    campaign.credits = 140; campaign.medals = { first: 1, nostall: 1, spotter: 1, scoop10: 1 }; campaign.owned = { foam: true };
    st.mods.foam = true;
    st.onGround = false; st.foam = true;
    const z0 = 250, x0 = -462;
    st.pos.set(x0, world.heightAt(x0, z0) + 62, z0); st.heading = Math.PI + 0.06; st.pitch = 0; st.roll = 0;
    st.speed = 50; st.throttle = 0.7; st.fuel = 58;
    const drop = { ...NONE, drop: true };
    for (let i = 0; i < 200; i++) {
      st.tank = 100;
      st.pos.y = world.heightAt(st.pos.x, st.pos.z) + 62;
      stepFlight(st, drop, world, fire, STEP);
      fire.update(STEP, simTime, st.pos); world.update(STEP, simTime, st.pos); simTime += STEP;
    }
    // Keep the flames alive under the falling sheet so the moment of impact reads.
    for (const c of fire.state.cells) if (c.active && Math.abs(c.x - st.pos.x) < 70 && c.z > st.pos.z - 200 && c.z < st.pos.z + 60) c.intensity = Math.max(c.intensity, 0.55);
    st.tank = 41; st.acresSaved = 96; mission.timeLeft = 260; mission.elapsed = 280;
    dropsFrozen = true;
    const p = st.pos;
    shotCam = { pos: new THREE.Vector3(p.x + 38, p.y + 9, p.z + 30), look: new THREE.Vector3(p.x - 6, p.y - 30, p.z - 55) };
    camMode = 'chase';
  } else if (n === '4') {
    // CROWN RUN, dusk: the line holds; final approach to Corran strip on the PAPI.
    startSortie(3);
    preroll(900);
    let k = 0;
    for (const c of fire.state.cells) { if (!c.active) continue; c.burned = 1; c.out = true; c.wet = 1; c.intensity = (k++ % 7 === 0) ? 0.22 : 0; }
    preroll(60);
    campaign.credits = 210; campaign.medals = { first: 1, nostall: 1, spotter: 1, scoop10: 1, dome: 1, butter: 1 }; campaign.owned = { foam: true, tank: true };
    mission.phase = 'rtb'; mission.containedAt = 100;
    st.onGround = false; st.foam = true;
    // The last hot spots smoulder on the ridge flank north-west of the strip,
    // under the setting sun: the fire is held, not gone.
    for (const [x, z, k] of [[-320, -920, 0.6], [-300, -985, 0.75], [-345, -1040, 0.7], [-272, -1095, 0.65], [-330, -1150, 0.7], [-250, -1180, 0.55], [-370, -860, 0.5]]) fire.state.lightSpot(x, z, k);
    preroll(240);
    for (const c of fire.state.cells) if (c.kind === 'line') c.intensity = 0;
    // Short final, 3° on the PAPI, the whole strip and its lights ahead.
    const dz = -462;
    st.pos.set(STRIP.x + 1.2, Math.max(STRIP.y + Math.tan(3 * Math.PI / 180) * (dz - (STRIP.z + 60)), world.heightAt(STRIP.x, dz) + 8), dz);
    st.heading = 0.0; st.pitch = -0.03; st.roll = 0.0; st.speed = 34; st.throttle = 0.32;
    st.tank = 0; st.fuel = 37; st.acresSaved = 214; st.drops = 9; st.scoops = 8;
    mission.timeLeft = 65; mission.elapsed = 415;
    st.message = 'LINE HOLDS — HALDEN IS SAFE · LAND ON CORRAN STRIP'; st.messageTimer = 99;
    world.update(STEP, simTime, st.pos);
    const p = st.pos;
    shotCam = { pos: new THREE.Vector3(p.x + 5, p.y + 6.5, p.z + 24), look: new THREE.Vector3(p.x - 10, p.y - 1, p.z - 130) };
    camMode = 'chase';
  }
  updateCamera(10);
}

const _eye = new THREE.Vector3(), _look = new THREE.Vector3();
function updateCamera(dt) {
  const p = st.pos;
  if (shotCam) { camera.position.copy(shotCam.pos); camera.lookAt(shotCam.look); return; }
  const forward = new THREE.Vector3(Math.sin(st.heading), 0, -Math.cos(st.heading));
  const snap = shotMode ? 1 : Math.min(1, dt * 3.2);
  const lookSnap = shotMode ? 1 : Math.min(1, dt * 6);
  if (camMode === 'cockpit') {
    applyPlaneTransform(planeObj.cockpitRig, st);
    planeObj.cockpitRig.updateMatrixWorld(true);
    _eye.set(0, 2.05, 0.2); planeObj.cockpitRig.localToWorld(_eye);
    _look.set(0, 0.2, 60); planeObj.cockpitRig.localToWorld(_look);
    camera.position.copy(_eye);
    camera.up.set(0, 1, 0).applyQuaternion(planeObj.cockpitRig.quaternion);
    camera.lookAt(_look);
  } else {
    camera.up.set(0, 1, 0);
    const back = forward.clone().multiplyScalar(-22);
    const target = p.clone().add(back); target.y = p.y + 7.5;
    camPos.lerp(target, snap);
    camera.position.copy(camPos);
    const look = p.clone().addScaledVector(forward, 34); look.y += 0.5 + Math.sin(st.pitch) * 20;
    camLook.lerp(look, lookSnap);
    camera.lookAt(camLook);
  }
}
if (shotMode) applyShot(shotMode);

function radioLine() {
  const s = mission.sortie;
  if (!started || mission.phase === 'debrief') return null;
  let line = null;
  for (const r of s.radio) if (mission.elapsed >= r[0] && mission.elapsed - r[0] < 10) line = r;
  if (shotMode) {
    // Each still carries the line that fits its moment.
    if (shotMode === '1') line = s.radio[1];
    if (shotMode === '2') line = s.radio[0];
    if (shotMode === '3') line = s.radio[2];
    if (shotMode === '4') line = s.radio[2];
  }
  return line;
}

const clock = new THREE.Clock();
let accumulator = 0, warnTimer = 0;
function simStep(input) {
  stepFlight(st, input || inputApi.input, world, fire, STEP);
  fire.update(STEP, simTime, st.pos);
  simTime += STEP;
  mission.elapsed += STEP;
  if (mission.phase === 'fight') {
    mission.timeLeft -= STEP;
    if (fire.state.won) {
      mission.phase = 'rtb'; mission.containedAt = mission.timeLeft;
      hud.showBanner('LINE HOLDS', 'Return to Corran strip and land for the debrief.', 'win');
      setTimeout(() => hud.hideBanner(), 3500);
    } else if (fire.state.lost) failSortie(mission.sortie.protect === 'observatory' ? 'The fire took the Vale Observatory.' : 'The fire front reached Halden.');
    else if (mission.timeLeft <= 0) failSortie('Out of time — the ridge kept burning.');
  }
  if (st.crashed) failSortie(st.message || 'Crashed.');
  if (mission.phase === 'rtb' && st.landed && st.onGround && st.speed < 4) finishSortie();
  if (st.stallWarn) { warnTimer -= STEP; if (warnTimer <= 0) { audio.warn(); warnTimer = 0.9; } }
  if (st.scooping && Math.floor(simTime * 2) !== Math.floor((simTime - STEP) * 2)) audio.scoop();
  if (st.dropping && st.dropTimer > 1.0) audio.drop();
}

function animate() {
  // A staged shot stops drawing once it is ready: the canvas keeps the last
  // frame, so the capture is cheap and exactly frame 12.
  if (shotMode && frames >= 12) return;
  requestAnimationFrame(animate);
  const rawDt = shotMode ? STEP : Math.min(0.1, clock.getDelta());
  if (!paused) accumulator += rawDt;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    accumulator -= STEP; steps++;
    if (shotMode) {
      if (shotFlight) stepFlight(st, NONE, world, fire, STEP);
      fire.update(STEP, simTime, st.pos, { ambientOnly: true, freezeDrops: dropsFrozen });
      simTime += STEP;
    } else if (started && !mission.over) simStep();
    else if (started) fire.update(STEP, simTime, st.pos, { ambientOnly: true });
    if (started) world.update(STEP, simTime, st.pos);
  }
  applyPlaneTransform(planeObj.group, st);
  applyPlaneTransform(planeObj.cockpitRig, st);
  planeObj.group.visible = camMode !== 'cockpit';
  planeObj.cockpitRig.visible = camMode === 'cockpit';
  planeObj.prop.rotation.z += (0.4 + st.throttle * 2.2 + st.speed * 0.02) * rawDt * 60 * 0.12;
  if (!muted) audio.setEngine(st.throttle, st.speed, st.stallWarn);
  updateCamera(rawDt);
  fire.setScale(renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI / 180) / 2)));
  const nearStrip = mission.phase === 'rtb' && st.pos.z > STRIP.z && st.pos.z < STRIP.z + 900;
  hud.update(st, fire.state, mission, { acres: st.acresSaved, medals: medalCount(), credits: campaign.credits, radio: radioLine(), papi: nearStrip ? world.papiState : '', papiWhites: world.papiWhites });
  renderer.render(scene, camera);
  frames++;
  if (shotMode && frames === 12) window.__shotReady = true;
  if (!shotMode && frames === 30) window.__shotReady = true;
}

window.__game = {
  st, fire: fire.state, mission, campaign, world, scene,
  resetMission() { startSortie(mission.index); },
  startSortie, finishSortie, buy,
  stepSim(n, input) {
    for (let i = 0; i < n; i++) {
      if (started && !mission.over) simStep(input);
      else { stepFlight(st, input || inputApi.input, world, fire, STEP); fire.update(STEP, simTime, st.pos); simTime += STEP; }
    }
  },
};
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
animate();

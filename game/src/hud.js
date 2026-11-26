// HUD: glass readouts (ALT / SPD / HDG), sortie panel with clock and fire
// front, tank/fuel/acres/medals, wind, radio subtitles, minimap, the cockpit
// six-pack panel, banners and the between-sortie debrief. All DOM/canvas.
import { LAKE, TOWN, STRIP, OBS } from './world.js';
import { CAST } from './sorties.js';

export function buildHud() {
  const el = (id) => document.getElementById(id);
  const mctx = el('minimap').getContext('2d');
  const dash = el('dash'), dctx = dash.getContext('2d');

  function dial(cx, cy, r, label) {
    const g = dctx;
    const grad = g.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
    grad.addColorStop(0, '#2a2f36'); grad.addColorStop(1, '#0c0f13');
    g.fillStyle = grad; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#7a6f60'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,240,210,0.55)'; g.font = '600 10px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText(label, cx, cy + r * 0.62);
  }
  function ticks(cx, cy, r, n, a0, a1) {
    dctx.strokeStyle = 'rgba(255,244,220,0.8)'; dctx.lineWidth = 1.6;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * (a1 - a0), L = i % 2 ? 5 : 9;
      dctx.beginPath(); dctx.moveTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
      dctx.lineTo(cx + Math.cos(a) * (r - 3 - L), cy + Math.sin(a) * (r - 3 - L)); dctx.stroke();
    }
  }
  function needle(cx, cy, len, a, color) {
    dctx.strokeStyle = color; dctx.lineWidth = 3.2; dctx.lineCap = 'round';
    dctx.shadowColor = color; dctx.shadowBlur = 6;
    dctx.beginPath(); dctx.moveTo(cx - Math.cos(a) * 8, cy - Math.sin(a) * 8); dctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); dctx.stroke();
    dctx.shadowBlur = 0;
    dctx.fillStyle = '#ddd'; dctx.beginPath(); dctx.arc(cx, cy, 4, 0, Math.PI * 2); dctx.fill();
  }
  function num(cx, cy, s, color) {
    dctx.fillStyle = color; dctx.font = 'bold 16px ui-monospace, Menlo, monospace'; dctx.textAlign = 'center'; dctx.fillText(s, cx, cy);
  }
  // The six-pack: airspeed, attitude, altimeter / turn, heading, vertical speed.
  function drawDash(st) {
    const W = dash.width, H = dash.height;
    dctx.clearRect(0, 0, W, H);
    const pg = dctx.createLinearGradient(0, 0, 0, H);
    pg.addColorStop(0, '#2b2620'); pg.addColorStop(1, '#14110e');
    dctx.fillStyle = pg;
    dctx.beginPath(); dctx.moveTo(0, H); dctx.lineTo(0, 34); dctx.quadraticCurveTo(W / 2, -6, W, 34); dctx.lineTo(W, H); dctx.fill();
    // Panel lamp glow.
    const lg = dctx.createRadialGradient(W / 2, 20, 10, W / 2, 40, W * 0.55);
    lg.addColorStop(0, 'rgba(255,190,110,0.16)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
    dctx.fillStyle = lg; dctx.fillRect(0, 0, W, H);
    const kt = st.speed * 1.944, ft = st.pos.y * 3.281, hdg = ((st.heading * 180 / Math.PI) % 360 + 360) % 360;
    const r = 50, y = 92, xs = [90, 210, 330, W - 330, W - 210, W - 90];
    // Airspeed.
    dial(xs[0], y, r, 'IAS KT'); ticks(xs[0], y, r, 16, -Math.PI * 1.25, Math.PI * 0.25);
    needle(xs[0], y, r - 12, -Math.PI * 1.25 + Math.min(1, kt / 200) * Math.PI * 1.5, '#ffb347'); num(xs[0], y + 22, Math.round(kt), '#ffd9a0');
    // Attitude: sky/ground ball tilted by roll and pitch.
    dctx.save(); dctx.beginPath(); dctx.arc(xs[1], y, r - 4, 0, Math.PI * 2); dctx.clip();
    dctx.translate(xs[1], y); dctx.rotate(-st.roll);
    const off = Math.max(-30, Math.min(30, st.pitch * 90));
    dctx.fillStyle = '#3d7fc4'; dctx.fillRect(-r, -r * 2 + off, r * 2, r * 2);
    dctx.fillStyle = '#8a5a2c'; dctx.fillRect(-r, off, r * 2, r * 2);
    dctx.strokeStyle = '#fff'; dctx.lineWidth = 2; dctx.beginPath(); dctx.moveTo(-r, off); dctx.lineTo(r, off); dctx.stroke();
    for (const p of [-15, 15]) { dctx.beginPath(); dctx.moveTo(-12, off + p); dctx.lineTo(12, off + p); dctx.stroke(); }
    dctx.restore();
    dctx.strokeStyle = '#ffd23e'; dctx.lineWidth = 3; dctx.beginPath(); dctx.moveTo(xs[1] - 26, y); dctx.lineTo(xs[1] - 8, y); dctx.lineTo(xs[1], y + 6); dctx.lineTo(xs[1] + 8, y); dctx.lineTo(xs[1] + 26, y); dctx.stroke();
    dctx.strokeStyle = '#7a6f60'; dctx.lineWidth = 3; dctx.beginPath(); dctx.arc(xs[1], y, r, 0, Math.PI * 2); dctx.stroke();
    // Altimeter: two hands.
    dial(xs[2], y, r, 'ALT FT'); ticks(xs[2], y, r, 10, -Math.PI / 2, Math.PI * 1.5);
    needle(xs[2], y, r - 24, -Math.PI / 2 + ((ft / 10000) % 1) * Math.PI * 2, '#9fd4ff');
    needle(xs[2], y, r - 12, -Math.PI / 2 + ((ft / 1000) % 1) * Math.PI * 2, '#ffffff'); num(xs[2], y + 22, Math.round(ft), '#cfe8ff');
    // Turn coordinator.
    dial(xs[3], y, r, 'TURN'); ticks(xs[3], y, r, 6, Math.PI * 0.85, Math.PI * 1.15);
    dctx.save(); dctx.translate(xs[3], y); dctx.rotate(st.roll * 0.8);
    dctx.strokeStyle = '#fff'; dctx.lineWidth = 3; dctx.beginPath(); dctx.moveTo(-30, 0); dctx.lineTo(30, 0); dctx.moveTo(0, 0); dctx.lineTo(0, -10); dctx.stroke(); dctx.restore();
    // Heading.
    dial(xs[4], y, r, 'HDG'); dctx.save(); dctx.translate(xs[4], y); dctx.rotate(-hdg * Math.PI / 180);
    dctx.fillStyle = '#fff'; dctx.font = 'bold 12px system-ui'; dctx.textAlign = 'center';
    ['N', 'E', 'S', 'W'].forEach((c, i) => { dctx.save(); dctx.rotate(i * Math.PI / 2); dctx.fillText(c, 0, -r + 18); dctx.restore(); });
    dctx.restore();
    dctx.strokeStyle = '#8affc1'; dctx.lineWidth = 3; dctx.beginPath(); dctx.moveTo(xs[4], y - r + 4); dctx.lineTo(xs[4], y - 6); dctx.stroke();
    num(xs[4], y + 22, String(Math.round(hdg)).padStart(3, '0'), '#c8ffe0');
    // Vertical speed.
    dial(xs[5], y, r, 'VS FPM'); ticks(xs[5], y, r, 12, Math.PI * 0.25, Math.PI * 1.75);
    const fpm = (st.vy || 0) * 196.85;
    needle(xs[5], y, r - 12, Math.PI + Math.max(-1, Math.min(1, fpm / 2000)) * Math.PI * 0.75, '#ffffff'); num(xs[5], y + 22, Math.round(fpm / 10) * 10, '#eee');
    // Centre stack: tank + fuel strips.
    const cx = W / 2;
    dctx.fillStyle = 'rgba(255,240,210,0.6)'; dctx.font = '600 10px system-ui'; dctx.textAlign = 'center';
    dctx.fillText(st.foam ? 'FOAM' : 'WATER', cx - 40, 48); dctx.fillText('FUEL', cx + 40, 48);
    for (const [x, v, c] of [[cx - 40, st.tank, st.foam ? '#ff6f8e' : '#7ec8ff'], [cx + 40, st.fuel, '#8affc1']]) {
      dctx.fillStyle = '#0c0f13'; dctx.fillRect(x - 12, 56, 24, 84);
      dctx.fillStyle = c; dctx.shadowColor = c; dctx.shadowBlur = 8; dctx.fillRect(x - 10, 58 + 80 * (1 - v / 100), 20, 80 * v / 100); dctx.shadowBlur = 0;
    }
    dctx.fillStyle = st.scooping ? '#7ec8ff' : 'rgba(126,200,255,0.18)';
    dctx.beginPath(); dctx.arc(cx, 150, 6, 0, Math.PI * 2); dctx.fill();
    dctx.fillStyle = 'rgba(255,240,210,0.6)'; dctx.fillText('SCOOP', cx, 168);
  }

  function drawMinimap(st, fire) {
    const W = 190, H = 190;
    mctx.clearRect(0, 0, W, H);
    mctx.fillStyle = 'rgba(14,20,14,0.82)'; mctx.fillRect(0, 0, W, H);
    // Terrain: forest green, the Corran Ridge band, the burnt ground behind it.
    const toMx = (x) => ((x + 1200) / 2400) * W;
    const rg = mctx.createLinearGradient(toMx(-760), 0, toMx(-280), 0);
    rg.addColorStop(0, 'rgba(120,96,60,0)'); rg.addColorStop(0.5, 'rgba(120,96,60,0.55)'); rg.addColorStop(1, 'rgba(120,96,60,0)');
    mctx.fillStyle = 'rgba(46,78,40,0.55)'; mctx.fillRect(0, 0, W, H);
    mctx.fillStyle = rg; mctx.fillRect(0, 0, W, H);
    mctx.fillStyle = 'rgba(20,14,10,0.6)'; mctx.fillRect(toMx(-640), ((-420 + 1200) / 2400) * H, toMx(-470) - toMx(-640), (1040 / 2400) * H);
    mctx.fillStyle = 'rgba(255,255,255,0.35)'; mctx.font = '8px system-ui'; mctx.fillText('CORRAN RIDGE', toMx(-700), 14);
    const toMap = (x, z) => [((x + 1200) / 2400) * W, ((z + 1200) / 2400) * H];
    let [lx, ly] = toMap(LAKE.x, LAKE.z);
    mctx.fillStyle = '#2e6f8e'; mctx.beginPath(); mctx.arc(lx, ly, (LAKE.r / 2400) * W, 0, Math.PI * 2); mctx.fill();
    for (const zn of fire.zones) {
      if (zn.life <= 0) continue;
      const [zx, zy] = toMap(zn.x, zn.z);
      mctx.fillStyle = zn.foam ? 'rgba(255,111,142,0.55)' : 'rgba(126,200,255,0.4)';
      mctx.beginPath(); mctx.arc(zx, zy, 2.5, 0, Math.PI * 2); mctx.fill();
    }
    for (const c of fire.cells) {
      if (!c.active || c.intensity < 0.05) continue;
      const [fx, fy] = toMap(c.x, c.z);
      mctx.fillStyle = c.kind === 'spot' ? '#ffe14a' : '#ff5a1a';
      mctx.globalAlpha = 0.45 + c.intensity * 0.55;
      mctx.beginPath(); mctx.arc(fx, fy, c.kind === 'spot' ? 3.5 : 3, 0, Math.PI * 2); mctx.fill();
    }
    mctx.globalAlpha = 1;
    let [tx, ty] = toMap(TOWN.x, TOWN.z);
    mctx.fillStyle = '#ffd23e'; mctx.fillRect(tx - 4, ty - 4, 8, 8);
    let [ox, oy] = toMap(OBS.x, OBS.z);
    mctx.fillStyle = '#f4f0e8'; mctx.beginPath(); mctx.arc(ox, oy, 4, Math.PI, 0); mctx.fill(); mctx.fillRect(ox - 4, oy, 8, 3);
    let [sx, sy] = toMap(STRIP.x, STRIP.z);
    mctx.fillStyle = '#e8dcc0'; mctx.fillRect(sx - 2, sy - 10, 4, 20);
    mctx.font = '9px system-ui'; mctx.fillStyle = 'rgba(255,255,255,0.7)';
    mctx.fillText('HALDEN', tx + 6, ty + 3); mctx.fillText('MERROW', lx - 18, ly + 3); mctx.fillText('OBS', ox + 6, oy + 2);
    const [px, py] = toMap(st.pos.x, st.pos.z);
    mctx.save(); mctx.translate(px, py); mctx.rotate(st.heading);
    mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(0, -7); mctx.lineTo(5, 6); mctx.lineTo(-5, 6); mctx.closePath(); mctx.fill();
    mctx.restore();
    mctx.strokeStyle = 'rgba(255,255,255,0.35)'; mctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  }

  const fmtClock = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const compass = (x, z) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((Math.atan2(x, -z) * 180 / Math.PI + 360) % 360) / 45) % 8];

  return {
    update(st, fire, mission, extra) {
      const kt = st.speed * 1.944, ft = st.pos.y * 3.281;
      const hdg = ((st.heading * 180 / Math.PI) % 360 + 360) % 360;
      el('hud-spd').textContent = String(Math.round(kt));
      el('hud-alt').textContent = String(Math.round(ft));
      el('hud-hdg').textContent = String(Math.round(hdg) || 360).padStart(3, '0');
      el('hud-tank-lbl').textContent = st.foam ? 'FOAM RETARDANT' : 'WATER TANK';
      el('hud-tank').style.width = st.tank + '%';
      el('hud-tank').style.background = st.foam ? '#ff6f8e' : '';
      el('hud-fuel').style.width = st.fuel + '%';
      el('hud-tank-num').textContent = Math.round(st.tank) + '%';
      el('hud-fuel-num').textContent = Math.round(st.fuel) + '%';
      const s = mission.sortie;
      el('hud-sortie').textContent = `SORTIE ${s.id}/5 · ${s.name}`;
      el('hud-goal').textContent = mission.phase === 'rtb' ? 'LINE HOLDS — RETURN TO CORRAN STRIP AND LAND' : s.goal;
      el('hud-clock').textContent = fmtClock(Math.max(0, mission.timeLeft));
      el('hud-clock').classList.toggle('urgent', mission.timeLeft < 90);
      const d = fire.frontDistance;
      const target = fire.protect === 'observatory' ? 'the Observatory' : 'Halden';
      el('hud-fire').style.width = Math.min(100, Math.max(0, (1 - d / 1000) * 100)) + '%';
      el('hud-fire-num').textContent = mission.phase === 'rtb' ? `CONTAINED · ${fire.burning} hot spots` : (d > 9000 ? '—' : `front ${Math.round(d)} m from ${target} · ${fire.burning} burning · ${fire.spots} spot`);
      el('hud-fire').classList.toggle('danger', d < 300);
      el('hud-score').textContent = Math.round(extra.acres) + ' ac saved';
      el('hud-medals').textContent = `MEDALS ${extra.medals}/12 · ✦ ${extra.credits}`;
      const w = fire.wind, wkt = Math.hypot(w.x, w.y) * 6;
      el('hud-wind').innerHTML = `WIND <b>${Math.round(wkt)} kt</b> → ${compass(w.x, w.y)} <span style="display:inline-block;transform:rotate(${Math.atan2(w.x, -w.y)}rad)">↑</span>`;
      el('hud-stall').style.display = st.stallWarn ? 'block' : 'none';
      el('hud-msg').textContent = st.message || '';
      el('hud-msg').style.opacity = st.messageTimer > 0 ? '1' : '0';
      if (extra.papi) {
        const whites = extra.papiWhites;
        let dots = ''; for (let k = 0; k < 4; k++) dots += `<i class="${k < whites ? 'w' : 'r'}"></i>`;
        el('hud-papi').innerHTML = 'PAPI ' + dots + ' &nbsp;' + extra.papi.toUpperCase();
      } else el('hud-papi').textContent = '';
      el('hud-papi').style.display = extra.papi ? 'block' : 'none';
      if (extra.radio) {
        el('radio').style.display = 'block';
        el('radio-who').textContent = CAST[extra.radio[1]];
        el('radio-say').textContent = extra.radio[2];
      } else el('radio').style.display = 'none';
      const cockpit = document.body.classList.contains('cockpit');
      dash.style.display = cockpit ? 'block' : 'none';
      if (cockpit) drawDash(st);
      drawMinimap(st, fire);
    },
    showBanner(title, sub, cls) {
      const b = el('banner');
      b.querySelector('h2').textContent = title;
      b.querySelector('p').textContent = sub;
      b.className = 'show ' + (cls || '');
    },
    hideBanner() { el('banner').className = ''; },
    showDebrief(html) { el('debrief-body').innerHTML = html; el('debrief').hidden = false; },
    hideDebrief() { el('debrief').hidden = true; },
  };
}

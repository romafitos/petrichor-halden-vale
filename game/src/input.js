// Keyboard + mouse input. Arrows/WASD fly, Shift/Ctrl throttle, Space drops
// water, C toggles cockpit/chase, P pauses, R restarts, M mutes.
export function bindInput(callbacks) {
  const keys = {};
  const input = { pitch: 0, roll: 0, rudder: 0, throttleDelta: 0, drop: false };
  let mouseDown = false;
  let dragX = 0; // last mousemove delta while dragging (not accumulated)

  function recompute() {
    input.pitch = 0; input.roll = 0; input.rudder = 0; input.throttleDelta = 0;
    if (keys['ArrowUp']) input.pitch += 1; // arcade: Up = climb
    if (keys['ArrowDown']) input.pitch -= 1;
    if (keys['ArrowLeft'] || keys['KeyA']) input.roll -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) input.roll += 1;
    if (keys['KeyQ']) input.rudder -= 1;
    if (keys['KeyE']) input.rudder += 1;
    if (keys['KeyW']) input.throttleDelta += 1;
    if (keys['KeyS']) input.throttleDelta -= 1;
    if (keys['ShiftLeft'] || keys['ShiftRight']) input.throttleDelta += 1;
    if (keys['ControlLeft'] || keys['ControlRight']) input.throttleDelta -= 1;
    // Mouse drag steers: horizontal drag = bank.
    if (mouseDown) {
      input.roll += Math.max(-1, Math.min(1, dragX * 0.06));
    }
    input.drop = !!keys['Space'];
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === 'KeyC') callbacks.toggleCamera();
    if (e.code === 'KeyP') callbacks.togglePause();
    if (e.code === 'KeyR') callbacks.restart();
    if (e.code === 'KeyM') callbacks.toggleMute();
    recompute();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; recompute(); });
  const canvas = document.getElementById('game');
  canvas.addEventListener('mousedown', (e) => { mouseDown = true; dragX = 0; });
  window.addEventListener('mouseup', () => { mouseDown = false; dragX = 0; recompute(); });
  window.addEventListener('mousemove', (e) => { if (mouseDown) { dragX = e.movementX; recompute(); } });
  window.addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; mouseDown = false; recompute(); });
  return { input, isDown: (code) => !!keys[code] };
}

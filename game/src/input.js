// Keyboard + mouse input. Keys are tracked as a set so chords work
// (collective while yawing while winching); the mouse aims the
// searchlight and clicks the HUD buttons.

export function makeInput(canvas, onButton) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 0.5, mouseY: 0.55,   // normalised aim for the searchlight
    mouseDown: false,
    wheelDelta: 0,
    pressed: new Set(),          // one-shot keys, drained each frame
  };

  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!keys.has(k)) input.pressed.add(k);
    keys.add(k);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) / r.width;
    input.mouseY = (e.clientY - r.top) / r.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    const r = canvas.getBoundingClientRect();
    onButton?.((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, true);
  });
  addEventListener('mouseup', () => { input.mouseDown = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.wheelDelta += e.deltaY < 0 ? 1 : -1;
  }, { passive: false });
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0], r = canvas.getBoundingClientRect();
    input.mouseX = (t.clientX - r.left) / r.width;
    input.mouseY = (t.clientY - r.top) / r.height;
    onButton?.(input.mouseX, input.mouseY, true);
  }, { passive: true });

  return input;
}

// Translate the raw key set into flight controls for this frame.
export function readControls(input) {
  const k = input.keys;
  const axis = (neg, pos) => (k.has(pos) ? 1 : 0) - (k.has(neg) ? 1 : 0);
  let collectiveDelta = axis('f', 'r') + axis('control', 'shift');
  if (input.wheelDelta !== 0) {
    collectiveDelta += Math.sign(input.wheelDelta) * 2.2;
    input.wheelDelta = 0;
  }
  return {
    pitch: axis('s', 'w') + axis('arrowdown', 'arrowup'),
    roll: axis('a', 'd') + axis('arrowleft', 'arrowright'),
    yaw: axis('q', 'e'),
    collectiveDelta: Math.max(-1.6, Math.min(1.6, collectiveDelta)),
    winchHeld: k.has(' '),
  };
}

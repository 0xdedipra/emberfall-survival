// input.js — keyboard and mouse, kept as plain state the rest of the game
// polls: held keys, keys pressed this frame, and the mouse in both screen
// and world coordinates (main.js keeps the world pair fresh via the camera).

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),       // edge-triggered: filled on keydown, cleared per frame
    mouse: { x: 0, y: 0, wx: 0, wy: 0, down: false, clicked: false, rightClicked: false },
    wheel: 0,
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) input.pressed.add(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.code));
  window.addEventListener('blur', () => { input.keys.clear(); input.mouse.down = false; });

  // Pointer events, not mouse events: one code path for mouse, pen and touch.
  const setPosition = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  };
  canvas.addEventListener('pointermove', setPosition);
  canvas.addEventListener('pointerdown', (event) => {
    setPosition(event);
    if (event.button === 0) { input.mouse.down = true; input.mouse.clicked = true; }
    if (event.button === 2) input.mouse.rightClicked = true;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    input.wheel += Math.sign(event.deltaY);
  }, { passive: true });

  /** Called by main.js at the end of every frame: edges last exactly one frame. */
  input.endFrame = () => {
    input.pressed.clear();
    input.mouse.clicked = false;
    input.mouse.rightClicked = false;
    input.wheel = 0;
  };
  return input;
}

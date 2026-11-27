// Keyboard + touch -> per-player intent objects (state.players[i].input) and game actions.
import type { Game } from './engine';

export interface InputController {
  /** Re-apply held keys to the (possibly new) simulation state. */
  sync(): void;
  /** On-screen buttons (touch devices). */
  pressSign(side: 0 | 1): void;
  setTouchFire(side: 0 | 1, down: boolean): void;
  /** Attach touch steering to the surface that contains the canvas. */
  attachTouch(surface: HTMLElement, canvas: HTMLCanvasElement): () => void;
  /** Remove all listeners. */
  dispose(): void;
}

export function createInput(game: Game): InputController {
  const cfg = game.cfg;
  const held = new Set<string>();
  const maps = [cfg.keys.p1, cfg.keys.p2];
  const prevent = new Set<string>([...Object.values(cfg.keys.p1), ...Object.values(cfg.keys.p2), ...cfg.keys.start]);
  const touchFire: [boolean, boolean] = [false, false];

  function sync() {
    const ps = game.state.players;
    maps.forEach((m, i) => {
      const inp = ps[i].input;
      inp.move = (held.has(m.down) ? 1 : 0) - (held.has(m.up) ? 1 : 0);
      inp.fire = held.has(m.fire) || touchFire[i];
    });
  }

  const offReset = game.onReset(sync);

  function onKeyDown(e: KeyboardEvent) {
    if (prevent.has(e.code)) e.preventDefault();
    game.gesture();
    if (e.repeat) return;
    held.add(e.code);
    if (game.mode === 'title') {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') game.moveMenuRow(-1);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') game.moveMenuRow(1);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.menuChoose(-1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') game.menuChoose(1);
    }
    if (cfg.keys.start.includes(e.code)) game.start();
    if (e.code === cfg.keys.back) game.back();
    if (e.code === cfg.keys.pause) game.togglePause();
    if (e.code === cfg.keys.mute) game.toggleMute();
    maps.forEach((m, i) => {
      if (e.code === m.sign) game.state.players[i].input.signToggle = true;
    });
    sync();
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    sync();
  }
  function onBlur() {
    held.clear();
    sync();
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function attachTouch(surface: HTMLElement, canvas: HTMLCanvasElement): () => void {
    // Touch steering: drag in a half of the screen to steer that side's paddle.
    const fieldY = (clientY: number) => {
      const r = canvas.getBoundingClientRect();
      return ((clientY - r.top) / r.height) * cfg.field.h;
    };
    const touchOwner = new Map<number, 0 | 1>();
    function touchSteer(t: Touch) {
      const r = canvas.getBoundingClientRect();
      const side: 0 | 1 = t.clientX < r.left + r.width / 2 ? 0 : 1;
      touchOwner.set(t.identifier, side);
      game.state.players[side].input.targetY = fieldY(t.clientY);
    }
    const onTouchStart = (e: TouchEvent) => {
      game.gesture();
      // Only steer (and block scrolling/zoom) during play; other screens rely on normal clicks.
      if (game.mode !== 'play') return;
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) touchSteer(t);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (game.mode !== 'play') return;
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) touchSteer(t);
    };
    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        const side = touchOwner.get(t.identifier);
        touchOwner.delete(t.identifier);
        if (side != null) game.state.players[side].input.targetY = null;
      }
    };
    const onPointerDown = () => game.gesture();
    surface.addEventListener('touchstart', onTouchStart, { passive: false });
    surface.addEventListener('touchmove', onTouchMove, { passive: false });
    surface.addEventListener('touchend', endTouch);
    surface.addEventListener('touchcancel', endTouch);
    surface.addEventListener('mousedown', onPointerDown);
    return () => {
      surface.removeEventListener('touchstart', onTouchStart);
      surface.removeEventListener('touchmove', onTouchMove);
      surface.removeEventListener('touchend', endTouch);
      surface.removeEventListener('touchcancel', endTouch);
      surface.removeEventListener('mousedown', onPointerDown);
    };
  }

  return {
    sync,
    pressSign(side) {
      game.gesture();
      game.state.players[side].input.signToggle = true;
    },
    setTouchFire(side, down) {
      if (down) game.gesture();
      touchFire[side] = down;
      sync();
    },
    attachTouch,
    dispose() {
      offReset();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}

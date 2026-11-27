// Glue between the framework-free game and the Vue UI: owns the Game, input and playfield, runs the
// frame loop, and mirrors the small `GameView` into a Vue reactive object once per frame.
import { reactive, type InjectionKey } from 'vue';
import { startDemo } from '../core/bots';
import { CONFIG, type ModeKey } from '../core/config';
import * as physics from '../core/physics';
import { Game, type GameView } from '../game/engine';
import { createInput, type InputController } from '../game/input';
import { createPlayfield } from '../render/playfield';

export interface GameController {
  game: Game;
  input: InputController;
  /** Reactive snapshot of the game for templates (updated once per animation frame). */
  view: GameView;
  /** Start rendering into `canvas` and listening for touch on `surface`. Returns a cleanup function. */
  mount(surface: HTMLElement, canvas: HTMLCanvasElement): () => void;
}

export const controllerKey: InjectionKey<GameController> = Symbol('game-controller');

declare global {
  interface Window {
    /** Dev-only debug handle for console tuning and browser tests. */
    __cp?: { game: Game; physics: typeof physics; cfg: typeof CONFIG };
  }
}

export function createController(): GameController {
  const game = new Game(CONFIG);
  const input = createInput(game);
  const view = reactive<GameView>({ ...game.view });

  function mount(surface: HTMLElement, canvas: HTMLCanvasElement): () => void {
    const playfield = createPlayfield(canvas, game.cfg);
    const offEvents = game.onEvent((e) => playfield.onEvent(e));
    const offTouch = input.attachTouch(surface, canvas);

    const stopLoop = game.run((dt, clock) => {
      playfield.draw(game, dt, clock);
      Object.assign(view, game.view); // reactive set only notifies when a value changed
    });

    // `#demo`, `#demo-attract`, `#demo-repel`, `#demo-advanced`: two bots play.
    let stopDemo: (() => void) | null = null;
    const demo = /^#demo(?:-(.+))?$/.exec(decodeURIComponent(location.hash));
    if (demo) {
      game.match.format = 3;
      const key = demo[1] as ModeKey | undefined;
      if (key && key in game.cfg.modes.defs) game.match.mode = key;
      game.startMatch();
      stopDemo = startDemo(game);
    }

    if (import.meta.env.DEV) window.__cp = { game, physics, cfg: game.cfg };

    return () => {
      stopDemo?.();
      stopLoop();
      offTouch();
      offEvents();
      input.dispose();
      if (import.meta.env.DEV) delete window.__cp;
    };
  }

  return { game, input, view, mount };
}

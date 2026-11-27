// Two simple bots. Open the game with `#demo` (or `#demo-attract`, `#demo-repel`, `#demo-advanced`)
// to watch them play; handy for tuning, balance checks and screenshots.
import type { Config } from './config';
import type { SimState } from './types';

/** What the bots need from the game shell. */
export interface BotHost {
  readonly cfg: Config;
  readonly mode: string;
  readonly state: SimState;
  start(): void;
}

export function startDemo(game: BotHost): () => void {
  const rnd = (() => {
    let s = 7;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  })();
  let idleSince: number | null = null;
  const timer = setInterval(() => {
    if (game.mode === 'roundover' || game.mode === 'over') {
      idleSince = idleSince ?? performance.now();
      if (performance.now() - idleSince > 2000) {
        idleSince = null;
        game.start();
      }
      return;
    }
    if (game.mode !== 'play') return;
    for (const p of game.state.players) {
      const inc = game.state.balls
        .filter((b) => (p.dir > 0 ? b.vx < 0 : b.vx > 0))
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      const target = inc
        ? inc.y + (rnd() - 0.5) * 28
        : (game.cfg.field.top + game.cfg.field.bottom) / 2 + Math.sin(game.state.time + p.id) * 80;
      const d = target - p.y;
      p.input.targetY = null;
      p.input.move = Math.abs(d) < 6 ? 0 : Math.sign(d) * (rnd() < 0.9 ? 1 : 0);
      if (!p.charging && p.energy >= 1 && rnd() < 0.05) {
        p.input.fire = true;
        if (rnd() < 0.5) p.input.signToggle = true;
        setTimeout(
          () => {
            p.input.fire = false;
          },
          100 + rnd() * 900,
        );
      }
    }
  }, 60);
  return () => clearInterval(timer);
}

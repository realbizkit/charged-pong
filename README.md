# Charged Pong

Retro 2D pong where both players shoot charged balls (+ or -) at each other. Balls attract or repel like electric charges, and every ball that reaches a back wall hurts that side by its absolute charge. Lower health at the end loses.

![Charged Pong gameplay](media/charged-pong-screenshot.png)

Full rules, physics model and tuning constants: [docs/charged-pong-design.md](docs/charged-pong-design.md).

## Run it

Requires Node 22+ and [pnpm](https://pnpm.io) (the version is pinned in `package.json`).

```sh
pnpm install
pnpm dev        # http://localhost:5173
```

Append `#demo` (or `#demo-attract`, `#demo-repel`, `#demo-advanced`) to the URL to watch two bots play.

## Controls

|                                         | P1    | P2        |
| --------------------------------------- | ----- | --------- |
| Move                                    | W / S | Up / Down |
| Flip charge sign (Advanced mode)        | A     | Right     |
| Fire (hold to charge, release to shoot) | D     | Left      |

Enter or tap starts and continues, P pauses, M mutes, Esc returns to the menu after a match. On touch devices, drag in your half of the screen to steer and use the on-screen buttons.

## Scripts

| Command          | What it does                    |
| ---------------- | ------------------------------- |
| `pnpm dev`       | Vite dev server                 |
| `pnpm build`     | Type-check and build to `dist/` |
| `pnpm preview`   | Serve the production build      |
| `pnpm typecheck` | `vue-tsc --noEmit`              |
| `pnpm lint`      | ESLint                          |
| `pnpm format`    | Prettier                        |
| `pnpm test`      | Vitest (physics invariants)     |

A browser smoke test that drives the real UI over the DevTools protocol lives in `scripts/smoke-test.cdp.js`. Run it against the dev server:

```sh
pnpm dev &
node scripts/smoke-test.cdp.js /tmp
```

## CI and deployment

`.github/workflows/ci.yml` runs typecheck, lint, tests and a production build on every push and pull request. Pushes to `master` also deploy `dist/` to GitHub Pages (one-time setup: repository Settings > Pages > Source: GitHub Actions). The build uses `BASE_PATH=/charged-pong/`; locally the base is `/`.

## Project layout

```
src/core/     framework-free simulation: config, types, physics, demo bots
src/game/     engine (loop, state machine, match), input, audio
src/render/   canvas playfield renderer
src/ui/       Vue components: title, HUD, overlays, touch controls
tests/        Vitest tests
docs/         design document
media/        screenshots
```

The original dependency-free prototype is available at the `prototype-v0.9` tag.

# Charged Pong - Design Doc (v0.9)

Retro 2D pong where both players shoot charged balls (+ or -) at each other. Balls attract or repel each other like charges. Damage to a side equals the absolute charge of every ball that reaches its back wall. Lower health at the end loses.

Prototype: `prototype/charged-pong/` (open `index.html`; `index.html#demo` runs two bots). All constants below live in `src/config.js`.

## 1. Core rules

- 2 sides, each with a paddle and a back wall behind it. Top/bottom walls reflect.
- Each side has health (default 100) and an **energy pool of 10 charge units**. The pool is shown as **paddle length**: full pool = full length, empty = one third length. A paddle at full pool glows slightly.
- A side fires a ball with its current sign (+/-; see game modes) and magnitude 1..4 (hold fire to ramp up, release to shoot). A shot costs its magnitude from the pool. Regeneration is slow (default 0.8 units/s, i.e. 12.5 s for a full refill).
- A paddle reflects any ball moving towards it. Charge and mass are preserved; speed gets a small gain; hit position adds spin, and a moving paddle adds or removes vertical momentum (`paddle.vyTransfer` of its own velocity). Paddles and walls carry no charge, so the paddle's sign never matters for a return. A shrunken paddle is a smaller target for returns, so shooting big trades defence for offence.
- **Every ball hurts whoever's wall it reaches**, regardless of who shot it (returned balls can hurt the shooter).
- **Game mode** (title screen) decides who may shoot which charge sign: *Attract* (P1 always +, P2 always -, locked), *Repel* (both players always shoot the same sign, locked; the sign is rolled randomly at the start of every round and announced on screen), *Advanced* (P1 starts +, P2 starts -, each can flip their own sign at any time; a flip costs 2 charge units from the pool and is refused if the pool is lower).
- Match format is chosen on the main screen: single match, or best of 3 / 5 / 7 rounds (first to ceil(N/2) round wins). Health, pools and balls reset every round. A drawn round (both reach 0 in the same instant) is replayed. There is no tie-break or sudden-death rule for now.
- A round ends when a side hits 0 health; the other side scores.

## 2. Charge physics model

Per pair of balls within `interactionRange`:

```
F = k * q1 * q2 / (d^2 + softening^2)
F > 0 -> repel (like charges)    F < 0 -> attract (opposite charges)
a_i = F / m_i  along the line between the balls (Newton's 3rd law, so heavier balls move less)
fresh ball: m = |q|          radius = baseRadius + radiusPerMass * m (capped)
```

Softening avoids singularities at tiny distance: for `d` well above `softening` the force is plain inverse-square, for `d` below it the force levels off at about `k*q1*q2/softening^2`. `maxAccel` and `maxSpeed` are extra safety caps; `minSpeed` is a total-speed floor so balls never freeze (it is deliberately low and direction-agnostic so it does not disturb orbits). Fixed timestep 1/240 s with symplectic (semi-implicit) Euler, which keeps tight orbits stable.

**Orbiting pairs:** with `softening` 6, `maxAccel` 12000 and unlimited range, two opposite charges with a small relative velocity form bound orbits (checked in simulation for q = 2 and 4, circular and eccentric, radii 16-50 px, stable over 8 s). Circular-orbit speed for a pair is about `sqrt(k*q*r / (2*(r^2+softening^2)))`, e.g. ~130 px/s at r = 30 for q = 2. In play, firing +, flipping, and firing - with similar paddle motion gives a bound pair. Opposite paddle motion gives a flyby instead. Distances are in logical pixels of the 640x360 field.

Ball-ball contact (`physics.collision`):
- `merge` (default): the two balls become one. **Mass is conserved (m = m1 + m2, i.e. the sum of the original absolute charges), momentum is conserved, and the resulting charge is the signed sum q1 + q2.** So +3 and -2 give a ball of mass 5 and charge +1; +2 and -2 give a neutral mass-4 ball that exerts no force and does no damage but still bounces off paddles and blocks.
- `bounce`: elastic collision. `none`: balls pass through each other.

Tunable constants (defaults):

| Group | Key | Default | Meaning |
|---|---|---|---|
| match | health / damageScale | 100 / 4 | damage = abs(q) * 4 per ball |
| match | formats / defaultFormat | 1,3,5,7 / 1 | single match or best-of-N |
| modes | list / default / defs | attract, repel, advanced / advanced | per-mode starting signs (`'random'` = shared random sign per round) and lock flag |
| physics | k | 520000 | Coulomb strength (v0.3: 2.5x stronger than before, scaled for the larger field) |
| physics | attractionGain / repulsionGain | 1 / 1 | extra multipliers by force sign, to tune attraction and repulsion separately |
| physics | softening / interactionRange / maxAccel | 6 / 800 / 12000 | px, px, px/s^2 (v0.7: stronger close range, unlimited range) |
| physics | timestep | 1/240 s | |
| physics | collision | merge | merge / bounce / none |
| shot | qMin / qMax / chargeTime | 1 / 4 / 1.0 s | hold fire to ramp charge |
| shot | speed / cooldown | 210 px/s / 0.25 s | |
| shot | paddleVyInfluence | 0.3 | share of paddle velocity added to a shot's vertical speed (halved in v0.9 because top speed doubled) |
| shot | energyMax / energyRegen | 10 / 0.8 per s | charge pool, shown as paddle length |
| shot | flipCost | 2 | charge units spent to flip sign (Advanced mode) |
| ball | massPerCharge / baseRadius / radiusPerMass / maxRadius | 1 / 1.65 / 0.6 / 7.5 | radii halved in v0.4 |
| ball | maxSpeed / minSpeed | 460 / 30 | speed cap and total-speed floor |
| field | w / h / top | 640 / 360 / 24 | logical resolution; HUD, menus and overlays are drawn on the same 640x360 grid with a 5x7 pixel font (text scale 1-6 per element) |
| paddle | w / h / minLengthFrac / spin / returnSpeedGain | 6 / 72 / 1/3 / 140 / 1.04 | min length is 1/3 of full; shrinking affects length only, not speed |
| paddle | startSpeed / topSpeed / accel | 75 / 760 / 1400 | elastic movement: a key press starts at 75 px/s, accelerates to the 760 px/s limit in about 0.5 s (a full-length sweep of the board takes about 0.56 s) |
| paddle | brake / reverseDecel | 14 / 3000 | release: exponential slow-down (speed halves every ~50 ms; roughly `speed/brake` px of coasting, about 54 px from top speed); pressing the opposite direction while moving brakes at 3000 px/s^2, then restarts at startSpeed |
| paddle | vyTransfer | 0.125 | share of paddle velocity added to a returned ball (halved in v0.9 because top speed doubled) |

Deliberately not modelled (decided for now): charge on walls/paddles, magnetic or drag forces. Possible later behind config: charge leakage over time, arena obstacles.

## 3. Damage

Damage to a side = sum of `|q| * damageScale` for each ball reaching its wall, whoever shot it. Charge sign is irrelevant for damage; it only matters for trajectories. A merge of opposite charges before the wall reduces the net charge (and so the damage), while the merged ball keeps its mass.

## 4. Controls

| | P1 | P2 |
|---|---|---|
| Move | W / S | Up / Down |
| Flip charge sign | A | Right |
| Fire (hold to charge, release to shoot) | D | Left |

Paddle movement is elastic: a tap nudges the paddle slowly, holding the key accelerates it up to the speed limit, and releasing slows it smoothly but quickly (see the `paddle` constants). Touch dragging follows the finger at the top speed.

Main screen: Up/Down (or W/S) move between the two rows (game mode, match format), Left/Right (or A/D) choose the option in the focused row (or just tap an option), Enter or tap starts. In locked modes the flip key and the touch `+/-` buttons are disabled/hidden. Between rounds Enter or tap continues. After a match Enter rematches, Esc returns to the menu. P pause, M mute. Touch: drag in your half of the screen to steer; on-screen `+/-` and `FIRE` buttons (shown on touch devices). Shot angle comes only from paddle motion at the moment of release; the horizontal start speed is fixed (`shot.speed`).

## 5. Look and sound

- 640x360 logical canvas scaled with nearest-neighbour; CRT scanline overlay and vignette via CSS.
- Near-black background, neon accents: + red, - cyan, P1 yellow, P2 green. Custom 5x7 bitmap font, drawn 1:1 on the board's pixel grid. Pixel-disc balls (size = mass, grey when neutral) with sign glyph, fading trails (no force-line overlay: the curved paths are the feedback), particle bursts, small screen shake on damage.
- Sound: WebAudio square/triangle beeps and noise bursts, no assets. Distinct sounds for fire (+ rises, - falls), sign flip, paddle hit, wall, merge, pool full, damage, round and game over.

## 6. Architecture (for tuning and extension)

`config.js` (all constants), `physics.js` (pure sim, emits events, no DOM), `render.js`, `audio.js`, `input.js`, `demo.js` (bots), `main.js` (loop and state machine). No dependencies, no build; works from `file://`.

## 7. Decisions so far (Andras)

- v0.9: paddle start speed halved (75), top speed doubled (760), accel doubled (1400) to keep the ramp time; shot and return paddle-velocity transfer halved so the maximum effect on ball angles is unchanged.

- v0.8: elastic paddle movement (start at 0.5x the old speed, accelerate to a top speed while held, quick smooth brake on release).

- v0.7: interaction tuned for orbiting pairs: softening 18 -> 6, maxAccel 3000 -> 12000, interaction range 280 -> 800 (effectively unlimited), timestep 1/120 -> 1/240; the horizontal-speed floor became a total-speed floor of 30.

- Neutral balls (opposite charges merging to zero net charge) stay on the field; they never vanish.
- No tie-break or sudden death for now; drawn rounds replay.
- Paddle shrinking only affects length (not speed). Flipping sign costs 2 charge units from the pool.
- Paddles and walls carry no charge for now; paddle sign has no importance.
- Force is purely electrostatic. The only extra: a moving paddle adds or removes vertical momentum on the ball it hits.
- Aiming: only paddle motion at release adds a vertical component to a shot; horizontal start speed is fixed.
- Repel mode: pure random shared sign per round.
- v0.5: HUD/menu high-res like the board (own 5x7 font at 1:1, smaller text); menu navigation Up/Down = row, Left/Right = choose; single Repel mode.
- v0.4: paddle length 72 with minimum 1/3 of full; ball radii halved; game modes Attract / Repel / Advanced.
- v0.3: logical resolution doubled (640x360); charge coupling 2.5x stronger; dotted attraction lines removed.
- Merge conserves mass (sum of |q|) and sums signed charge; no cancellation of mass.
- Every ball hurts every side.
- Hold-to-charge with a 10-unit pool, slow regen, paddle shrinks to 1/3 length as the pool drains and glows at full.
- Match format (single, best of 3/5/7) selectable on the main screen.

## 8. Open questions for Andras

1. Modes: single-player AI, online play, 2v2? Which platforms first (desktop browser, mobile, packaged app)?
2. Power-ups, arena obstacles, neutral/charged static particles in the field?
3. Visual/audio references: which retro era (Atari mono, arcade vector, Game Boy palette)? Music wanted or SFX only?
4. Damage scaling is linear in |q| now; superlinear would reward big shots.

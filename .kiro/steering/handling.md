# Kart handling

World is flat. Kart has position (x,z), heading h, velocity vector. Forward = (sin h, cos h). One unit is about 1 m. HUD speed = units/s x 4 as km/h. Tune only by editing these numbers and the matching constants in `src/constants.ts`.

| Parameter | Start | Meaning |
|---|---|---|
| Top speed | 30 u/s (120 km/h) | on road, no boost |
| Acceleration | 26 u/s^2, fading to 0 at top speed | gas |
| Brake | 40 u/s^2; reverse up to 8 u/s | brake while moving, then reverse |
| Coast drag | 0.35 per second | no gas |
| Turn rate | 1.9 rad/s at full steer | scaled by speed (0 below 1 u/s, full above 8), reduced 30% at top speed |
| Steer smoothing | 10 per second | steering eases to target |
| Side grip | 9/s road, 5/s grass, 1.6/s drifting | how fast sideways velocity dies |
| Off-road | top speed x 0.5, extra drag | road half-width 9, curb to 10.4 |
| Barrier | wall at 16 from centreline | pushes back, removes outward velocity, costs 25% speed |
| Boost | top speed x 1.38, acceleration x 2.2 | while boost timer runs |

## Per frame
1. Split velocity into forward and sideways parts.
2. Apply gas, brake, drag to the forward part, capped by current top speed.
3. Shrink the sideways part by the grip rate.
4. Turn heading by steer x turn rate (right steer DEcreases h).
5. Move, locate kart on track, apply barrier and pad rules.

## Drift and mini-turbo
- Start: drift button held, speed > 14 u/s, steering beyond 0.3. Kart hops and locks a drift direction.
- Turn amount while drifting = 0.85 x direction + 0.65 x steer (never reverses).
- Charge grows 1/s, 1.4/s when steering into the turn.
- Level 1: 0.8 s charge, blue, boost 0.7 s. Level 2: 1.7 s, orange, 1.2 s. Level 3: 2.6 s, purple, 1.8 s.
- Releasing the button, or dropping below 8 u/s, ends the drift and grants boost for the level reached.

## Hits
Spin-out lasts 0.9 to 1.1 s: controls off, speed drops to 35%, kart spins twice, then 1.4 s protection. Kart-to-kart contact pushes both apart and costs each 5% speed.

## Deviation: AI skill range
AI driver skill is narrowed to 0.92 to 0.96 (Rex 0.95, Mina 0.94, Bolt 0.96, Juno 0.93, Pip 0.92) instead of 0.90 to 0.97. The wider spread left the Spooky pack more than 8 s behind the leader in 6 of 10 runs, which broke FR-10.

# Hazards: design

- `src/hazards.ts`: pure `HazardSystem` (no Three.js). Preallocated pools of 4 ghosts, 4 orbs and 3 pumpkins, deterministic under a seed. `onEvent(kind, x, z, kartIndex)`.
- `src/hazards-view.ts`: three `InstancedMesh` objects (ghosts with vertex colours, orbs, pumpkins). Matrices are rewritten each frame from reused objects and `count` is the number of active entries, so nothing is allocated per frame.
- `src/race.ts`: `Race.hazards` is stepped after items. `begin(laps, hazardsOn)` sets `enabled` and resets. A hazard hit is forwarded as the `hit` race event, which drives the HIT! banner and sound.
- `src/main.ts`: builds the view per track, plays a `spook` sound for throws and launches near the player, and bursts sparks on smashes.
- All numbers are `HAZARD_*` in `src/constants.ts`.

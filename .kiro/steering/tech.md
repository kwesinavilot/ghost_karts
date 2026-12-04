# Tech

- TypeScript (strict), Vite, Three.js from npm. Static SPA, no backend, no downloaded assets.
- Deploy: Vercel with the Vite preset. Build `npm run build`, output `dist`, no env vars.

## Module layout (src/)
main (boot, renderer, resize, loop with delta cap 1/30 s); constants (all handling numbers); track/build; track/data (two tracks and theme colours); kart/model; kart/physics; kart/locate; ai; items; race; camera; fx; hud; input; audio; storage.

## Rules
- kart/physics, kart/locate, ai and track/data use no Three.js types so they are testable in Node.
- Allocate nothing per frame. Reuse vectors and particle buffers.
- One renderer, one scene per track, rebuilt on track change.
- Pixel ratio cap 2 on desktop, 1.5 on touch.
- Instanced meshes for trees, wall posts and pumpkins.
- All handling numbers live in `src/constants.ts`.
- Three r155+ lighting: tune light intensities by eye with the installed version.

## Commands
- `npm run typecheck`
- `npm test` (vitest, node environment, tests/unit)
- `npm run build` (tsc --noEmit && vite build)
- `npm run test:e2e` (Playwright, tests/e2e, uses `vite preview`; set PW_CHROMIUM_PATH to use a preinstalled Chromium)
- Pre-commit hook: `.githooks/pre-commit` (enable with `git config core.hooksPath .githooks`).

# Scene and loop: requirements

Boot the renderer, run the loop, handle resize and drive a placeholder cube on a ground plane.

- Renderer with pixel ratio cap 2 on desktop and 1.5 on touch.
- Loop with delta cap 1/30 s and no per-frame allocation.
- Resize handling for window and device pixel ratio.
- Ground plane with two-tone check texture, fog, placeholder cube driven by arrow keys or WASD.
- Related: FR-23 (Vercel Vite preset build).

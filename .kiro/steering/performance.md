# Performance budgets

- Gzipped bundle including Three.js under 250 KB.
- First race frame on a mid-range phone under 3 s.
- 60 fps on laptop, at least 30 fps on phone.
- Draw calls under 120. Triangles under 150,000.
- Memory growth over 10 races under 50 MB.
- No network requests after load except fonts.
- Delta time capped at 1/30 s. Pixel ratio cap 2 desktop, 1.5 touch.

## Fallback order if a phone misses 30 fps
1. Pixel ratio 1.
2. Shorter fog.
3. Halve trees.

Allocate nothing per frame. Use instancing for trees, wall posts and pumpkins.

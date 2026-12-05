# Track builder: design

track/data holds control points and theme colours (no three imports). track/build samples a centripetal Catmull-Rom curve into 480 equal arc length samples and builds ribbon meshes and instanced posts and trees. See .kiro/steering/track.md.

Spooky tracks (`def.spooky`) add instanced tombstones and pumpkin lanterns beside the road, a moon and stars, and purple fog. They share the same validation rules as the launch tracks.

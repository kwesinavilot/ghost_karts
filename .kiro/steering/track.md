# Tracks

## Data format
A track is a closed list of 2D control points. At load, build a centripetal Catmull-Rom curve through them, sampled at equal arc length into N = 480 samples (about 3 units apart). Per sample store position, forward direction, right vector (-forward.z, forward.x) and turn angle to next sample. Road mesh, curbs, walls, lap counting, AI line and minimap all derive from these arrays.

## Geometry
Road half-width 9. Ribbon meshes with vertex colours: road in two alternating shades every 10 samples, dashed centre line, red and white curbs from 9 to 10.4 alternating every 4 samples, wall posts at 16.5 every 8 samples (instanced).

## Locating a kart
Each kart keeps its last sample index and searches 10 behind to 30 ahead for the nearest sample. Crossing last to first adds a lap; reverse removes one. Progress = laps x 480 + index. Lateral offset = dot(position - sample, right vector).

## Validation rules
No two non-adjacent parts of the road come closer than 24 units, and no corner is tighter than 35 unit radius. Adjust control points until the validation test passes.

## Launch tracks
- Sunny Circuit (lap target 45 to 55 s, about 1,400 units): (0,0) (140,-20) (260,20) (330,120) (300,230) (200,280) (110,230) (40,300) (-60,310) (-150,250) (-170,140) (-110,60) (-50,20).
- Spooky Hollow (lap target 50 to 60 s, about 1,500 units): (0,0) (110,30) (200,-20) (290,40) (300,150) (220,200) (250,290) (160,340) (60,300) (10,210) (-70,250) (-170,200) (-190,100) (-120,40).

These lists are starting shapes and may be adjusted to pass validation.

## On the track
Start line is a checker strip at sample 0 with a simple arch. 4 boost pads per track (1.2 s boost, 4.4 trigger radius, 0.5 s cooldown per kart). 5 sets of 3 item boxes (offsets -5, 0, 5), respawn after 4 s. Trees 20 to 60 units from the road and at least 22 units from every sample. No real-time shadows; each kart has a blob under it.

## Final control points (adjusted to pass validation)
The starting shapes above failed the 35 radius rule (minimum radii were 21 and 15). The adjusted lists live in `src/track/data.ts` and pass with separation of at least 46 and radius of at least 41.
- Sunny Circuit (length about 1,358): (0,0) (140,-20) (261,19) (331,120) (300,230) (210,279) (125,258) (48,293) (-60,315) (-150,250) (-170,140) (-110,60) (-50,20).
- Spooky Hollow (length about 1,479): (-3,0) (107,31) (204,-20) (297,15) (300,143) (261,197) (259,310) (188,365) (74,306) (13,242) (-88,242) (-171,203) (-190,100) (-123,35).


## Spooky tracks (all pass the same validation)
- Haunted Harbor: (197,0) (195,86) (155,178) (55,219) (-46,183) (-117,134) (-200,88) (-242,0) (-214,-94) (-128,-147) (-46,-186) (53,-211) (155,-178) (191,-84).
- Pumpkin Patch Pass: (255,0) (193,76) (132,134) (50,179) (-55,196) (-156,159) (-239,94) (-266,0) (-228,-89) (-134,-136) (-43,-152) (49,-176) (172,-176) (272,-106).
- Crypt Canyon: (209,0) (210,85) (145,152) (49,181) (-49,180) (-158,167) (-231,93) (-220,0) (-170,-69) (-123,-130) (-56,-207) (62,-229) (152,-160) (179,-72).
- Moonlit Marsh: (234,0) (217,82) (174,170) (62,211) (-52,179) (-127,124) (-218,82) (-274,0) (-249,-94) (-151,-148) (-49,-168) (54,-185) (169,-166) (227,-86).

Spooky tracks run the hazards described in `.kiro/specs/hazards`. Night scenery adds dead trees, pumpkins and tombstones (all instanced).

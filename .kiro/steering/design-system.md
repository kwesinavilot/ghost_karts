# Design system

## Fonts
Bungee for numbers and banners. Space Grotesk for text. System fallbacks must keep the game usable offline. Fonts are the only network requests after load.

## HUD layout (DOM above canvas, safe-area insets, never covers road centre)
- Top left: rank "3 / 6", then "Lap 2 / 3", lap time and best lap.
- Top right: item slot (icon, spinning during roulette), minimap under it.
- Bottom right: speed in km/h.
- Bottom centre: drift meter, fills and changes colour with level (blue, orange, purple).
- Centre banners: countdown, GO, MINI-TURBO, WRONG WAY, HIT!, NEW BEST LAP.

## Colours
Page background #101830. Drift levels: blue, orange, purple. Boost pads yellow. Curbs red and white. Sunny theme: blue sky, bright grass. Spooky theme: night sky, purple fog and grass.

## Touch
Left/right bottom left; drift and item bottom right; small brake button. Every button is at least 64 px square, uses pointer events with capture so several can be held. Gas is automatic. Show a landscape hint in portrait. Block pull-to-refresh and double-tap zoom (`touch-action: none`, `overscroll-behavior: none`).

## Required sizes
All HUD elements visible at 360x640 and 1920x1080.

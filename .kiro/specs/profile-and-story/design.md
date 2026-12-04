# Profile and story: design

- `src/karts.ts`: kart data (pure). Stats come from `KART_STATS` in `src/constants.ts`.
- `src/story.ts`: chapters and goal rules (pure).
- `src/profile.ts`: `Profile`, `sanitizeName`, `selectKart`, `recordRace`, `normalizeProfile` (pure).
- `src/storage.ts`: `loadProfile` and `saveProfile`, key `ghostprix.profile`, version 1, wrapped in try/catch.
- `src/kart/physics.ts`: `step` takes optional `KartStats` (default is the neutral starter stats). `Race.setPlayer` applies name, colour and stats to the player kart only.
- `src/hud.ts`: name input, garage buttons, kart info line, story panel, HUD name, results notes.
- `src/main.ts`: owns the profile, applies it on each track load, records the result on the `results` event. Debug hook adds `profile` and `startStory()`.

Story races are those started with Play chapter. They use the chapter track and laps. Only they can clear a chapter.

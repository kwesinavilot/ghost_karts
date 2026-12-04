# Ghost Prix

A single-player cartoon kart racer for any modern browser, phones included. Race 5 AI karts (Rex, Mina, Bolt, Juno, Pip) over 3 laps on Sunny Circuit or Spooky Hollow. Everything is generated in code: models, textures and sounds.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Steer | Arrow keys or A / D | Left and right buttons |
| Gas | Up arrow or W | Automatic after GO |
| Brake / reverse | Down arrow or S | Brake button |
| Drift | Space or Shift | Drift button |
| Item | E, X, Enter or Ctrl | Item button |
| Reset to track | Hold R | none |
| Pause | Esc or P | Pause button |
| Mute | M | none |

Audio starts only after the first key press or tap.

## Develop

```
npm install
npm run dev          # local dev server
npm run typecheck
npm test             # vitest unit tests (node)
npm run build        # tsc --noEmit && vite build, output in dist/
npm run test:e2e     # Playwright, uses vite preview
```

Set `PW_CHROMIUM_PATH` to run the e2e tests with a preinstalled Chromium. Otherwise install the browser with `npx playwright install chromium`.

## Deploy to Vercel

1. Push the repository to GitHub, GitLab or Bitbucket.
2. In Vercel choose Add New Project and import the repository.
3. Keep the detected Vite preset. Build command `npm run build`, output directory `dist`. No environment variables are needed and no `vercel.json` is required.
4. Deploy. The site is fully static. The only network requests after load are the Google Fonts for Bungee and Space Grotesk, with system font fallbacks when offline.

## Budgets

Gzipped JS under 250 KB including Three.js, fewer than 120 draw calls and 150,000 triangles. If a phone averages under 30 fps during a race, the game steps down: pixel ratio 1, then shorter fog, then half the trees.

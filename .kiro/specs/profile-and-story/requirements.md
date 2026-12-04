# Profile and story: requirements

1. The player can enter a name. It is trimmed, limited to 12 characters of letters, digits, space, underscore and hyphen, and defaults to "Racer".
2. The name appears in the race HUD (top left) and in the results table instead of "You".
3. The garage has 5 original karts: Wisp (free starter), Gloam, Lantern, Banshee, Phantom. Only Wisp is unlocked at first. Locked karts cannot be selected and show how to unlock them.
4. Kart stats are multipliers (top speed, acceleration, turn, grip) in `src/constants.ts`. Wisp is all 1, so its handling equals the base numbers. No multiplier exceeds 1.1. AI karts always use the starter stats and their names and skills are unchanged.
5. The story has 4 chapters. Each has an intro, a track, a lap count, a finish goal and a kart reward. Clearing a chapter in a story race unlocks its reward and moves to the next chapter. Free play never changes story progress.
6. Menu shows the current chapter and a Play chapter button. Results show points and the chapter outcome or unlock notice.
7. Profile is saved under `ghostprix.profile` (versioned). Missing, blocked, corrupt or other version data gives a fresh profile and never throws.
8. Menu works at 360x640 and 1920x1080. Kart buttons are at least 64 px square and keyboard accessible.
9. No em dashes anywhere. All names and text are original.

// Story arc: a new ghost earns a place in the Ghost Prix. Pure data and rules, no Three.js.
import type { KartId } from './karts';
import type { TrackId } from './track/data';

export interface Goal {
  /** Finish this place or better. */
  place: number;
}

export interface Chapter {
  id: number;
  title: string;
  track: TrackId;
  laps: number;
  intro: string;
  goal: Goal;
  win: string;
  lose: string;
  reward: KartId;
}

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 1,
    title: 'A Ghost Is Born',
    track: 'sunny',
    laps: 2,
    intro: 'You wake up in a quiet attic with a wobbly Wisp and one wish: to race. Rex waves from the Sunny Circuit and says the Prix has no room for beginners. Prove him wrong.',
    goal: { place: 4 },
    win: 'Rex tips his hat. Mina slides you the keys to Gloam, a kart with a quicker start.',
    lose: 'Rex laughs, but Pip whispers that every ghost trips at first. Try again.',
    reward: 'gloam',
  },
  {
    id: 2,
    title: 'Moonlit Dues',
    track: 'spooky',
    laps: 2,
    intro: 'Night falls over Spooky Hollow. Bolt says the fog keeps the weak ones out. Mina offers you a deal: reach the podium and she will vouch for you.',
    goal: { place: 3 },
    win: 'You rise from the fog on the podium. Mina keeps her word and hands over Lantern, which grips the road like a cat.',
    lose: 'The fog swallowed your line. Mina says the Hollow will wait for you.',
    reward: 'lantern',
  },
  {
    id: 3,
    title: 'The Lantern Trial',
    track: 'sunny',
    laps: 3,
    intro: 'Juno runs the trial. Three laps of Sunny Circuit, no mistakes, and a podium finish. She grins and says nobody has passed it on a first try.',
    goal: { place: 3 },
    win: 'Juno hangs up her stopwatch and drops the Banshee keys in your hand. Fast, loud and a little rude.',
    lose: 'Juno shrugs and resets the clock. Again.',
    reward: 'banshee',
  },
  {
    id: 4,
    title: 'Midnight Final',
    track: 'spooky',
    laps: 3,
    intro: 'The last race of the season. Every rival lines up in Spooky Hollow, and the crowd of ghosts goes quiet. Only the winner earns the Phantom, the finest kart in the Prix.',
    goal: { place: 1 },
    win: 'The whole crowd howls your name. The Phantom is yours, and so is the Ghost Prix.',
    lose: 'Second place is not a win. Rex, Mina, Bolt, Juno and Pip are waiting for a rematch.',
    reward: 'phantom',
  },
];

export function goalMet(goal: Goal, rank: number, finished: boolean): boolean {
  return finished && rank <= goal.place;
}

export function goalText(goal: Goal): string {
  if (goal.place === 1) return 'Win the race';
  return `Finish in the top ${goal.place}`;
}

/** The chapter to play next, or null when the story is complete. */
export function currentChapter(cleared: number): Chapter | null {
  return cleared >= 0 && cleared < CHAPTERS.length ? CHAPTERS[cleared] : null;
}

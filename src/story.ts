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
  /** Kart earned by clearing the chapter (main story). */
  reward?: KartId;
  /** Badge earned by clearing the chapter (spooky story). */
  badge?: string;
}

/** The two story arcs. */
export type Arc = 'story' | 'spooky';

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

export const SPOOKY_CHAPTERS: readonly Chapter[] = [
  {
    id: 1,
    title: 'Dock After Dark',
    track: 'harbor',
    laps: 2,
    intro: 'A bell rings over Haunted Harbor and the gulls go silent. Pip dares you to cross the docks before the lantern ghosts notice. Finish in the top 4 and keep your kart dry.',
    goal: { place: 4 },
    win: 'You squeak past the last crate. Pip hands you the Harbor Lamp badge and a nervous grin.',
    lose: 'A ghost lobbed a barrel at your bumper and the dock swallowed you. Pip says the bell will ring again.',
    badge: 'Harbor Lamp',
  },
  {
    id: 2,
    title: 'Gourd Rush',
    track: 'patch',
    laps: 2,
    intro: 'The pumpkins in the Patch Pass have grown restless. Bolt says they roll when nobody is looking. Reach the podium and dodge anything orange.',
    goal: { place: 3 },
    win: 'Bolt cracks a pumpkin in half and pins a Gourd Crown badge to your door.',
    lose: 'A rolling gourd flattened your plans. Bolt cackles and tells you to try again.',
    badge: 'Gourd Crown',
  },
  {
    id: 3,
    title: 'Echoes in the Crypt',
    track: 'crypt',
    laps: 3,
    intro: 'Crypt Canyon is narrow and loud. Juno swears the walls whisper your name. Hold a podium place for three laps without rattling.',
    goal: { place: 3 },
    win: 'The echoes fade into applause. Juno gives you the Bone Whistle badge.',
    lose: 'The walls whispered louder than you could think. Juno resets the stopwatch.',
    badge: 'Bone Whistle',
  },
  {
    id: 4,
    title: 'Marsh Moon Finale',
    track: 'marsh',
    laps: 3,
    intro: 'Under a full moon, the whole pack gathers at Moonlit Marsh. Rex, Mina, Bolt, Juno and Pip all want the title. Win, and the swamp itself will bow.',
    goal: { place: 1 },
    win: 'The marsh lights flicker in unison. You are the Moon Champion, and the Moon Crown badge is yours.',
    lose: 'The moon watches you cross the line, but not first. The pack wants a rematch.',
    badge: 'Moon Crown',
  },
];

export function chaptersFor(arc: Arc): readonly Chapter[] {
  return arc === 'spooky' ? SPOOKY_CHAPTERS : CHAPTERS;
}

export function goalMet(goal: Goal, rank: number, finished: boolean): boolean {
  return finished && rank <= goal.place;
}

export function goalText(goal: Goal): string {
  if (goal.place === 1) return 'Win the race';
  return `Finish in the top ${goal.place}`;
}

/** The chapter to play next, or null when the story is complete. */
export function currentChapter(cleared: number, arc: Arc = 'story'): Chapter | null {
  const list = chaptersFor(arc);
  return cleared >= 0 && cleared < list.length ? list[cleared] : null;
}

import type { Point } from './sampling';

export interface TrackTheme {
  sky: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  grassA: string;
  grassB: string;
  roadA: number;
  roadB: number;
  ambient: number;
  ambientIntensity: number;
  sun: number;
  sunIntensity: number;
  night: boolean;
}

export interface PadDef {
  sample: number;
  offset: number;
}

export type TrackId = 'sunny' | 'spooky' | 'harbor' | 'patch' | 'crypt' | 'marsh';

/** Palette family, so the scene builder can pick props without checking ids. */
export type ThemeKind = 'sunny' | 'hollow' | 'harbor' | 'patch' | 'crypt' | 'marsh';

export interface TrackDef {
  id: TrackId;
  name: string;
  /** True for night tracks that run the ghost and pumpkin hazards by default. */
  spooky: boolean;
  /** Seed for scenery and hazard plans. */
  seed: number;
  kind: ThemeKind;
  points: Point[];
  theme: TrackTheme;
  pads: PadDef[];
  /** Sample index of each of the 5 item box sets (3 boxes each at offsets -5, 0, 5). */
  itemSets: number[];
  lapTarget: [number, number];
}

export const ITEM_OFFSETS = [-5, 0, 5] as const;

export const SUNNY: TrackDef = {
  id: 'sunny',
  name: 'Sunny Circuit',
  spooky: false,
  seed: 11,
  kind: 'sunny',
  points: [[0, 0], [140, -20], [261, 19], [331, 120], [300, 230], [210, 279], [125, 258], [48, 293], [-60, 315], [-150, 250], [-170, 140], [-110, 60], [-50, 20]],
  theme: {
    sky: 0x7ec8ff, fog: 0xbfe6ff, fogNear: 120, fogFar: 460,
    grassA: '#5fcf5a', grassB: '#4fbf4c', roadA: 0x6b6f78, roadB: 0x60646d,
    ambient: 0xffffff, ambientIntensity: 1.6, sun: 0xfff2d0, sunIntensity: 2.2, night: false,
  },
  pads: [{ sample: 60, offset: 0 }, { sample: 170, offset: -4 }, { sample: 300, offset: 4 }, { sample: 400, offset: 0 }],
  itemSets: [30, 120, 220, 330, 430],
  lapTarget: [45, 55],
};

export const SPOOKY: TrackDef = {
  id: 'spooky',
  name: 'Spooky Hollow',
  spooky: true,
  seed: 23,
  kind: 'hollow',
  points: [[-3, 0], [107, 31], [204, -20], [297, 15], [300, 143], [261, 197], [259, 310], [188, 365], [74, 306], [13, 242], [-88, 242], [-171, 203], [-190, 100], [-123, 35]],
  theme: {
    sky: 0x0b1030, fog: 0x2a1a4a, fogNear: 60, fogFar: 330,
    grassA: '#4a2f78', grassB: '#3e2764', roadA: 0x3c3a4a, roadB: 0x34323f,
    ambient: 0x8a7cc0, ambientIntensity: 1.1, sun: 0x9fb0ff, sunIntensity: 1.2, night: true,
  },
  pads: [{ sample: 60, offset: 0 }, { sample: 170, offset: -4 }, { sample: 300, offset: 4 }, { sample: 400, offset: 0 }],
  itemSets: [30, 120, 220, 330, 430],
  lapTarget: [50, 60],
};

export const HARBOR: TrackDef = {
  id: 'harbor',
  name: 'Haunted Harbor',
  spooky: true,
  seed: 31,
  kind: 'harbor',
  points: [[197, 0], [195, 86], [155, 178], [55, 219], [-46, 183], [-117, 134], [-200, 88], [-242, 0], [-214, -94], [-128, -147], [-46, -186], [53, -211], [155, -178], [191, -84]],
  theme: {
    sky: 0x0a1a2e, fog: 0x1d3a4a, fogNear: 60, fogFar: 340,
    grassA: '#1f5a5a', grassB: '#1a4c52', roadA: 0x3a424c, roadB: 0x323a44,
    ambient: 0x7ab0c8, ambientIntensity: 1.1, sun: 0x9fd0ff, sunIntensity: 1.2, night: true,
  },
  pads: [{ sample: 60, offset: 0 }, { sample: 170, offset: -4 }, { sample: 300, offset: 4 }, { sample: 400, offset: 0 }],
  itemSets: [30, 120, 220, 330, 430],
  lapTarget: [48, 58],
};

export const PATCH: TrackDef = {
  id: 'patch',
  name: 'Pumpkin Patch Pass',
  spooky: true,
  seed: 47,
  kind: 'patch',
  points: [[255, 0], [193, 76], [132, 134], [50, 179], [-55, 196], [-156, 159], [-239, 94], [-266, 0], [-228, -89], [-134, -136], [-43, -152], [49, -176], [172, -176], [272, -106]],
  theme: {
    sky: 0x1a0c1c, fog: 0x4a2a1a, fogNear: 60, fogFar: 330,
    grassA: '#5a4a1c', grassB: '#4c3e18', roadA: 0x4a3c3a, roadB: 0x40342f,
    ambient: 0xd0a070, ambientIntensity: 1.1, sun: 0xffb070, sunIntensity: 1.2, night: true,
  },
  pads: [{ sample: 60, offset: 0 }, { sample: 170, offset: -4 }, { sample: 300, offset: 4 }, { sample: 400, offset: 0 }],
  itemSets: [30, 120, 220, 330, 430],
  lapTarget: [50, 60],
};

export const CRYPT: TrackDef = {
  id: 'crypt',
  name: 'Crypt Canyon',
  spooky: true,
  seed: 59,
  kind: 'crypt',
  points: [[209, 0], [210, 85], [145, 152], [49, 181], [-49, 180], [-158, 167], [-231, 93], [-220, 0], [-170, -69], [-123, -130], [-56, -207], [62, -229], [152, -160], [179, -72]],
  theme: {
    sky: 0x06060e, fog: 0x14141f, fogNear: 50, fogFar: 300,
    grassA: '#2a2e3a', grassB: '#242833', roadA: 0x34343e, roadB: 0x2c2c36,
    ambient: 0x8090b8, ambientIntensity: 1.0, sun: 0xc0d0ff, sunIntensity: 1.1, night: true,
  },
  pads: [{ sample: 60, offset: 0 }, { sample: 170, offset: -4 }, { sample: 300, offset: 4 }, { sample: 400, offset: 0 }],
  itemSets: [30, 120, 220, 330, 430],
  lapTarget: [48, 58],
};

export const MARSH: TrackDef = {
  id: 'marsh',
  name: 'Moonlit Marsh',
  spooky: true,
  seed: 71,
  kind: 'marsh',
  points: [[234, 0], [217, 82], [174, 170], [62, 211], [-52, 179], [-127, 124], [-218, 82], [-274, 0], [-249, -94], [-151, -148], [-49, -168], [54, -185], [169, -166], [227, -86]],
  theme: {
    sky: 0x0c1a1a, fog: 0x1c3a30, fogNear: 55, fogFar: 320,
    grassA: '#2e5a3a', grassB: '#264c32', roadA: 0x3a443f, roadB: 0x323b36,
    ambient: 0x90c0a0, ambientIntensity: 1.1, sun: 0xb0ffd0, sunIntensity: 1.1, night: true,
  },
  pads: [{ sample: 60, offset: 0 }, { sample: 170, offset: -4 }, { sample: 300, offset: 4 }, { sample: 400, offset: 0 }],
  itemSets: [30, 120, 220, 330, 430],
  lapTarget: [48, 58],
};

export const TRACKS: TrackDef[] = [SUNNY, SPOOKY, HARBOR, PATCH, CRYPT, MARSH];

export function isTrackId(id: unknown): id is TrackId {
  return TRACKS.some((t) => t.id === id);
}

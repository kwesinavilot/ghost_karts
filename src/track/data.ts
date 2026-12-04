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

export interface TrackDef {
  id: 'sunny' | 'spooky';
  name: string;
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

export const TRACKS: TrackDef[] = [SUNNY, SPOOKY];

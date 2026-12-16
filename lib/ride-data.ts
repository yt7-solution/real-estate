export const CDN =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/';

export const IMG_AR = 2688 / 1520;
export const T_END = 10;

export const STILL_FILES = [
  'hf_20261213_152412_901ef06a-c597-4535-8085-8ac8a08beb68.png',
  'hf_20261213_152503_26bcfbd7-42a8-4f87-86dd-382db13582c7.png',
  'hf_20261213_152602_97a67783-cae7-4c36-b3ae-458e4c6949a0.png',
  'hf_20261213_152505_d2b56638-548d-4a55-8c4b-aac2d9bdf57e.png',
  'hf_20261213_155001_c4056915-14ea-4636-9e7e-05c4fbf296a9.png',
  'hf_20261213_152652_cbe78d90-364b-4c1e-869a-817819435823.png',
  'hf_20261213_152510_24a549a4-c8ef-4000-88b8-059e24f5d0ed.png',
] as const;

export const CLIP_FILES = [
  'hf_20261213_161927_b2a810dd-1463-4edd-bed7-b5499cc5327b.mp4',
  'hf_20261213_161930_d5746f74-e791-4735-910d-44fa2992512e.mp4',
  'hf_20261213_161933_f4aacb64-d042-490f-bf60-94f1864eed2a.mp4',
  'hf_20261213_161937_40a0f2b6-9401-430f-86c1-5dffd58d9c66.mp4',
  'hf_20261213_161940_0dd76633-2a94-49d9-abfc-fe0b5823d9f6.mp4',
] as const;

export function imgUrl(file: string): string {
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(
    CDN + file
  )}&w=2400&q=85`;
}

export function clipUrl(file: string): string {
  return CDN + file;
}

export type LayerKey = [number, number, number, number, number];

export const KEYS: LayerKey[][] = [
  [
    [0, 1, 1, 0, 0],
    [1.2, 1, 1.0, 0, 0],
    [1.8, 1, 1.38, 0, -0.19],
    [2.05, 0, 1.5, 0, -0.25],
  ],
  [
    [1.7, 0, 1.22, 0, 0.1],
    [2.05, 1, 1.1, 0, -0.02],
    [2.6, 1, 1.3, 0, -0.066],
    [3.2, 1, 1.8, 0, -0.4],
    [3.45, 0, 2.1, 0, -0.46],
  ],
  [
    [3.15, 0, 1.0, 0, 0],
    [3.45, 1, 1.03, 0, 0],
    [4.3, 1, 1.12, 0, 0],
    [4.68, 0, 1.45, 0, 0.22],
  ],
  [
    [4.45, 0, 1.4, 0, -0.2],
    [4.78, 1, 1.3, 0, -0.15],
    [5.9, 1, 1.04, 0, 0],
    [6.6, 1, 1.08, 0, 0],
    [7.0, 0, 1.12, 0, 0],
  ],
  [
    [6.45, 0, 1.06, 0, 0],
    [7.0, 1, 1.08, 0, 0],
    [8.0, 1, 1.14, 0, 0],
    [8.5, 0, 1.45, 0, 0.22],
  ],
  [
    [8.2, 0, 1.45, 0, -0.22],
    [8.55, 1, 1.25, 0, -0.12],
    [9.0, 1, 1.05, 0, 0],
    [9.3, 0, 1.06, 0, 0],
  ],
  [
    [9.0, 0, 1.1, 0, 0],
    [9.3, 1, 1.05, 0, 0],
    [10, 1, 1.0, 0, 0],
  ],
];

export const CLIP_SPANS: [number, number][] = [
  [1.2, 2.3],
  [2.45, 3.7],
  [4.3, 5.75],
  [6.45, 7.5],
  [8.0, 8.7],
];

export interface TagSpec {
  text: string;
  k: number;
  u: number;
  v: number;
  inTime: number;
  outTime: number;
}

export const TAGS: TagSpec[] = [
  { text: 'PRIVATE ARRIVAL', k: 1, u: 0.305, v: 0.7, inTime: 2.15, outTime: 2.62 },
  { text: '24/7 SKI VALET', k: 1, u: 0.74, v: 0.66, inTime: 2.25, outTime: 2.62 },
  { text: 'FIRESIDE BAR', k: 2, u: 0.14, v: 0.62, inTime: 3.72, outTime: 4.32 },
  { text: 'CONCIERGE', k: 2, u: 0.5, v: 0.62, inTime: 3.86, outTime: 4.32 },
  { text: "RESIDENTS' LOUNGE", k: 2, u: 0.85, v: 0.7, inTime: 4.0, outTime: 4.32 },
  { text: '32 · RESIDENCE', k: 3, u: 0.55, v: 0.42, inTime: 5.8, outTime: 6.45 },
  { text: 'PANORAMIC RESIDENCE', k: 4, u: 0.55, v: 0.4, inTime: 7.52, outTime: 8.0 },
  { text: 'INFINITY POOL', k: 5, u: 0.38, v: 0.8, inTime: 8.72, outTime: 9.02 },
  { text: 'PRIVATE DINING', k: 5, u: 0.84, v: 0.62, inTime: 8.8, outTime: 9.02 },
];

export const LEVEL_STEPS: [number, string][] = [
  [4.35, '01'],
  [4.6, '02'],
  [4.85, '03'],
  [5.0, '08'],
  [5.12, '14'],
  [5.24, '21'],
  [5.36, '27'],
  [5.46, '33'],
  [5.56, '34'],
  [5.66, '36'],
  [5.76, '32'],
];

export function clamp(v: number, lo = 0, hi = 1): number {
  return Math.max(lo, Math.min(hi, v));
}

export function ease(x: number): number {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export function evalLayer(
  keys: LayerKey[],
  t: number
): { op: number; sc: number; px: number; py: number } {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (t < first[0]) {
    return {
      op: first[0] === 0 ? first[1] : 0,
      sc: first[2],
      px: first[3],
      py: first[4],
    };
  }
  if (t > last[0]) {
    return {
      op: last[0] === T_END ? last[1] : 0,
      sc: last[2],
      px: last[3],
      py: last[4],
    };
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a[0] && t <= b[0]) {
      const span = b[0] - a[0];
      const u = span > 0 ? ease(clamp((t - a[0]) / span)) : 0;
      return {
        op: a[1] + (b[1] - a[1]) * u,
        sc: a[2] + (b[2] - a[2]) * u,
        px: a[3] + (b[3] - a[3]) * u,
        py: a[4] + (b[4] - a[4]) * u,
      };
    }
  }
  return { op: last[1], sc: last[2], px: last[3], py: last[4] };
}

export function computeFloorLabel(t: number): {
  smallText: string;
  bigOn: boolean;
  word: string;
  num: string | null;
} {
  const smallText = t < 8.1 ? 'VALLEY LEVEL' : 'SUMMIT LEVEL';
  const bigOn = t >= 1.7;
  if (t < 4.35) {
    return { smallText, bigOn, word: 'GROUND FLOOR', num: null };
  }
  if (t < 6.45) {
    let lv = '01';
    for (let i = 0; i < LEVEL_STEPS.length; i++) {
      if (t >= LEVEL_STEPS[i][0]) lv = LEVEL_STEPS[i][1];
    }
    return { smallText, bigOn, word: 'LEVEL', num: lv };
  }
  const n = Math.min(48, 32 + Math.floor((clamp((t - 6.45) / 1.05)) * 16));
  return {
    smallText,
    bigOn,
    word: 'LEVEL',
    num: String(n).padStart(2, '0'),
  };
}

export function computeRailLabel(t: number): { text: string; small: boolean } {
  if (t < 1.7) return { text: '01', small: false };
  if (t < 3.4) return { text: 'ARRIVAL', small: true };
  if (t < 4.35) return { text: 'LOUNGE', small: true };
  if (t < 5.6) return { text: 'FACADE', small: true };
  if (t < 6.9) return { text: 'RESIDENCE', small: true };
  if (t < 8.3) return { text: 'PANORAMIC', small: true };
  if (t < 9.25) return { text: 'ROOFTOP', small: true };
  return { text: '01', small: false };
}

export function computeTimelineLabel(t: number): { f: number; label: string } {
  const f = clamp((t - 5.6) / 3.65);
  const totalMin = 16 * 60 + Math.round(f * 270);
  const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  const phase = t < 7.0 ? 'GOLDEN HOUR' : t < 8.2 ? 'SUNSET' : 'DINING';
  return { f, label: `${hh}:${mm} · ${phase}` };
}

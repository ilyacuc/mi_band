import assert from 'node:assert/strict';

// Use the same italic, squared-off outlines as the date and small readouts.
const letterPaths = {
  A: 'M6 49 V17 L19 7 L32 17 V49 M6 30 H32',
  B: 'M6 7 V49 H24 Q32 49 32 41 V35 Q32 28 24 28 H6 M24 28 Q32 28 32 20 V15 Q32 7 24 7 H6',
  C: 'M32 7 H12 Q6 7 6 13 V43 Q6 49 12 49 H32',
  D: 'M6 7 H21 Q32 7 32 19 V37 Q32 49 21 49 H6 Z',
  E: 'M32 7 H6 V49 H32 M6 28 H28',
  F: 'M32 7 H6 V49 M6 28 H28',
  G: 'M32 7 H12 Q6 7 6 13 V43 Q6 49 12 49 H32 V28 H20',
  I: 'M9 7 H29 M19 7 V49 M9 49 H29',
  J: 'M11 7 H32 V43 Q32 49 26 49 H12 Q6 49 6 43 V36',
  K: 'M6 7 V49 M32 7 L6 30 L32 49',
  L: 'M6 7 V49 H32',
  M: 'M4 49 V7 L19 28 L34 7 V49',
  N: 'M6 49 V7 L32 49 V7',
  O: 'M12 7 H26 Q32 7 32 13 V43 Q32 49 26 49 H12 Q6 49 6 43 V13 Q6 7 12 7 Z',
  P: 'M6 49 V7 H26 Q32 7 32 13 V23 Q32 29 26 29 H6',
  R: 'M6 49 V7 H26 Q32 7 32 13 V23 Q32 29 26 29 H6 M20 29 L34 49',
  S: 'M32 7 H12 Q6 7 6 13 V21 Q6 28 13 28 H25 Q32 28 32 35 V43 Q32 49 26 49 H6',
  T: 'M4 7 H34 M19 7 V49',
  U: 'M6 7 V43 Q6 49 12 49 H26 Q32 49 32 43 V7',
  V: 'M6 7 L19 49 L32 7',
  Y: 'M6 7 L19 29 L32 7 M19 29 V49',
  a: 'M6 23 H26 Q32 23 32 29 V49 H12 Q6 49 6 43 V39 Q6 33 12 33 H32',
  c: 'M32 23 H12 Q6 23 6 29 V43 Q6 49 12 49 H32',
  k: 'M6 7 V49 M32 23 L6 38 L32 49',
  l: 'M15 7 V43 Q15 49 21 49 H29',
  '/': 'M8 49 L30 7',
  Б: 'M32 7 H6 V49 H24 Q32 49 32 41 V35 Q32 28 24 28 H6',
  Г: 'M32 7 H6 V49',
  Д: 'M3 52 V42 H7 L12 7 H27 V42 H33 V52 M7 42 H27',
  З: 'M6 7 H23 Q32 7 32 16 V21 Q32 28 23 28 H15 M23 28 Q32 28 32 35 V40 Q32 49 23 49 H6',
  И: 'M6 7 V49 L32 7 V49',
  Л: 'M4 49 Q10 49 11 39 L16 7 H32 V49',
  Н: 'M6 7 V49 M32 7 V49 M6 28 H32',
  П: 'M6 49 V7 H32 V49',
  У: 'M5 7 L20 34 M32 7 L16 49 H8',
  Ф: 'M19 7 V49 M19 15 H12 Q4 15 4 24 V32 Q4 41 12 41 H26 Q34 41 34 32 V24 Q34 15 26 15 Z',
  Ч: 'M6 7 V22 Q6 30 14 30 H32 M32 7 V49',
  Ш: 'M5 7 V49 H33 V7 M19 7 V49',
  Ю: 'M5 7 V49 M5 28 H15 M22 7 H28 Q34 7 34 13 V43 Q34 49 28 49 H22 Q16 49 16 43 V13 Q16 7 22 7 Z',
  Я: 'M32 49 V7 H13 Q6 7 6 14 V22 Q6 29 13 29 H32 M19 29 L5 49',
};

const cyrillicLookalikes = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', О: 'O', Р: 'P', С: 'C', Т: 'T' };

export function labelArt(name, width, baseline, height, color) {
  const sy = height / 50;
  const advance = 42;
  const units = 51 + (name.length - 1) * advance;
  const sx = Math.min(sy, (width - 2) / units);
  const left = (width - units * sx) / 2;
  const top = baseline - 53 * sy;
  return [...name].map((letter, index) => {
    const outline = letterPaths[cyrillicLookalikes[letter] ?? letter];
    assert(outline, `Missing outline for ${letter}`);
    return `<g transform="translate(${left + index * advance * sx} ${top}) scale(${sx} ${sy})"><path transform="matrix(1 0 -0.29 1 14 0)" d="${outline}" fill="none" stroke="${color}" stroke-width="7.5" stroke-linejoin="round" stroke-linecap="square"/></g>`;
  }).join('');
}

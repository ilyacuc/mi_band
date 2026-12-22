export const palette = {
  paper: '#fff5e5',
  ink: '#09143e',
  blue: '#1047f5',
  aqua: '#39cbdc',
  coral: '#ff434d',
  yellow: '#ffd51b',
  track: '#e8dece',
};

const { paper, ink, blue, aqua, coral, yellow, track } = palette;

export const rect = (x, y, width, height, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" ${extra}/>`;
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const circle = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;

// Upright, heavy numerals drawn on a common 44 × 60 grid.
const numerals = [
  'M14 0H30Q44 0 44 14V46Q44 60 30 60H14Q0 60 0 46V14Q0 0 14 0ZM15 15Q13 15 13 17V43Q13 45 15 45H29Q31 45 31 43V17Q31 15 29 15Z',
  'M17 0H30V60H17V20L5 29V11Z',
  'M0 16Q0 0 17 0H28Q44 0 44 16V23Q44 31 34 36L14 46H44V60H0V52Q0 43 10 37L28 26Q31 24 31 20V18Q31 15 28 15H16Q13 15 13 18H0Z',
  'M1 0H29Q43 0 43 13V20Q43 26 37 29Q44 32 44 40V46Q44 60 29 60H14Q0 60 0 46V43H13Q13 46 16 46H28Q31 46 31 43V39Q31 36 28 36H11V23H27Q30 23 30 20V17Q30 14 27 14H1Z',
  'M27 0H40V34H44V46H40V60H27V46H0V33ZM27 17L13 34H27Z',
  'M2 0H43V14H15V23H29Q44 23 44 38V45Q44 60 29 60H14Q0 60 0 46V43H13Q13 46 16 46H28Q31 46 31 43V39Q31 36 28 36H2Z',
  'M17 0H41V14H17Q13 14 13 19V23H30Q44 23 44 37V46Q44 60 30 60H14Q0 60 0 46V18Q0 0 17 0ZM16 36Q13 36 13 39V44Q13 47 16 47H28Q31 47 31 44V39Q31 36 28 36Z',
  'M0 0H44V13L21 60H6L29 14H0Z',
  'M14 0H30Q43 0 43 13V20Q43 26 38 29Q44 32 44 40V46Q44 60 30 60H14Q0 60 0 46V40Q0 32 6 29Q1 26 1 20V13Q1 0 14 0ZM16 13Q13 13 13 16V20Q13 23 16 23H28Q31 23 31 20V16Q31 13 28 13ZM16 36Q13 36 13 39V44Q13 47 16 47H28Q31 47 31 44V39Q31 36 28 36Z',
  'M14 0H30Q44 0 44 14V42Q44 60 27 60H3V46H27Q31 46 31 41V37H14Q0 37 0 23V14Q0 0 14 0ZM16 13Q13 13 13 16V21Q13 24 16 24H28Q31 24 31 21V16Q31 13 28 13Z',
];

export function digit(value, width, height, color = ink) {
  return `<g transform="translate(1 1) scale(${(width - 2) / 44} ${(height - 2) / 60})">${path(numerals[value], color, 'fill-rule="evenodd"')}</g>`;
}

const letters = {
  A: 'M1 17V6L5 1L9 6V17M1 11H9',
  B: 'M1 17V1H6L9 3V6L6 9H1M6 9L9 11V15L6 17H1',
  D: 'M1 1H5L9 5V13L5 17H1Z',
  E: 'M9 1H1V17H9M1 9H7',
  F: 'M9 1H1V17M1 9H7',
  H: 'M1 1V17M9 1V17M1 9H9',
  I: 'M5 1V17',
  M: 'M1 17V1L5 7L9 1V17',
  N: 'M1 17V1L9 17V1',
  O: 'M3 1H7L9 3V15L7 17H3L1 15V3Z',
  P: 'M1 17V1H7L9 3V7L7 9H1',
  R: 'M1 17V1H7L9 3V7L7 9H1M5 9L9 17',
  S: 'M9 1H3L1 3V7L3 9H7L9 11V15L7 17H1',
  T: 'M1 1H9M5 1V17',
  U: 'M1 1V14L4 17H6L9 14V1',
  W: 'M1 1V17L5 11L9 17V1',
};

export function label(text) {
  return text.split('').map((letter, index) =>
    `<g transform="translate(${2 + index * 21} 2) scale(1.3 .92)">${path(letters[letter], 'none', `stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"`)}</g>`).join('');
}

function sun() {
  return `<defs><clipPath id="disc"><circle cx="61" cy="50" r="48"/></clipPath></defs>
    <g clip-path="url(#disc)">${rect(12, 0, 98, 54, yellow)}
      ${rect(12, 57, 98, 6, coral)}${rect(12, 66, 98, 7, coral)}
      ${rect(12, 76, 98, 8, coral)}${rect(12, 87, 98, 12, coral)}
    </g>`;
}

function star(x, y, r, color) {
  return path(`M${x} ${y-r}l${r/4} ${r*3/4} ${r*3/4} ${r/4} -${r*3/4} ${r/4} -${r/4} ${r*3/4} -${r/4} -${r*3/4} -${r*3/4} -${r/4} ${r*3/4} -${r/4}Z`, color);
}

export const sky = {
  day: sun(),
  night: path('M76 4A43 43 0 1 0 101 74A41 41 0 0 1 76 4Z', ink)
    + star(85, 36, 11, yellow) + star(101, 15, 6, blue) + star(45, 54, 6, aqua),
};

function cloud(color, accent) {
  return path('M28 66A17 17 0 0 1 26 32A26 26 0 0 1 74 28A18 18 0 0 1 94 40A13 13 0 0 1 93 66Z', color)
    + rect(35, 54, 53, 4, accent);
}

const cover = rect(8, 0, 102, 100, paper);
const drops = path('M29 73H37L30 88H22ZM49 77H57L50 92H42ZM69 73H77L70 88H62ZM89 77H97L90 92H82Z', blue);

export const weatherArt = {
  clear: '',
  partly: `<g transform="translate(14 26) scale(.91)">${cloud(aqua, paper)}</g>`,
  cloudy: cover + `<g transform="translate(32 1) scale(.72)">${cloud(aqua, paper)}</g>`
    + `<g transform="translate(1 17)">${cloud(blue, aqua)}</g>`,
  rain: cover + cloud(aqua, paper) + drops,
  thunder: cover + cloud(ink, aqua)
    + path('M60 56H80L66 74H80L49 99L55 79H45Z', yellow) + path('M29 72H36L28 89H21ZM96 74H103L96 89H89Z', coral),
  snow: cover + cloud(blue, aqua) + star(26, 80, 8, aqua)
    + star(54, 89, 11, blue) + star(87, 80, 8, aqua),
  fog: cover + circle(59, 39, 28, yellow)
    + rect(20, 42, 84, 9, paper) + rect(12, 51, 84, 7, aqua)
    + rect(23, 63, 85, 7, blue) + rect(11, 75, 82, 7, aqua)
    + rect(32, 87, 51, 6, coral),
  missing: cover + rect(112, 16, 86, 38, paper)
    + rect(164, 34, 20, 5, ink) + rect(25, 50, 67, 6, track),
};

export const horizon = path('M0 20C24 -7 46 -5 72 20H0ZM117 20C140 -6 157 -3 181 20Z', blue)
  + path('M72 20H117C101 37 89 37 72 20ZM181 20H202V31C194 30 187 26 181 20Z', aqua);

export function secondsArt(active) {
  const colors = [ink, ink, ink, ink, blue, coral, yellow, aqua, aqua, blue, coral, yellow];
  return colors.map((color, index) => rect(index * 14 + 1, 1, 8, 8,
    index <= active ? color : 'none', `stroke="${index <= active ? color : ink}" stroke-width="1"`)).join('');
}

export function gaugeArt(lower, progress) {
  const colors = lower
    ? [...Array(13).fill(blue), ...Array(5).fill(aqua)]
    : [...Array(5).fill(coral), ...Array(5).fill(yellow), ...Array(4).fill(aqua), ...Array(4).fill(ink)];
  const lit = Math.round(progress * colors.length / 100);
  return colors.map((color, index) => {
    const angle = -62 + index * 124 / (colors.length - 1);
    const y = lower ? 71 : 13;
    return rect(89, y, 10.1, 8, index < lit ? color : track,
      `transform="rotate(${lower ? -angle : angle} 94 ${lower ? -12 : 104})"`);
  }).join('');
}

export const heart = path('M12 21L2 11C-4 4 5 -3 12 4C19 -3 28 4 22 11Z', coral);
export const footprints = `<g transform="rotate(22 18 15)">
  ${path('M4 13C4 0 14 0 14 10V15L4 19Z', blue)}${path('M5 21L14 17V23C14 31 5 31 5 24Z', yellow)}
  ${path('M23 18V11C23 1 33 0 34 10V18Z', coral)}${path('M23 20H34V25C33 33 23 33 23 25Z', aqua)}
</g>`;

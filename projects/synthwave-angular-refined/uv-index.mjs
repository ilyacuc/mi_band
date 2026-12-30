import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { labelArt } from './label-art.mjs';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');
const width = 60;
const height = 17;
const color = '#ff8dda';
const minimum = 3;
const maximum = 99;

export async function buildUvIndex(directory, sun) {
  const digits = await Promise.all(Array.from({ length: 10 }, async (_, digit) => {
    const source = path.join(directory, 'assets', 'svg', 'digits', 'temperature', `${digit}.svg`);
    const svg = await readFile(source, 'utf8');
    // The final group contains the ink without the glow or its viewport scaling.
    const inkGroup = svg.slice(svg.lastIndexOf('<g transform="translate('));
    const ink = /^[^>]+>([\s\S]+)<\/g><\/svg>\s*$/.exec(inkGroup);
    assert(ink, `Missing weather digit artwork in ${source}`);
    return ink[1].replaceAll('#10e5ff', color);
  }));
  const label = labelArt('UV', 29, 16, 15, color);
  const sprites = await Promise.all(Array.from({ length: maximum - minimum + 1 }, async (_, index) => {
    const value = minimum + index;
    const characters = String(value);
    const number = [...characters].map((digit, offset) =>
      `<g transform="translate(${33 + offset * 12.6} .1) scale(.3)">${digits[digit]}</g>`).join('');
    const left = (width - 33 - characters.length * 12.6) / 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <g transform="translate(${left} 0)">
        ${label}
        <path d="M28 7h.1 M27 12.4h.1" stroke="${color}" stroke-width="2.25" stroke-linecap="round"/>
        ${number}
      </g>
    </svg>`;
    return [`uv-${value}.png`, await sharp(Buffer.from(svg)).png().toBuffer()];
  }));
  return { x: sun.x + 60 - width / 2, y: sun.y + 10, minimum, maximum, sprites };
}

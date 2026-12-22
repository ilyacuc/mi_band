import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageProject } from '../../.toolkit/builder/package.ts';
import { renderPreviewPng } from '../../.toolkit/builder/render.ts';
import { DEFAULT_SIMULATION, WEATHER_CONDITIONS } from '../../.toolkit/core/index.ts';
import { digit, footprints, gaugeArt, heart, horizon, label, palette, rect, secondsArt, sky, weatherArt } from './art.mjs';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');
const project = path.dirname(fileURLToPath(import.meta.url));
const { sample, weatherVariants } = JSON.parse(await readFile(path.join(project, 'editor.json'), 'utf8'));
const width = 212;
const height = 520;
const { paper, ink, blue, aqua, coral } = palette;

async function sprite(name, width, height, art) {
  const relative = `assets/${name}.png`;
  const target = path.join(project, relative);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${art}</svg>`;
  await mkdir(path.dirname(target), { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(target);
  return relative;
}

const image = (id, asset, x, y, z, options = {}) => ({ id, type: 'image', asset, x, y, z, ...options });
const number = (id, source, digitSet, digits, x, y, z, options = {}) =>
  ({ id, type: 'number', source, digitSet, digits, x, y, z, align: 'left', ...options });
const list = (id, source, items, x, y, z, options = {}) =>
  ({ id, type: 'image-list', source, items, x, y, z, fallback: 'exact', ...options });

async function digitSet(name, width, height, color = ink) {
  const digits = await Promise.all(Array.from({ length: 10 }, (_, n) =>
    sprite(`digits/${name}/${n}`, width, height, digit(n, width, height, color))));
  // Position the minus sign against the following glyph for negative temperatures.
  const minus = await sprite(`digits/${name}/minus`, width, height, rect(
    Math.ceil(width * .53), Math.floor(height * .47), Math.floor(width * .40), Math.max(2, Math.floor(height * .13)), color,
  ));
  return { digits, minus };
}

async function clock(set, x, y, cellWidth, cellHeight, colonWidth, color) {
  const dot = Math.ceil(colonWidth * .84);
  const colon = await sprite(`${set}-colon`, colonWidth, cellHeight,
    rect(1, Math.round(cellHeight * .20), dot, dot, color)
    + rect(1, Math.round(cellHeight * .62), dot, dot, color));
  return [
    number('hours', 'hour', set, 2, x, y, 10, { leadingZero: true }),
    image('colon', colon, x + cellWidth * 2 + 1, y, 10),
    number('minutes', 'minute', set, 2, x + cellWidth * 2 + colonWidth + 2, y, 10, { leadingZero: true }),
  ];
}

async function gauge(id, source, lower) {
  const frames = await Promise.all(Array.from({ length: 19 }, (_, index) =>
    sprite(`gauges/${id}/${index}`, 188, 92, gaugeArt(lower, index * 100 / 18))));
  const items = Array.from({ length: 101 }, (_, value) => ({ value, asset: frames[Math.round(value * 18 / 100)] }));
  return list(id, source, items, 12, lower ? 428 : 0, 1, { allowOverlap: true });
}

async function weather() {
  const hourFrames = Object.fromEntries(await Promise.all(Object.entries(sky).map(async ([name, art]) =>
    [name, await sprite(`weather/${name}`, 202, 100, art)])));
  const skyItems = Array.from({ length: 24 }, (_, value) =>
    ({ value, asset: hourFrames[value >= 6 && value < 20 ? 'day' : 'night'] }));

  const groups = {
    clear: [0],
    partly: [1],
    cloudy: [2],
    rain: [3, 7, 8, 9, 21, 22, 301],
    thunder: [4, 5, 10, 11, 12, 23, 24, 25],
    snow: [6, 13, 14, 15, 16, 17, 19, 26, 27, 28, 33],
    fog: [18, 20, 29, 30, 31, 32, 49, 53, 54, 55, 56, 57, 58],
  };
  const namesByCode = new Map(Object.entries(groups).flatMap(([name, values]) => values.map((value) => [value, name])));
  const weatherFrames = Object.fromEntries(await Promise.all(Object.entries(weatherArt).map(async ([name, art]) =>
    [name, await sprite(`weather/${name}`, 202, 100, art)])));
  const codes = [...new Set([...Object.keys(WEATHER_CONDITIONS).map(Number), 34, 50, 59, 302])].sort((a, b) => a - b);
  const weatherItems = codes.map((value) => ({ value, asset: weatherFrames[namesByCode.get(value) ?? 'missing'] }));
  return [
    list('weather-sky', 'hour', skyItems, 5, 78, 3, { allowOverlap: true }),
    list('weather', 'weatherCondition', weatherItems, 5, 78, 5, { allowOverlap: true }),
  ];
}

async function sequencer() {
  const frames = await Promise.all(Array.from({ length: 12 }, (_, index) =>
    sprite(`seconds/${index}`, 164, 10, secondsArt(index))));
  // Write an explicit entry for each second so native selection is exact.
  const items = Array.from({ length: 60 }, (_, value) => ({ value, asset: frames[Math.floor(value / 5)] }));
  return list('seconds', 'second', items, 24, 287, 11);
}

async function generate() {
  const dim = '#7883a2';
  const sets = [
    ['time', 44, 58], ['temperature', 29, 36], ['battery', 14, 16],
    ['date', 13, 20], ['pulse', 20, 24], ['steps', 29, 35], ['aod', 30, 40, dim],
  ];
  const digitSets = Object.fromEntries(await Promise.all(sets.map(async ([name, width, height, color]) =>
    [name, await digitSet(name, width, height, color)])));
  const background = await sprite('background', width, height, rect(0, 0, width, height, '#000')
    + rect(5, 5, 202, 510, paper, 'rx="101"')
    + rect(106, 136, 101, 8, aqua) + rect(102, 147, 105, 8, blue) + rect(96, 158, 111, 8, coral));
  const percent = await sprite('percent', 15, 16,
    `<g fill="none" stroke="${ink}" stroke-width="2.1"><circle cx="4.3" cy="5.3" r="2.1"/>
      <path d="M4.2 14.6L11.8 2.4"/><circle cx="11.5" cy="11.7" r="2.1"/></g>`);
  const degree = await sprite('degree', 15, 36,
    `<circle cx="7.5" cy="8" r="5.1" fill="none" stroke="${ink}" stroke-width="3.5"/>`);
  const weekdayItems = await Promise.all(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(async (day, value) =>
    ({ value, asset: await sprite(`weekdays/${day}`, 58, 21, label(day)) })));
  const widgets = [
    image('background', background, 0, 0, 0, { allowOverlap: true }),
    await gauge('battery-arc', 'battery', false),
    number('battery', 'battery', 'battery', 3, 98, 45, 2, { align: 'center', unitAsset: percent }),
    ...await weather(),
    number('temperature', 'temperatureC', 'temperature', 2, 185, 97, 4, {
      align: 'right', unitAsset: degree, allowOverlap: true,
    }),
    image('horizon', await sprite('horizon', 202, 34, horizon), 5, 171, 6, { allowOverlap: true }),
    ...await clock('time', 13, 214, 44, 58, 11, ink),
    await sequencer(),
    number('day', 'day', 'date', 2, 27, 312, 12, { leadingZero: true, spacing: 3 }),
    image('date-dot', await sprite('date-dot', 7, 20, rect(1, 15, 5, 5, ink)), 63, 312, 12),
    number('month', 'month', 'date', 2, 76, 312, 12, { leadingZero: true, spacing: 3 }),
    list('weekday', 'weekday', weekdayItems, 126, 312, 12),
    image('heart', await sprite('heart', 24, 22, heart), 42, 359, 13),
    number('pulse', 'heartRate', 'pulse', 3, 127, 357, 13, { align: 'right' }),
    image('bpm', await sprite('bpm', 56, 24, `<g transform="translate(0 3) scale(.93)">${label('BPM')}</g>`), 132, 357, 13),
    number('steps', 'steps', 'steps', 6, 106, 395, 14, { align: 'center', spacing: 1 }),
    image('footprints', await sprite('footprints', 38, 35, footprints), 87, 438, 14),
    await gauge('steps-arc', 'stepProgress', true),
  ];
  const layout = {
    formatVersion: 1,
    canvas: { width, height, clip: 'pill' },
    assets: { digitSets },
    normal: { background: paper, widgets },
    aod: { enabled: true, background: '#000000', widgets: await clock('aod', 41, 222, 30, 40, 8, dim) },
  };
  await writeFile(path.join(project, 'layout.json'), `${JSON.stringify(layout, null, 2)}\n`);
}

// The shared packager recreates this directory on each build.
const buildDirectory = path.join(await realpath(project), 'build');
const realBuildDirectory = await realpath(buildDirectory).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return buildDirectory;
});
if (realBuildDirectory !== buildDirectory) throw new Error('Unexpected build directory location');

if (process.argv.includes('--generate')) await generate();
const build = await packageProject(project);
const { normal, aod } = build.project.layout;
const simulation = { ...DEFAULT_SIMULATION, ...sample };
const dist = path.join(project, 'dist');

await renderPreviewPng(build.project, normal, build.normalAssets, path.join(dist, 'preview.png'), simulation);
await renderPreviewPng(build.project, aod, build.aodAssets, path.join(dist, 'preview-aod.png'), simulation);
const scenes = [
  ...weatherVariants,
  { code: 0, temp: 19, dateTime: '2026-12-17T22:24:34' },
  { code: 1, temp: 17, dateTime: '2026-12-17T22:24:34' },
];
const previews = await Promise.all(scenes.map(async ({ code, temp, dateTime }, index) => {
  const input = path.join(build.buildDirectory, `weather-${index}.png`);
  await renderPreviewPng(build.project, normal, build.normalAssets, input, {
    ...simulation, weatherCondition: code, temperatureC: temp, dateTime: dateTime ?? simulation.dateTime,
  });
  return { input, left: 18 + index % 5 * (width + 18), top: 18 + Math.floor(index / 5) * (height + 18) };
}));
await sharp({ create: { width: 5 * (width + 18) + 18, height: 2 * (height + 18) + 18, channels: 3, background: '#14151b' } })
  .composite(previews).png().toFile(path.join(dist, 'preview-weather.png'));

console.log(`Built ${build.binPath} (${build.bytes} bytes).`);
console.log(`Validation: ${build.report.valid ? 'passed' : 'failed'}, ${build.report.issues.length} issues.`);

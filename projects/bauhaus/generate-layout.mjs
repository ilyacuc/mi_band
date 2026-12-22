// Adapt the source artwork and placements for the native Band 10 compiler.
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { WEATHER_CONDITIONS } from '../../.toolkit/core/index.ts';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');
const project = new URL('./', import.meta.url);
const { canvas, palette, placements: p } = JSON.parse(await readFile(new URL('assets/layout.json', project), 'utf8'));
const { width, height } = canvas;
const png = (key) => `assets/png/${key}.png`;
const sprite = (key) => sharp(fileURLToPath(new URL(png(key), project))).ensureAlpha();
const digits = Array.from({ length: 10 }, (_, n) => n);

async function save(key, image) {
  const relative = `assets/runtime/${key}.png`;
  const target = new URL(relative, project);
  await mkdir(new URL('./', target), { recursive: true });
  await writeFile(target, await image.png().toBuffer());
  return relative;
}

function blank(width, height) {
  return sharp({ create: { width, height, channels: 4, background: '#00000000' } });
}

function backdrop({ x, y, width, height }) {
  return sprite('layers/background').extract({ left: x, top: y, width, height });
}

function image(id, asset, { x, y }, z, options = {}) {
  return { id, type: 'image', asset, x, y, z, ...options };
}

function number(id, source, digitSet, digits, { x, y }, z, options = {}) {
  return { id, type: 'number', source, digitSet, digits, x, y, z, align: 'left', leadingZero: false, ...options };
}

function list(id, source, items, { x, y }, z, options = {}) {
  return { id, type: 'image-list', source, items, x, y, z, fallback: 'floor', ...options };
}

function clock(prefix, digitSet, colon, [h1, h2, m1, m2], colonX, y) {
  const part = (id, source, x) => number(`${prefix}-${id}`, source, digitSet, 1, { x, y }, 10, { leadingZero: true });
  return [
    part('hour-tens', 'hourHigh', h1),
    part('hour-ones', 'hourLow', h2),
    image(`${prefix}-colon`, colon, { x: colonX, y }, 10),
    part('minute-tens', 'minuteHigh', m1),
    part('minute-ones', 'minuteLow', m2),
  ];
}

const weatherGroups = {
  clear: [0],
  partly_cloudy_day: [1],
  overcast: [2],
  rain: [3, 8, 21, 301],
  thunderstorm: [4, 10, 11, 12, 23, 24, 25],
  hail: [5],
  sleet: [6, 19],
  drizzle: [7],
  heavy_rain: [9, 22],
  snow: [13, 14, 15, 16, 17, 26, 27, 28, 33],
  fog: [18, 30, 32, 49, 53, 54, 55, 56, 57, 58],
  wind: [20, 29, 31],
};
const sceneByCode = new Map(Object.entries(weatherGroups).flatMap(([name, codes]) => codes.map((code) => [code, name])));
const weatherCodes = [...new Set(Object.keys(WEATHER_CONDITIONS).map(Number)
  .flatMap((code) => [code, code + 1]))].sort((a, b) => a - b);

// Store only the start of each range. The band selects the last matching threshold.
function weatherItems(assetFor) {
  const items = [];
  for (const value of weatherCodes) {
    const asset = assetFor(sceneByCode.get(value) ?? 'unknown');
    if (asset !== items.at(-1)?.asset) items.push({ value, asset });
  }
  return items;
}

async function weatherWidgets() {
  const box = p.weather;
  const clear = await save('weather/clear-mask', blank(box.width, box.height));
  const names = [...Object.keys(weatherGroups).filter((name) => name !== 'clear'), 'unknown'];
  const sky = await backdrop(box).png().toBuffer();
  const scenes = new Map(await Promise.all(names.map(async (name) => {
    const input = await sprite(`weather/${name}`).png().toBuffer();
    return [name, await save(`weather/${name}`, sharp(sky).composite([{ input }]))];
  })));
  scenes.set('clear', clear);

  // The clear scene follows local time. Any other condition paints over it.
  const dayNight = list('clear-weather', 'hour', [
    { value: 0, asset: png('weather/clear_night') },
    { value: 6, asset: png('weather/clear_day') },
    { value: 20, asset: png('weather/clear_night') },
  ], box, 1, { allowOverlap: true });
  const scene = list('weather', 'weatherCondition', weatherItems((name) => scenes.get(name)), box, 2, { allowOverlap: true });

  const { glyphWidth, glyphHeight, rightX, y } = p.temperature;
  const temperature = number('temperature', 'temperatureC', 'temperature', 2, { x: rightX - glyphWidth, y }, 5, {
    align: 'right', unitAsset: png('temperature/degree'),
  });
  const maskBox = { x: rightX - 4 * glyphWidth, y, width: 4 * glyphWidth, height: glyphHeight };
  const visible = await save('temperature/visible', blank(maskBox.width, maskBox.height));
  const dash = await sprite('temperature/minus').png().toBuffer();
  const missing = await save('temperature/missing', backdrop(maskBox).composite([{ input: dash, left: 3 * glyphWidth, top: 0 }]));
  const mask = list('temperature-missing', 'weatherCondition',
    weatherItems((name) => name === 'unknown' ? missing : visible), maskBox, 6, { allowOverlap: true });
  return { dayNight, scene, temperature, mask };
}

const digitSets = Object.fromEntries(['time', 'battery', 'temperature', 'metrics', 'date'].map((name) => [name, {
  digits: digits.map((n) => png(`${name}/${n}`)),
  minus: png(`${name}/minus`),
}]));
// The unsigned clock fields never display a minus, but the native glyph list requires a slot.
digitSets.time.minus = await save('time/minus', blank(p.time.glyphWidth, p.time.glyphHeight));

// Trim one pixel of side bearing to fit six steps digits next to the walking icon.
const stepGlyphs = [...digits, 'minus'];
const stepAssets = await Promise.all(stepGlyphs.map((character) => save(`steps/${character}`, sprite(`metrics/${character}`).extract({
  left: 1, top: 0, width: p.stepValue.glyphWidth - 2, height: p.stepValue.glyphHeight,
}))));
digitSets.steps = { digits: stepAssets.slice(0, 10), minus: stepAssets[10] };

const aodWidth = 30;
const aodHeight = 53;
const aodNames = [...digits, 'minus', 'colon'];
const aodAssets = await Promise.all(aodNames.map(async (character) => {
  const glyphWidth = character === 'colon' ? 10 : aodWidth;
  const input = character === 'minus' ? blank(p.time.glyphWidth, p.time.glyphHeight) : sprite(`time/${character}`);
  const alpha = await input.resize(glyphWidth, aodHeight, { fit: 'fill' }).extractChannel('alpha').raw().toBuffer();
  return save(`aod/${character}`, sharp({ create: { width: glyphWidth, height: aodHeight, channels: 3, background: '#666666' } })
    .joinChannel(alpha, { raw: { width: glyphWidth, height: aodHeight, channels: 1 } }));
}));
digitSets.aod = { digits: aodAssets.slice(0, 10), minus: aodAssets[10] };

const weather = await weatherWidgets();
const batteryGauge = Array.from({ length: 11 }, (_, i) => {
  const value = i * 10;
  return { value, asset: png(`battery/arc_${String(value).padStart(3, '0')}`) };
});
const stepProgress = Array.from({ length: 9 }, (_, i) => ({
  value: i === 0 ? 0 : Math.ceil((i - 0.5) * 100 / 8),
  asset: png(`progress/blocks_${String(i).padStart(2, '0')}`),
}));
const weekdays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day, value) => ({ value, asset: png(`date/day_${day}`) }));
const { x: dateX, y: dateY, glyphWidth: dateWidth, weekdayX } = p.date;
const pulseBox = {
  x: p.pulseValue.rightX - p.pulseValue.glyphWidth, y: p.pulseValue.y,
  width: p.pulseValue.glyphWidth, height: p.pulseValue.glyphHeight,
};
const pulseDash = await sprite('metrics/minus').png().toBuffer();
const noPulse = await save('pulse/missing', backdrop(pulseBox).composite([{ input: pulseDash }]));
const showPulse = await save('pulse/visible', blank(pulseBox.width, pulseBox.height));

const layout = {
  formatVersion: 1,
  canvas: { width, height, clip: 'pill' },
  assets: { digitSets },
  normal: {
    // The full-screen artwork covers this backing color. The date sits on the vermilion band.
    background: palette.vermilion,
    widgets: [
      image('background', png('layers/background'), p.background, 0, { allowOverlap: true }),
      weather.dayNight,
      weather.scene,
      image('structure', png('layers/structure'), p.structure, 3, { allowOverlap: true }),
      list('battery-arc', 'battery', batteryGauge, p.batteryArc, 4, { allowOverlap: true }),
      number('battery', 'battery', 'battery', 3, { x: p.batteryValue.centerX - p.batteryValue.glyphWidth / 2, y: p.batteryValue.y }, 5, {
        align: 'center', unitAsset: png('battery/percent'),
      }),
      weather.temperature,
      weather.mask,
      ...clock('active', 'time', png('time/colon'), p.time.positionsX, p.time.colonX, p.time.y),
      number('day', 'day', 'date', 2, { x: dateX, y: dateY }, 11, { leadingZero: true }),
      image('date-dot', png('date/dot'), { x: dateX + 2 * dateWidth, y: dateY }, 11),
      number('month', 'month', 'date', 2, { x: dateX + 3 * dateWidth, y: dateY }, 11, { leadingZero: true }),
      list('weekday', 'weekday', weekdays, { x: weekdayX, y: dateY }, 11),
      image('heart', png('icons/heart'), p.heart, 12, { allowOverlap: true }),
      number('pulse', 'heartRate', 'metrics', 3, { x: p.pulseValue.rightX, y: p.pulseValue.y }, 12, { align: 'right' }),
      list('pulse-missing', 'heartRate', [{ value: 0, asset: noPulse }, { value: 1, asset: showPulse }], pulseBox, 13, { allowOverlap: true }),
      image('bpm', png('metrics/bpm'), p.bpm, 12),
      image('walking', png('icons/walk'), p.walking, 12),
      number('steps', 'steps', 'steps', 6, { x: p.stepValue.rightX, y: p.stepValue.y }, 12, { align: 'right' }),
      list('step-progress', 'stepProgress', stepProgress, p.stepProgress, 12),
    ],
  },
  aod: {
    enabled: true,
    background: '#000000',
    widgets: clock('aod', 'aod', aodAssets.at(-1), [37, 69, 113, 145], 101, Math.floor((height - aodHeight) / 2)),
  },
};

await writeFile(new URL('layout.json', project), `${JSON.stringify(layout, null, 2)}\n`);

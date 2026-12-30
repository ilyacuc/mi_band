// Run with Node 22.22+ and the shared Band 10 Toolkit checkout at ../../.toolkit.
// Use --generate to recreate the layout and adapted sprites from the supplied assets.
// Use --refresh-weather to regenerate weather sprites without resetting an edited layout.
// Use --refresh-battery to rebuild the centered battery percentage sprites.
// Use --refresh-aod to regenerate the outline clock without resetting an edited layout.
// Use --refresh-gauges to regenerate the progress sprites without resetting an edited layout.
// Use --locale=ru to build the Russian customizable installation file.
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageProject } from '../../.toolkit/builder/package.ts';
import { renderPreviewPng, renderThemeSvg } from '../../.toolkit/builder/render.ts';
import { DEFAULT_SIMULATION, selectImageListItem, WEATHER_CONDITIONS } from '../../.toolkit/core/index.ts';
import { showsStepOverflow, stepProgressPercent } from '../../step-progress.mjs';
import { createAnimations } from './animations.mjs';
import { clockGradient, gradientClockSvg } from './clock-gradient.mjs';
import { gaugeProgressSteps, gaugeSize, gaugeSvg } from './gauge-art.mjs';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');
const project = path.dirname(fileURLToPath(import.meta.url));
if (process.argv.includes('--locale=ru')) {
  const { buildRussianRelease } = await import('./build-russian.mjs');
  await buildRussianRelease(project);
  process.exit(0);
}
const source = JSON.parse(await readFile(path.join(project, 'assets', 'manifest.json'), 'utf8'));
const png = (key) => `assets/${source.assets[key].png}`;
const runtime = 'assets/runtime';
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

async function save(name, pipeline) {
  const relative = `${runtime}/${name}.png`;
  const target = path.join(project, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await pipeline.png().toFile(target);
  return relative;
}

function sprite(key) {
  return sharp(path.join(project, png(key))).ensureAlpha();
}

async function digitSet(group) {
  const prefix = `digits/${group}`;
  const digits = Array.from({ length: 10 }, (_, n) => png(`${prefix}/${n}`));
  const { width, height } = source.assets[`${prefix}/0`];
  let minus;
  if (group === 'temperature') {
    // The native digit list requires all eleven sprites to have equal dimensions.
    minus = await save(`${group}/minus`, sprite(`${prefix}/minus`).extend({
      left: 2, right: 2, top: 0, bottom: 0, background: transparent,
    }));
  } else {
    const color = group === 'battery' ? '#e7dcff' : group === 'date' ? '#cc659f' : '#10e5ff';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="M${width * .23} ${height * .52}h${width * .54}" stroke="${color}" stroke-width="${Math.max(2, height * .075)}" stroke-linecap="round"/></svg>`;
    minus = await save(`${group}/minus`, sharp(Buffer.from(svg)));
  }
  return { digits, minus };
}

function placed(id, key, z, options = {}) {
  const { x, y } = source.assets[key];
  return { id, type: 'image', asset: png(key), x, y, z, ...options };
}

function image(id, asset, x, y, z, options = {}) {
  return { id, type: 'image', asset, x, y, z, ...options };
}

function number(id, source, digitSet, digits, x, y, z, options = {}) {
  return { id, type: 'number', source, digitSet, digits, x, y, z, align: 'left', spacing: 0, leadingZero: false, ...options };
}

function list(id, source, items, x, y, z, options = {}) {
  return { id, type: 'image-list', source, items, x, y, z, fallback: 'floor', ...options };
}

async function gauge(group, dataSource, z) {
  const lower = group === 'steps';
  const lastFrame = lower ? 2 * gaugeProgressSteps : gaugeProgressSteps;
  const items = await Promise.all(Array.from({ length: lastFrame + 1 }, async (_, frame) => {
    const ratio = frame / gaugeProgressSteps;
    const key = `gauges/${group}/${String(frame).padStart(2, '0')}`;
    return { value: Math.ceil(ratio * 100), asset: await save(key, sharp(Buffer.from(gaugeSvg(lower, ratio)))) };
  }));
  const x = (source.screen.width - gaugeSize.width) / 2;
  const y = lower ? source.screen.height - gaugeSize.height - 1 : 1;
  return list(`${group}-gauge`, dataSource, items, x, y, z, { allowOverlap: true });
}

async function batteryGlyph(pipeline) {
  const input = await pipeline.png().toBuffer();
  const { data, info } = await sharp(input).raw().toBuffer({ resolveWithObject: true });
  let left = info.width;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] <= 16) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = y;
    }
  }
  return { input, left, right, bottom };
}

async function batteryValue(spec) {
  const { width: digitWidth, height } = source.assets['digits/battery/0'];
  const { width: percentWidth, height: percentHeight } = source.assets['digits/battery/percent'];
  // Keep the frame width used to position the readout in each native slot.
  const width = Math.ceil((3 * digitWidth + percentWidth) / 2) * 2;
  const digits = await Promise.all(Array.from({ length: 10 }, (_, n) => batteryGlyph(sprite(`digits/battery/${n}`))));
  const percent = await batteryGlyph(sprite('digits/battery/percent')
    .resize(Math.round(percentWidth * .8), Math.round(percentHeight * .8), { fit: 'fill' }));
  const percentY = digits[0].bottom - percent.bottom;
  const percentGap = 3;
  const items = await Promise.all(Array.from({ length: 101 }, async (_, value) => {
    const characters = String(value).split('').map(Number);
    const lastDigit = digits[characters.at(-1)];
    const lastDigitRight = (characters.length - 1) * digitWidth + lastDigit.right;
    const percentX = lastDigitRight + 1 + percentGap - percent.left;
    const inkLeft = digits[characters[0]].left;
    const inkWidth = percentX + percent.right - inkLeft + 1;
    const offset = Math.floor((width - inkWidth) / 2) - inkLeft;
    const layers = characters.map((digit, index) => ({ input: digits[digit].input, left: offset + index * digitWidth, top: 0 }));
    layers.push({ input: percent.input, left: offset + percentX, top: percentY });
    const asset = await save(`battery/value/${String(value).padStart(3, '0')}`,
      sharp({ create: { width, height, channels: 4, background: transparent } }).composite(layers));
    return { value, asset };
  }));
  return list('battery-value', 'battery', items, spec.battery.center - width / 2, spec.battery.y, 2);
}

async function weatherWidgets(spec, scenePosition) {
  // Use the six reference scenes for corresponding device weather codes.
  const groups = {
    clear: [0], partly_cloudy: [1], cloudy: [2],
    rain: [3, 7, 8, 9, 21, 22, 301],
    thunderstorm: [4, 5, 10, 11, 12, 23, 24, 25],
    snow: [6, 13, 14, 15, 16, 17, 19, 26, 27, 28, 33],
    fog: [18, 20, 29, 30, 31, 32, 49, 53, 54, 55, 56, 57, 58],
  };
  const lookup = new Map(Object.entries(groups).flatMap(([name, codes]) => codes.map((code) => [code, name])));
  const { x, y, width, height } = source.assets['weather/clear'];
  const extraScene = (art) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 170 138">${art}</svg>`));
  const blank = (width, height) => sharp({ create: { width, height, channels: 4, background: transparent } });
  const emptyScene = await save('weather/transparent', blank(width, height));
  const sky = await sprite('background').extract({
    left: scenePosition?.x ?? x, top: scenePosition?.y ?? y, width, height,
  }).png().toBuffer();
  const cover = (input) => sharp(sky).composite([{ input }]);
  const fog = await extraScene('<g fill="none" stroke="#10e5ff" stroke-width="3" stroke-linecap="round"><path d="M38 52h94M25 67h101M45 82h100" opacity=".55"/><path d="M38 52h94M25 67h101M45 82h100" stroke-width="1.6"/></g>').png().toBuffer();
  const scenes = new Map([
    ['clear', emptyScene], ['partly_cloudy', png('weather/cloud_overlay')],
    ['fog', await save('weather/cover-fog', cover(fog))],
  ]);
  for (const name of ['cloudy', 'rain', 'thunderstorm', 'snow']) {
    scenes.set(name, await save(`weather/cover-${name}`, cover(await sprite(`weather/${name}`).png().toBuffer())));
  }
  const codes = [...new Set([...Object.keys(WEATHER_CONDITIONS).map(Number), 34, 50, 59, 302])].sort((a, b) => a - b);
  const weatherItems = codes.map((value) => ({ value, asset: scenes.get(lookup.get(value)) ?? emptyScene }));

  const temperature = source.assets['digits/temperature/0'];
  const degree = source.assets['digits/temperature/degree'];
  const tempWidth = temperature.width * 3 + degree.width;
  const tempX = spec.temperature.right - tempWidth;
  const tempY = spec.temperature.y - 8;
  const clearTemp = await save('weather/temperature-transparent', blank(tempWidth, temperature.height));
  const dash = await sprite('digits/temperature/minus').png().toBuffer();
  const missingTemp = await save('weather/temperature-missing', sprite('background')
    .extract({ left: tempX, top: tempY, width: tempWidth, height: temperature.height })
    .composite([{ input: dash, left: tempWidth - temperature.width - 5, top: 0 }]));
  const tempItems = codes.map((value) => ({ value, asset: lookup.has(value) ? clearTemp : missingTemp }));

  // The native format binds each image list to a single source. The hour paints
  // the sun first, then weather artwork replaces or partially covers it.
  return {
    sun: list('weather-sun', 'hour', [
      { value: 0, asset: png('weather/clear_blue') },
      { value: 6, asset: png('weather/clear') },
      { value: 20, asset: png('weather/clear_blue') },
    ], x, y, 3, { allowOverlap: true }),
    scene: list('weather-scene', 'weatherCondition', weatherItems, x, y, 4, { allowOverlap: true }),
    temperatureMask: list('temperature-missing', 'weatherCondition', tempItems, tempX, tempY, 7, { allowOverlap: true }),
  };
}

function clockWidgets(prefix, set, colon, positions, y) {
  // The original glyph cells overlap at their transparent edges. Individual
  // digit sources retain the original kerning without a negative native spacing.
  return [
    number(`${prefix}-hour-tens`, 'hourHigh', set, 1, positions[0], y, 10, { leadingZero: true, allowOverlap: true }),
    number(`${prefix}-hour-ones`, 'hourLow', set, 1, positions[1], y, 10, { leadingZero: true, allowOverlap: true }),
    image(`${prefix}-colon`, colon, positions[2], y, 10, { allowOverlap: true }),
    number(`${prefix}-minute-tens`, 'minuteHigh', set, 1, positions[3], y, 10, { leadingZero: true, allowOverlap: true }),
    number(`${prefix}-minute-ones`, 'minuteLow', set, 1, positions[4], y, 10, { leadingZero: true, allowOverlap: true }),
  ];
}

async function aodSprites() {
  const outline = (d) => `<path d="${d}" fill="none" stroke="url(#aodGradient)" stroke-width="2" stroke-linejoin="bevel"/>`;
  const glyph = async (name) => {
    const asset = source.assets[`digits/time/${name}`];
    const svg = await readFile(path.join(project, 'assets', asset.svg), 'utf8');
    return save(`aod/${name}`, sharp(Buffer.from(gradientClockSvg(svg))));
  };
  const digits = await Promise.all(Array.from({ length: 10 }, (_, n) => glyph(n)));
  const { width, height } = source.assets['digits/time/0'];
  const minusPath = `M${width * .23} ${height * .48} H${width * .77} V${height * .56} H${width * .23} Z`;
  const minus = await save('aod/minus', sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${clockGradient}${outline(minusPath)}</svg>`)));
  const colon = await glyph('colon');
  return { digitSet: { digits, minus }, colon };
}

async function generate(refreshAssets = false) {
  const digitSets = Object.fromEntries(await Promise.all(
    ['time', 'battery', 'temperature', 'date', 'heart', 'steps'].map(async (group) => [group, await digitSet(group)]),
  ));
  const { digitSet: aodDigits, colon: aodColon } = await aodSprites();
  digitSets.aod = aodDigits;
  const bpm = await save('heart/bpm', sprite('labels/bpm').extend({ left: 2, right: 0, top: 0, bottom: 0, background: transparent }));
  const runner = await save('runner', sprite('icons/runner').resize(40, 31, { fit: 'fill', kernel: 'lanczos3' }));

  const spec = source.layout;
  const degree = png('digits/temperature/degree');
  const weekdays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day, value) => ({ value, asset: png(`labels/weekday_${day}`) }));
  const currentLayout = refreshAssets ? JSON.parse(await readFile(path.join(project, 'layout.json'), 'utf8')) : null;
  const weather = await weatherWidgets(spec, currentLayout?.normal.widgets.find((widget) => widget.id === 'weather-scene'));
  const animations = await createAnimations();
  const widgets = [
    placed('background', 'background', 0, { allowOverlap: true }),
    await gauge('battery', 'battery', 1),
    await batteryValue(spec),
    weather.sun,
    animations.star,
    weather.scene,
    placed('landscape', 'landscape', 5, { allowOverlap: true }),
    animations.horizon,
    number('temperature', 'temperatureC', 'temperature', 2, spec.temperature.right - source.assets['digits/temperature/degree'].width, spec.temperature.y - 8, 6, { align: 'right', unitAsset: degree, allowOverlap: true }),
    weather.temperatureMask,
    ...clockWidgets('active', 'time', png('digits/time/colon'), spec.time.x, spec.time.y),
    number('day', 'day', 'date', 2, spec.date.x, spec.date.y, 11, { leadingZero: true }),
    image('date-dot', png('digits/date/dot'), spec.date.x + 36, spec.date.y, 11),
    number('month', 'month', 'date', 2, spec.date.x + 45, spec.date.y, 11, { leadingZero: true }),
    list('weekday', 'weekday', weekdays, spec.weekday.x, spec.weekday.y, 11),
    placed('heart', 'icons/heart', 12),
    number('heart-rate', 'heartRate', 'heart', 3, spec.heart.x, spec.heart.y, 12, { unitAsset: bpm }),
    number('steps-value', 'steps', 'steps', 6, spec.steps.center, spec.steps.y, 13, { align: 'center' }),
    image('runner', runner, 83, 461, 14),
    await gauge('steps', 'stepProgress', 15),
  ];
  const layout = {
    formatVersion: 1,
    canvas: { ...source.screen, clip: 'pill' },
    assets: { digitSets },
    normal: { background: '#000000', widgets },
    aod: { enabled: true, background: '#000000', widgets: clockWidgets('aod', 'aod', aodColon, spec.time.x, spec.time.y) },
  };
  if (!refreshAssets) await writeFile(path.join(project, 'layout.json'), `${JSON.stringify(layout, null, 2)}\n`);
}

// The toolkit replaces its build directory, so ensure it is a local directory.
const buildDirectory = path.join(project, 'build');
const localBuildDirectory = path.join(await realpath(project), 'build');
try {
  if (await realpath(buildDirectory) !== localBuildDirectory) throw new Error('Unexpected build directory location');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

if (process.argv.includes('--refresh-assets')) {
  await generate(true);
  process.exit(0);
}
if (process.argv.includes('--generate')) await generate();
else if (process.argv.includes('--refresh-weather')) {
  const currentLayout = JSON.parse(await readFile(path.join(project, 'layout.json'), 'utf8'));
  const scene = currentLayout.normal.widgets.find((widget) => widget.id === 'weather-scene');
  await weatherWidgets(source.layout, scene);
}
else if (process.argv.includes('--refresh-battery')) await batteryValue(source.layout);
else if (process.argv.includes('--refresh-aod')) await aodSprites();
else if (process.argv.includes('--refresh-gauges')) {
  const layoutFile = path.join(project, 'layout.json');
  const layout = JSON.parse(await readFile(layoutFile, 'utf8'));
  const gauges = await Promise.all([gauge('battery', 'battery', 1), gauge('steps', 'stepProgress', 15)]);
  for (const { id, items } of gauges) layout.normal.widgets.find((widget) => widget.id === id).items = items;
  await writeFile(layoutFile, `${JSON.stringify(layout, null, 2)}\n`);
}
const build = await packageProject(project);
const { layout } = build.project;
const sample = { ...DEFAULT_SIMULATION, dateTime: '2026-12-17T10:24:00', battery: 84, steps: 8420, stepGoal: 10000, heartRate: 72 };
const weatherSamples = [
  ['clear', 0, 23], ['partly-cloudy', 1, 16], ['cloudy', 2, 11],
  ['rain', 7, 8], ['snow', 14, -2], ['thunderstorm', 4, 12],
];
const dist = path.join(project, 'dist');
const previews = [];
for (const [name, weatherCondition, temperatureC] of weatherSamples) {
  const target = path.join(build.buildDirectory, `preview-${name}.png`);
  await renderPreviewPng(build.project, layout.normal, build.normalAssets, target, { ...sample, weatherCondition, temperatureC });
  previews.push(target);
}
await sharp(previews[0]).toFile(path.join(dist, 'preview.png'));
await sharp({ create: { width: 6 * 234 + 18, height: 550, channels: 3, background: '#000' } })
  .composite(previews.map((input, i) => ({ input, left: 20 + i * 234, top: 15 })))
  .png().toFile(path.join(dist, 'preview-weather.png'));
await renderPreviewPng(build.project, layout.aod, build.aodAssets, path.join(dist, 'preview-aod.png'), sample);
const wide = { ...sample, dateTime: '2026-12-31T23:59:00', battery: 100, steps: 123456, heartRate: 199, weatherCondition: 14, temperatureC: -25 };
const wideTheme = {
  ...layout.normal,
  widgets: layout.normal.widgets.map((widget) => {
    if (!showsStepOverflow(widget)) return widget;
    const item = selectImageListItem(widget.items, stepProgressPercent(wide), widget.fallback);
    return { ...widget, type: 'image', asset: item.asset };
  }),
};
await renderPreviewPng(build.project, wideTheme, build.normalAssets, path.join(build.buildDirectory, 'preview-wide-values.png'), wide);
await renderPreviewPng(build.project, layout.normal, build.normalAssets, path.join(build.buildDirectory, 'preview-heart-177.png'), {
  ...sample, heartRate: 177,
});
await renderPreviewPng(build.project, layout.normal, build.normalAssets, path.join(build.buildDirectory, 'preview-zero-values.png'), {
  ...sample, dateTime: '2026-01-01T00:00:00', battery: 0, steps: 0, heartRate: 0, weatherCondition: 99, temperatureC: 0,
});
for (const [name, dateTime, weatherCondition] of [
  ['missing-day', '2026-12-17T12:42:00', 99],
  ['missing-night', '2026-12-17T22:42:00', 99],
  ['clear-night', '2026-12-17T22:42:00', 0],
  ['partly-cloudy-night', '2026-12-17T22:42:00', 1],
]) {
  await renderPreviewPng(build.project, layout.normal, build.normalAssets, path.join(build.buildDirectory, `preview-${name}.png`), {
    ...sample, dateTime, weatherCondition, temperatureC: 23,
  });
}
if (process.argv.includes('--animation-preview')) {
  const { width, height } = layout.canvas;
  const start = new Date(sample.dateTime).getTime();
  const frames = [];
  for (let index = 0; index < 60; index++) {
    const dateTime = new Date(start + index * 200).toISOString();
    const svg = await renderThemeSvg(build.project, layout.normal, build.normalAssets, { ...sample, dateTime });
    frames.push(await sharp(Buffer.from(svg)).flatten({ background: '#000' }).removeAlpha().raw().toBuffer());
  }
  await sharp(Buffer.concat(frames), { raw: { width, height: height * frames.length, channels: 3, pageHeight: height } })
    .gif({ delay: frames.map(() => 200), loop: 0, effort: 3, dither: 0, keepDuplicateFrames: true }).toFile(path.join(dist, 'preview-animation.gif'));
}
console.log(`Built ${build.facePath} (${build.bytes} bytes).`);
console.log(`Validation: ${build.report.valid ? 'passed' : 'failed'}, ${build.report.issues.length} issues.`);

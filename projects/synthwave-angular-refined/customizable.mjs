// Experimental native Band 10 complication slots. Run after building the normal face.
// Binary format evidence: Pill Dial (elfimov-design) and Pills Maker's bin-format.md.
// This module uses only Synthwave's own artwork and writes a separate test face.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { inspectWatchFace, decodeImageBlock, decodeImageListBlock } from '../../.toolkit/parser/index.ts';
import { encodeRgbaBlock, encodeRgbaList } from '../../.toolkit/parser/imageEncode.ts';
import { measureText, textPath } from '../../.toolkit/builder/text.ts';
import { loadProject } from '../../.toolkit/builder/project.ts';
import { stageThemeAssets } from '../../.toolkit/builder/assets.ts';
import { renderThemeSvg } from '../../.toolkit/builder/render.ts';
import { DEFAULT_SIMULATION, getSourceValue } from '../../.toolkit/core/index.ts';
import { stepProgressPercent } from '../../step-progress.mjs';
import { optimizeFaceResources } from './optimized-resources.mjs';
import { gradientClockSvg } from './clock-gradient.mjs';
import { splitWakeGlyph, wakeFadeFrames, wakeFrameCount, wakeIntervalMs } from './clock-wake.mjs';
import { horizonWake, horizonWakeSvg } from './horizon-wake.mjs';
import { labelArt } from './label-art.mjs';
import { installFilename, watchFaceLocale } from './localization.mjs';
import { gaugeProgressSteps, gaugeSize, gaugeSvg, lowerGaugeMaskSvg } from './gauge-art.mjs';
import { buildSolarCorrections } from './solar-scene.mjs';
import { buildUvIndex } from './uv-index.mjs';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');
const { values } = parseArgs({ options: {
  'input-directory': { type: 'string' },
  'locale': { type: 'string', default: 'en' },
  'market-preview': { type: 'boolean' },
} });
const locale = watchFaceLocale(values.locale);
const directory = values['input-directory'] ?? path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(directory, 'dist');
const previewProject = await loadProject(directory);
assert(values.locale === 'en' || previewProject.manifest.name === locale.name,
  'Build the localized standard face first with build.mjs --locale=ru');
const { layout } = previewProject;
const previewAssets = await stageThemeAssets(previewProject, 'normal', path.join(directory, 'build', 'assets-normal'));
const binary = await readFile(path.join(dist, `${previewProject.manifest.output}.bin`));
const inspected = inspectWatchFace(binary);
assert.equal(inspected.header.deviceFlags, 0x800);
assert.equal(inspected.header.faceCount, 2);
assert.equal(inspected.header.namedFaces, false);

const sectionCount = 10;
const headerSize = 168;
const faceHeaderSize = 88;
const rgba = (data, pixelWidth, pixelHeight) => ({ rgba: data, width: pixelWidth, height: pixelHeight });

function resources(face) {
  const sections = Array.from({ length: sectionCount }, () => []);
  for (const definition of face.definitions) {
    assert(definition.offset + definition.length <= binary.length);
    sections[definition.type].push({ index: definition.index, type: definition.type,
      bytes: Buffer.from(binary.subarray(definition.offset, definition.offset + definition.length)) });
  }
  return sections;
}

const normal = resources(inspected.faces[0]);
const aod = resources(inspected.faces[1]);
const ordered = layout.normal.widgets.filter((widget) => widget.visible !== false).sort((a, b) => a.z - b.z);
assert.equal(ordered.length, inspected.faces[0].elements.length);
const elements = new Map(ordered.map((widget, index) => {
  const element = inspected.faces[0].elements[index];
  assert.equal(element.x, widget.x);
  assert.equal(element.y, widget.y);
  return [widget.id, element];
}));

function findBlock(type, index) {
  const block = normal[type].find((item) => item.index === index);
  assert(block, `Missing reference ${type}:${index}`);
  return block.bytes;
}

function append(type, bytes) {
  const index = Math.max(-1, ...normal[type].map((item) => item.index)) + 1;
  normal[type].push({ index, type, bytes: Buffer.from(bytes) });
  return { type, index };
}

function reference(buffer, offset, item) {
  buffer.writeUIntLE(item.index, offset, 3);
  buffer[offset + 3] = item.type;
}

function relative(id, slot) {
  const element = elements.get(id);
  assert(element, `Unknown widget ${id}`);
  return { type: element.referenceType, index: element.referenceIndex, x: element.x - slot.x, y: element.y - slot.y };
}

function alternate(id, source, options = {}) {
  const element = elements.get(id);
  const property = Buffer.from(findBlock(7, element.referenceIndex));
  Buffer.from(source, 'hex').copy(property, 0);
  if (options.digits !== undefined) property[2] = options.digits;
  if (options.align !== undefined) property[3] = (property[3] & 0xfc) | options.align;
  if (options.noUnit) property.fill(0, 16, 20);
  if (options.imageList !== undefined) property.writeUIntLE(options.imageList, 8, 3);
  return append(7, property.subarray(0, options.propertyLength ?? property.length));
}

async function image(svg, width, height) {
  const raw = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${svg}</svg>`)).ensureAlpha().raw().toBuffer();
  return append(2, encodeRgbaBlock(rgba(raw, width, height), true).block);
}

const colors = { pink: '#cc659f', cyan: '#10e5ff', lavender: '#e7dcff' };

const samples = { '0821': 8420, '0822': 72, '0823': 420, '0826': 37, '1021': 84, '1023': 68,
  '0a11': 1, '0911': 0, '1211': 2, '1111': 4, '0841': 84, '1812': 17, '1012': 12, '0812': 2026, '2012': 4 };
const decodedImages = new Map();
const decodedLists = new Map();
const choicePreviews = [];

function decodedImage(index) {
  if (!decodedImages.has(index)) decodedImages.set(index, decodeImageBlock(findBlock(2, index), 0));
  return decodedImages.get(index);
}

function decodedList(index) {
  if (!decodedLists.has(index)) decodedLists.set(index, decodeImageListBlock(findBlock(3, index), 0));
  return decodedLists.get(index);
}

async function png(decoded) {
  return sharp(Buffer.from(decoded.rgba), { raw: { width: decoded.width, height: decoded.height, channels: 4 } }).png().toBuffer();
}

async function tile(slot, children, values = samples, background = '#000') {
  const layers = [];
  const place = async (decoded, left, top) => {
    assert(left >= 0 && top >= 0 && left + decoded.width <= slot.width && top + decoded.height <= slot.height,
      `Choice image ${decoded.width}×${decoded.height} at ${left},${top} is outside ${slot.width}×${slot.height}`);
    layers.push({ input: await png(decoded), left, top });
  };
  for (const child of children) {
    if (child.type === 2) {
      await place(decodedImage(child.index), child.x, child.y);
      continue;
    }
    assert.equal(child.type, 7);
    const widget = findBlock(7, child.index);
    const source = widget.subarray(0, 2).toString('hex');
    const value = values[source];
    assert(value !== undefined, `No preview value for ${source}`);
    const frames = decodedList(widget.readUIntLE(8, 3));
    if ((widget[3] & 0xf0) === 0x20) {
      let selected = 0;
      for (let index = 0; index < frames.length; index++) {
        if (widget.readUInt16LE(16 + index * 4) <= value) selected = index;
      }
      await place(frames[selected], child.x, child.y);
      continue;
    }
    assert.equal(widget[3] & 0xf0, 0x10);
    const digits = ((widget[3] & 4) ? String(value).padStart(widget[2], '0') : String(value)).slice(-widget[2]).split('').map(Number);
    const spacing = widget.readInt8(13);
    const numberWidth = digits.length * frames[0].width + (digits.length - 1) * spacing;
    const align = widget[3] & 3;
    let x = Math.round(child.x - (align === 2 ? numberWidth / 2 : align === 0 ? numberWidth : 0));
    for (const digit of digits) {
      await place(frames[digit], x, child.y);
      x += frames[digit].width + spacing;
    }
    if (widget[19] === 2) await place(decodedImage(widget.readUIntLE(16, 3)), x, child.y);
  }
  const bytes = await sharp({ create: { width: slot.width, height: slot.height, channels: 4, background } }).composite(layers).raw().toBuffer();
  return rgba(bytes, slot.width, slot.height);
}

async function createGroup(slot, choices, additionalSamples = []) {
  // The firmware draws the menu face at 63% but displays these pictures at
  // their native size. The positions of the live children stay full-size.
  const width = Math.round(slot.width * 0.63);
  const height = Math.round(slot.height * 0.63);
  const outline = await image(`<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="3" stroke="#ff9900" stroke-width="2" fill="none"/>`, width, height);
  const refs = [];
  for (const { name, children, previewChildren = children } of choices) {
    const full = await tile(slot, previewChildren);
    for (const values of additionalSamples) await tile(slot, previewChildren, { ...samples, ...values });
    choicePreviews.push({ name, image: full });
    const small = await sharp(Buffer.from(full.rgba), { raw: { width: full.width, height: full.height, channels: 4 } }).resize(width, height, { fit: 'fill' }).raw().toBuffer();
    const preview = append(2, encodeRgbaBlock(rgba(small, width, height), true).block);
    // Older Band 10 choices carry a plain name directly in the first 36 bytes.
    // This layout is confirmed by the installed Pill Dial example.
    const bytes = Buffer.alloc(48 + 8 * children.length);
    const title = locale.choiceName(name);
    assert(Buffer.byteLength(title) <= 35, `Complication name exceeds 35 bytes: ${title}`);
    bytes.write(title, 0, 35, 'utf8');
    reference(bytes, 36, preview);
    bytes.writeUInt16LE(children.length, 40);
    bytes.writeUInt16LE(0x0004, 42);
    for (const [index, child] of children.entries()) {
      const offset = 44 + 8 * index;
      bytes.writeUInt16LE(child.x, offset);
      bytes.writeUInt16LE(child.y, offset + 2);
      reference(bytes, offset + 4, child);
    }
    reference(bytes, 44 + 8 * children.length, outline);
    refs.push(append(9, bytes));
  }
  const bytes = Buffer.alloc(4 + 4 * refs.length);
  bytes.writeUInt32LE(refs.length);
  refs.forEach((item, index) => reference(bytes, 4 + 4 * index, item));
  return append(8, bytes);
}

const health = { x: 13, y: 377, width: 195, height: 39 };
const activity = { x: 13, y: 425, width: 186, height: 94 };
const clock = { x: 0, y: 229, width: 212, height: 62 };
const upper = { x: 13, y: 1, width: 186, height: 74 };
const date = { x: 0, y: 299, width: 212, height: 31 };
const healthIds = ['heart', 'heart-rate'];
const activityIds = ['steps-value', 'runner', 'steps-gauge'];
const clockIds = ['active-hour-tens', 'active-hour-ones', 'active-colon', 'active-minute-tens', 'active-minute-ones'];
const upperIds = ['battery-gauge', 'battery-value'];
const dateIds = ['day', 'date-dot', 'month', 'weekday'];
const batteryPercent = relative('battery-value', upper);
const healthChoices = [{ name: 'Heart rate', children: healthIds.map((id) => relative(id, health)) }];
for (const [name, code, digits] of [['Calories', '0823', 5], ['Stress', '0826', 3], ['Steps', '0821', 6]]) {
  const label = await image(labelArt(locale.choiceName(name).toUpperCase(), 96, 24, 17, colors.pink), 96, 30);
  const number = alternate('heart-rate', code, { digits, noUnit: true, align: 2 });
  healthChoices.push({ name, children: [{ ...label, x: 2, y: 5 }, { ...number, x: 146, y: 6 }] });
}
const batteryLabel = await image(labelArt(locale.choiceName('Battery').toUpperCase(), 96, 24, 17, colors.pink), 96, 30);
healthChoices.push({ name: 'Battery', children: [
  { ...batteryLabel, x: 2, y: 5 }, { ...batteryPercent, x: 107, y: 5 },
] });
const kcal = await image(labelArt(locale.calorieUnit, 46, 26, 22, colors.cyan), 46, 31);
const calorieValue = alternate('steps-value', '0823', { digits: 6 });
async function solidGaugeList(lower) {
  const { width, height } = gaugeSize;
  const frames = await Promise.all(Array.from({ length: gaugeProgressSteps + 1 }, async (_, frame) => {
    const svg = gaugeSvg(lower, frame / gaugeProgressSteps, { solid: true });
    const bytes = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    return rgba(bytes, width, height);
  }));
  return append(3, encodeRgbaList(frames, true).block);
}

const stepsGauge = layout.normal.widgets.find(({ id }) => id === 'steps-gauge');
const stepsProperty = findBlock(7, elements.get(stepsGauge.id).referenceIndex);
const firstGoalFrames = stepsGauge.items.filter(({ value }) => value <= 100).length;
assert.equal(firstGoalFrames, gaugeProgressSteps + 1, 'Refresh the standard gauge assets before packaging');
const cyanFrames = decodedList(stepsProperty.readUIntLE(8, 3)).slice(0, firstGoalFrames);
const cyanList = append(3, encodeRgbaList(cyanFrames, true).block);
const cyanGauge = { imageList: cyanList.index, propertyLength: 16 + 4 * firstGoalFrames };
const nativeStepsGauge = alternate(stepsGauge.id, '1021', cyanGauge);
const calorieGauge = alternate(stepsGauge.id, '1023', cyanGauge);
const lowerBatteryGauge = alternate(stepsGauge.id, '0841', cyanGauge);
const lowerSolidList = await solidGaugeList(true);
const lowerSolidGauge = { ...cyanGauge, imageList: lowerSolidList.index };
const solidStepsGauge = alternate(stepsGauge.id, '1021', lowerSolidGauge);
const solidCalorieGauge = alternate(stepsGauge.id, '1023', lowerSolidGauge);
const solidLowerBatteryGauge = alternate(stepsGauge.id, '0841', lowerSolidGauge);
const gaugePosition = relative(stepsGauge.id, activity);

// Both step choices share the Lua-controlled overflow. The segmented
// choice paints the background through a stencil to restore gaps in the arc.
// The calorie and battery choices cover the entire step gauge.
const gaugeBackdropTheme = {
  ...layout.normal,
  widgets: layout.normal.widgets.filter(({ id }) => id === 'background'),
};
const gaugeBackdropSvg = await renderThemeSvg(previewProject, gaugeBackdropTheme, previewAssets);
const { width: gaugeWidth, height: gaugeHeight } = cyanFrames[0];
const gaugeBackdropPixels = await sharp(Buffer.from(gaugeBackdropSvg))
  .extract({ left: stepsGauge.x, top: stepsGauge.y, width: gaugeWidth, height: gaugeHeight })
  .ensureAlpha().raw().toBuffer();
const gaugeBackdrop = append(2, encodeRgbaBlock(rgba(gaugeBackdropPixels, gaugeWidth, gaugeHeight), true).block);
const gaugeCover = { ...gaugePosition, ...gaugeBackdrop };
const maskedBackdrop = await sharp(gaugeBackdropPixels, { raw: { width: gaugeWidth, height: gaugeHeight, channels: 4 } })
  .composite([{ input: Buffer.from(lowerGaugeMaskSvg()), blend: 'dest-out' }]).raw().toBuffer();
const stepStencil = { ...gaugePosition, ...append(2, encodeRgbaBlock(rgba(maskedBackdrop, gaugeWidth, gaugeHeight), true).block) };

function luaFile(filename, data) {
  const name = Buffer.from(`lua/${filename}`, 'ascii');
  assert(name.length <= 255 && data.length <= 0xffffff);
  const bytes = Buffer.alloc(Math.ceil((20 + name.length + data.length) / 4) * 4);
  bytes.writeUIntLE(data.length, 0, 3);
  bytes[3] = name.length;
  name.copy(bytes, 20);
  data.copy(bytes, 20 + name.length);
  return append(5, bytes);
}

const overflowFrames = gaugeProgressSteps;
const overlaySprites = await Promise.all(
  ['red', 'neon'].flatMap((color, lap) => Array.from({ length: overflowFrames }, async (_, index) => {
    const frame = index + 1;
    const ratio = lap + 1 + frame / overflowFrames;
    const svg = gaugeSvg(true, ratio, { solid: true, redOnly: true });
    const filename = `step-${color}-${String(frame).padStart(2, '0')}.png`;
    return [filename, await sharp(Buffer.from(svg)).png().toBuffer()];
  })),
);
const stepChildren = activityIds.slice(0, -1).map((id) => relative(id, activity));
const calorieChildren = [{ ...calorieValue, x: 93, y: 2 }, { ...kcal, x: 70, y: 36 }];
const lowerBatteryChildren = [{ ...batteryPercent, x: 54, y: 37 }];
const activityChoices = [
  { name: 'Steps', children: [stepStencil, ...stepChildren],
    previewChildren: [...stepChildren, { ...gaugePosition, ...nativeStepsGauge }] },
  { name: 'Calories', children: [
    gaugeCover, ...calorieChildren, { ...gaugePosition, ...calorieGauge },
  ] },
  { name: 'Battery', children: [
    gaugeCover, ...lowerBatteryChildren, { ...gaugePosition, ...lowerBatteryGauge },
  ] },
  { name: 'Steps · Solid', children: stepChildren,
    previewChildren: [...stepChildren, { ...gaugePosition, ...solidStepsGauge }] },
  { name: 'Calories · Solid', children: [
    gaugeCover, ...calorieChildren, { ...gaugePosition, ...solidCalorieGauge },
  ] },
  { name: 'Battery · Solid', children: [
    gaugeCover, ...lowerBatteryChildren, { ...gaugePosition, ...solidLowerBatteryGauge },
  ] },
];
const clockChoices = [{ name: 'Cyan time', children: clockIds.map((id) => relative(id, clock)) }];
async function recoloredClockSprite(character, colors) {
  let svg = await readFile(path.join(directory, 'assets', 'svg', 'digits', 'time', `${character}.svg`), 'utf8');
  svg = svg.replace(/(<linearGradient id="clockFill"[^>]*>)([\s\S]*?)(<\/linearGradient>)/, (_, start, stops, end) => {
    let index = 0;
    const updated = stops.replace(/stop-color="#[\da-f]{6}"/gi, () => `stop-color="${colors.gradient[index++]}"`);
    assert.equal(index, colors.gradient.length);
    return start + updated + end;
  });
  svg = svg.replace(/(<g opacity="[^"]+" filter="url\(#neon\)">)([\s\S]*?)(<\/g>)/, (_, start, glow, end) =>
    start + glow.replace(/#[\da-f]{6}/gi, colors.glow) + end);
  svg = svg.replace(/(fill="url\(#clockFill\)"[^>]*?stroke=")#[\da-f]{6}(" stroke-width="3\.6")/gi, `$1${colors.outline}$2`);
  svg = svg.replace(/stroke="#[\da-f]{6}" stroke-width="1\.6"/gi, `stroke="${colors.highlight}" stroke-width="1.6"`);
  const width = character === 'colon' ? 15 : 53;
  const raw = await sharp(Buffer.from(svg), { density: 216 }).resize(width, 62, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  return rgba(raw, width, 62);
}
async function gradientClockSprite(character) {
  const svg = await readFile(path.join(directory, 'assets', 'svg', 'digits', 'time', `${character}.svg`), 'utf8');
  const { data, info } = await sharp(Buffer.from(gradientClockSvg(svg, true))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return rgba(data, info.width, info.height);
}
const clockStyles = [
  ['Magenta time', (character) => recoloredClockSprite(character, { gradient: ['#f68bd7', '#ec52ba', '#c9369c'], highlight: '#ffd0ed', glow: '#e650b7', outline: '#66dbe8' })],
  ['Gradient time', gradientClockSprite],
];
const originalClockProperty = findBlock(7, elements.get(clockIds[0]).referenceIndex);
const clockMinus = decodedList(originalClockProperty.readUIntLE(8, 3))[10];
for (const [name, render] of clockStyles) {
  const images = await Promise.all(Array.from({ length: 10 }, (_, index) => render(index)));
  const digitList = append(3, encodeRgbaList([...images, clockMinus], true).block);
  const colon = append(2, encodeRgbaBlock(await render('colon'), true).block);
  const children = clockIds.map((id) => {
    const position = relative(id, clock);
    if (id === 'active-colon') return { ...position, ...colon };
    const source = findBlock(7, position.index).subarray(0, 2).toString('hex');
    return { ...position, ...alternate(id, source, { imageList: digitList.index }) };
  });
  clockChoices.push({ name, children });
}
const defaultIndex = clockChoices.findIndex(({ name }) => name === 'Gradient time');
assert(defaultIndex >= 0);
const [defaultChoice] = clockChoices.splice(defaultIndex, 1);
clockChoices.unshift(defaultChoice);

const batteryDigits = await Promise.all([...Array.from({ length: 10 }, (_, n) => `${n}`), 'minus'].map(async (name) => {
  const file = name === 'minus' ? 'assets/runtime/battery/minus.png' : `assets/png/digits/battery/${name}.png`;
  const { data, info } = await sharp(path.join(directory, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return rgba(data, info.width, info.height);
}));
const upperDigits = append(3, encodeRgbaList(batteryDigits, true).block);
const upperSolidList = await solidGaugeList(false);
const solidUpperBatteryGauge = alternate('battery-gauge', '0841', { imageList: upperSolidList.index });
const upperChoices = [{ name: 'Battery', children: upperIds.map((id) => relative(id, upper)) }];
const upperSolidChoices = [{ name: 'Battery · Solid',
  children: [{ ...relative('battery-gauge', upper), ...solidUpperBatteryGauge }, batteryPercent] }];
for (const [name, source, progress, captionText] of [
  ['Steps', '0821', '1021', locale.stepsCaption],
  ['Calories', '0823', '1023', locale.calorieUnit.toUpperCase()],
]) {
  const gauge = alternate('battery-gauge', progress);
  const solidGauge = alternate('battery-gauge', progress, { imageList: upperSolidList.index });
  const value = alternate('heart-rate', source, { digits: 6, noUnit: true, align: 2, imageList: upperDigits.index });
  const caption = await image(labelArt(captionText, 64, 15, 13, colors.lavender), 64, 18);
  const readout = [{ ...value, x: 93, y: 27 }, { ...caption, x: 61, y: 53 }];
  const position = relative('battery-gauge', upper);
  upperChoices.push({ name, children: [{ ...position, ...gauge }, ...readout] });
  upperSolidChoices.push({ name: `${name} · Solid`, children: [{ ...position, ...solidGauge }, ...readout] });
}
upperChoices.push(...upperSolidChoices);

const dayPart = { child: relative('day', date), width: 36 };
const monthPart = { child: relative('month', date), width: 36 };
const dotPart = { child: relative('date-dot', date), width: 9 };
const weekdayPart = { child: relative('weekday', date), width: 76 };
const yearPart = { child: alternate('day', '0812', { digits: 4 }), width: 72 };
const slashPart = { child: await image(`<path d="M1 22 L7 6" stroke="${colors.pink}" stroke-width="1.7" stroke-linecap="square"/>`, 9, 31), width: 9 };
const dashPart = { child: await image(`<path d="M1 14 H7" stroke="${colors.pink}" stroke-width="1.7" stroke-linecap="square"/>`, 9, 31), width: 9 };
const weekdayGap = { width: 7 };
const textMonthGap = { width: 8 };

function dateRow(parts) {
  const width = parts.reduce((sum, part) => sum + part.width, 0);
  let x = Math.floor((date.width - width) / 2);
  return parts.flatMap((part) => {
    const child = part.child ? [{ ...part.child, x, y: 0 }] : [];
    x += part.width;
    return child;
  });
}

const monthFrames = await Promise.all(locale.months.map(async (name) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="31">${labelArt(name, 60, 25, 20, colors.pink)}</svg>`;
  return rgba(await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer(), 60, 31);
}));
const monthList = append(3, encodeRgbaList(monthFrames, true).block);
const monthProperty = Buffer.alloc(16 + 12 * 4);
findBlock(7, elements.get('weekday').referenceIndex).copy(monthProperty, 0, 0, 16);
Buffer.from('1012', 'hex').copy(monthProperty, 0);
monthProperty.writeUIntLE(monthList.index, 8, 3);
for (let index = 0; index < 12; index++) monthProperty.writeUInt16LE(index + 1, 16 + index * 4);
const monthNamePart = { child: append(7, monthProperty), width: 60 };
const dateChoices = [{ name: 'DD.MM Weekday', children: dateIds.map((id) => relative(id, date)) }];
for (const [name, parts] of [
  ['DD/MM Weekday', [dayPart, slashPart, monthPart, weekdayGap, weekdayPart]],
  ['MM/DD Weekday', [monthPart, slashPart, dayPart, weekdayGap, weekdayPart]],
  ['DD.MM.YYYY', [dayPart, dotPart, monthPart, dotPart, yearPart]],
  ['DD/MM/YYYY', [dayPart, slashPart, monthPart, slashPart, yearPart]],
  ['MM/DD/YYYY', [monthPart, slashPart, dayPart, slashPart, yearPart]],
  ['DD-MM-YYYY', [dayPart, dashPart, monthPart, dashPart, yearPart]],
  ['YYYY-MM-DD', [yearPart, dashPart, monthPart, dashPart, dayPart]],
  ['DD MMM Weekday', [dayPart, textMonthGap, monthNamePart, weekdayGap, weekdayPart]],
  ['MMM DD Weekday', [monthNamePart, textMonthGap, dayPart, weekdayGap, weekdayPart]],
]) dateChoices.push({ name, children: dateRow(parts) });

const wideValues = { '0821': 999999, '0822': 199, '0823': 99999, '0826': 100, '1021': 100, '1023': 100, '0841': 100 };
const zeroValues = { '0821': 0, '0822': 0, '0823': 0, '0826': 0, '1021': 0, '1023': 0, '0841': 0 };
const upperGroup = await createGroup(upper, upperChoices, [wideValues, zeroValues]);
for (const choice of clockChoices) {
  choicePreviews.push({ name: choice.name, image: await tile(clock, choice.children) });
  await tile(clock, choice.children, { ...samples, '0a11': 2, '0911': 3, '1211': 5, '1111': 9 });
  await tile(clock, choice.children, { ...samples, '0a11': 0, '0911': 0, '1211': 0, '1111': 0 });
}
const dateGroup = await createGroup(date, dateChoices, Array.from({ length: 12 }, (_, index) => ({
  '1012': index + 1, '1812': index % 2 ? 31 : 1, '2012': index % 7, '0812': 2099,
})));
const healthGroup = await createGroup(health, healthChoices, [wideValues, zeroValues]);
const activityGroup = await createGroup(activity, activityChoices, [
  wideValues, zeroValues,
  ...[100, 104, 152, 200, 220].map((progress) => ({ '0821': progress * 100, '1021': progress })),
]);
const complicationChoiceCount = upperChoices.length + dateChoices.length + healthChoices.length + activityChoices.length;

function placeholder(slot, group) {
  const bytes = Buffer.alloc(16);
  reference(bytes, 0, group);
  bytes.writeUInt16LE(slot.x, 4);
  bytes.writeUInt16LE(slot.y, 6);
  return bytes;
}

const firstHealth = elements.get(healthIds[0]).index;
const firstActivity = elements.get(activityIds[0]).index;
const firstClock = elements.get(clockIds[0]).index;
const firstUpper = elements.get(upperIds[0]).index;
const firstDate = elements.get(dateIds[0]).index;
const removed = new Set([...healthIds, ...activityIds, ...clockIds, ...upperIds, ...dateIds].map((id) => elements.get(id).index));

const aodDigitMasks = decodeImageListBlock(aod[3][0].bytes, 0);
const aodColonMask = decodeImageBlock(aod[2][0].bytes, 0);
const aodStyles = clockChoices.map((choice) => {
  const digits = choice.children.filter(({ type }) => type === 7);
  const sourceLists = new Set(digits.map(({ index }) => findBlock(7, index).readUIntLE(8, 3)));
  assert.equal(sourceLists.size, 1, 'Clock digits must share a sprite list');
  const activeDigits = decodedList([...sourceLists][0]);
  assert.equal(activeDigits.length, aodDigitMasks.length);
  const splitDigits = activeDigits.map((digit, index) => splitWakeGlyph(digit, aodDigitMasks[index]));
  const colon = choice.children.find(({ type }) => type === 2);
  const splitColon = splitWakeGlyph(decodedImage(colon.index), aodColonMask);

  function layer(digitFrames, colonFrame) {
    return {
      digitList: append(3, encodeRgbaList(digitFrames, true).block),
      colonImage: append(2, encodeRgbaBlock(colonFrame, true).block),
    };
  }
  const frames = splitDigits.map(({ outline }) => outline);
  return {
    name: choice.name,
    frames,
    colon: splitColon.outline,
    fill: layer(splitDigits.map(({ fill }) => fill), splitColon.fill),
    outline: layer(frames, splitColon.outline),
  };
});

async function renderAod(style, simulation) {
  const digits = ['hourHigh', 'hourLow', null, 'minuteHigh', 'minuteLow'];
  const layers = await Promise.all(inspected.faces[1].elements.map(async (element, index) => ({
    input: await png(digits[index] ? style.frames[getSourceValue(digits[index], simulation)] : style.colon),
    left: element.x, top: element.y,
  })));
  return sharp({ create: { width: layout.canvas.width, height: layout.canvas.height, channels: 4, background: '#000' } }).composite(layers);
}

async function marketPreview() {
  const project = await loadProject(directory);
  const { width, height } = project.layout.canvas;
  const normalAssets = await stageThemeAssets(project, 'normal', path.join(directory, 'build', 'assets-normal'));
  const background = {
    ...project.layout.normal,
    widgets: project.layout.normal.widgets.filter((widget) => !removed.has(elements.get(widget.id)?.index)),
  };
  const slots = [[upper, upperChoices], [clock, clockChoices], [date, dateChoices], [health, healthChoices], [activity, activityChoices]];
  const nativeSources = {
    '0821': 'steps', '0822': 'heartRate', '0823': 'calories', '0826': 'stress',
    '1023': 'calorieProgress', '0841': 'battery',
    '0a11': 'hourHigh', '0911': 'hourLow', '1211': 'minuteHigh', '1111': 'minuteLow',
    '1812': 'day', '1012': 'month', '0812': 'year', '2012': 'weekday',
  };
  const sample = {
    ...DEFAULT_SIMULATION, dateTime: '2026-12-17T10:24:00', battery: 84,
    steps: 8420, stepGoal: 10000, heartRate: 72, calories: 420, calorieGoal: 620, stress: 37,
  };
  const scenes = [
    { weatherCondition: 1, temperatureC: 16, selections: ['Steps', 'Magenta time', 'DD MMM Weekday', 'Stress', 'Calories'] },
    { weatherCondition: 2, temperatureC: 11, selections: ['Calories', 'Cyan time', 'DD/MM/YYYY', 'Heart rate', 'Battery'] },
    { weatherCondition: 7, temperatureC: 8, selections: ['Battery', 'Gradient time', 'MM/DD Weekday', 'Steps', 'Calories'] },
    { weatherCondition: 14, temperatureC: -2, selections: ['Steps', 'Magenta time', 'YYYY-MM-DD', 'Heart rate', 'Battery'] },
    { weatherCondition: 4, temperatureC: 12, selections: ['Calories', 'Cyan time', 'MM/DD/YYYY', 'Battery', 'Steps'] },
    { weatherCondition: 0, temperatureC: 23, dateTime: '2026-12-17T22:41:00', selections: ['Battery', 'Gradient time', 'MMM DD Weekday', 'Calories', 'Steps'] },
  ];
  const frames = [];
  const delays = [];
  const addFrame = async (pipeline, delay) => {
    frames.push(await pipeline.flatten({ background: '#000' }).removeAlpha().raw().toBuffer());
    delays.push(delay);
  };
  // Show the actual shooting star and horizon animation on the main screen.
  const start = new Date(sample.dateTime).getTime() + 1200;
  for (let index = 0; index < 16; index++) {
    const dateTime = new Date(start + index * 200).toISOString();
    const svg = await renderThemeSvg(project, project.layout.normal, normalAssets, { ...sample, dateTime, weatherCondition: 0, temperatureC: 23 });
    await addFrame(sharp(Buffer.from(svg)), 200);
  }
  for (const [index, { selections, ...weather }] of scenes.entries()) {
    const simulation = { ...sample, ...weather };
    const values = Object.fromEntries(Object.entries(nativeSources).map(([code, source]) => [code, getSourceValue(source, simulation)]));
    values['1021'] = stepProgressPercent(simulation);
    const svg = await renderThemeSvg(project, background, normalAssets, simulation);
    const layers = await Promise.all(slots.map(async ([slot, choices], index) => {
      const choice = choices.find(({ name }) => name === selections[index]);
      assert(choice, `Unknown market preview choice: ${selections[index]}`);
      const decoded = await tile(slot, choice.previewChildren ?? choice.children, values, '#00000000');
      return { input: await png(decoded), left: slot.x, top: slot.y };
    }));
    await addFrame(sharp(Buffer.from(svg)).composite(layers), 2200);
    // Show each matching AOD after the last appearance of its clock style.
    if (!scenes.slice(index + 1).some((scene) => scene.selections[1] === selections[1])) {
      const style = aodStyles.find(({ name }) => name === selections[1]);
      await addFrame(await renderAod(style, simulation), 2200);
    }
  }
  const output = path.join(dist, 'preview-market.gif');
  await sharp(Buffer.concat(frames), { raw: { width, height: height * frames.length, channels: 3, pageHeight: height } })
    .gif({ delay: delays, loop: 0, effort: 7, dither: 0, keepDuplicateFrames: true }).toFile(output);
  console.log(`Market preview: ${output}`);
}

if (values['market-preview']) await marketPreview();

const solar = await buildSolarCorrections(previewProject, previewAssets);
const uv = await buildUvIndex(directory, solar);
const [runtime, solarSource, stepsSource, uvSource] = await Promise.all(
  ['scene-runtime.lua', 'solar-scene.lua', 'step-overflow.lua', 'uv-index.lua']
    .map((filename) => readFile(new URL(filename, import.meta.url), 'utf8')),
);
const sceneScript = luaFile('scene.lua', Buffer.from([
  runtime,
  `do\nlocal SOLAR_X, SOLAR_Y = ${solar.x}, ${solar.y}\nlocal FALLBACK_RISE, FALLBACK_SET = ${solar.sunrise}, ${solar.sunset}\n${solarSource}\nend`,
  `do\nlocal GAUGE_X, GAUGE_Y = ${stepsGauge.x}, ${stepsGauge.y}\nlocal FRAME_COUNT = ${overflowFrames}\n${stepsSource}\nend`,
  `do\nlocal UV_X, UV_Y = ${uv.x}, ${uv.y}\nlocal UV_MIN, UV_MAX = ${uv.minimum}, ${uv.maximum}\n${uvSource}\nend`,
].join('\n')));
const sceneSprites = [
  ...solar.sprites,
  ...uv.sprites,
  ...overlaySprites,
].map(([filename, bytes]) => luaFile(filename, bytes));
const previewTheme = { ...previewProject.layout.normal, widgets: previewProject.layout.normal.widgets.filter(({ id }) => !clockIds.includes(id)) };
const previewSimulation = { ...DEFAULT_SIMULATION, dateTime: '2026-12-17T10:24:00', battery: 84, steps: 8420, stepGoal: 10000, heartRate: 72, weatherCondition: 0, temperatureC: 23 };
const previewSvg = await renderThemeSvg(previewProject, previewTheme, previewAssets, previewSimulation);

// Capture the clock band's static backdrop. It fades between two sets of
// live clock widgets when the active scene starts.
const clockBackdrop = { ...previewTheme, widgets: previewTheme.widgets.filter(({ id }) => id === 'background' || id === 'landscape') };
const backdropSvg = await renderThemeSvg(previewProject, clockBackdrop, previewAssets, previewSimulation);
const clockCrop = { left: clock.x, top: clock.y, width: clock.width, height: clock.height };
const backdrop = await sharp(Buffer.from(backdropSvg)).extract(clockCrop).ensureAlpha().raw().toBuffer();
const visibleBackdrop = await sharp(Buffer.from(previewSvg)).extract(clockCrop).ensureAlpha().raw().toBuffer();
assert(backdrop.equals(visibleBackdrop), 'Wake fade clock band must have a static backdrop');

function oneShotWakeAnimation(frames) {
  const list = append(3, encodeRgbaList(frames, true).block);
  const property = Buffer.alloc(12);
  reference(property, 0, list);
  property.writeUInt16LE(wakeIntervalMs, 6);
  property.writeUInt16LE(1, 8);
  return append(4, property);
}

const clockWake = oneShotWakeAnimation(wakeFadeFrames(rgba(backdrop, clock.width, clock.height)));
const horizonFrames = await Promise.all(Array.from({ length: horizonWake.frameCount }, async (_, index) => {
  const frame = await sharp(Buffer.from(horizonWakeSvg(index))).ensureAlpha().raw().toBuffer();
  return rgba(frame, horizonWake.width, horizonWake.height);
}));
const horizonAnimation = oneShotWakeAnimation(horizonFrames);

function wakeClockElements(choice, { fill, outline }) {
  function layer({ digitList, colonImage }) {
    return choice.children.map((child) => {
      const slot = { x: clock.x + child.x, y: clock.y + child.y };
      if (child.type === 2) return placeholder(slot, colonImage);
      const property = Buffer.from(findBlock(7, child.index));
      reference(property, 8, digitList);
      return placeholder(slot, append(7, property));
    });
  }
  return [
    ...layer(fill),
    placeholder(clock, clockWake),
    ...layer(outline),
  ];
}

const clockElementsByStyle = clockChoices.map((choice, index) => wakeClockElements(choice, aodStyles[index]));
const landscapeIndex = elements.get('landscape').index;
const newElements = [];
let clockStart;
for (const element of inspected.faces[0].elements) {
  if (element.index === firstHealth) newElements.push(placeholder(health, healthGroup));
  if (element.index === firstActivity) newElements.push(placeholder(activity, activityGroup));
  if (element.index === firstClock) {
    newElements.push(placeholder(horizonWake, horizonAnimation));
    clockStart = newElements.length;
    newElements.push(...clockElementsByStyle[0]);
  }
  if (element.index === firstUpper) newElements.push(placeholder(upper, upperGroup));
  if (element.index === firstDate) newElements.push(placeholder(date, dateGroup));
  if (!removed.has(element.index)) newElements.push(normal[0][element.index].bytes);
  if (element.index === landscapeIndex) {
    newElements.push(placeholder(stepsGauge, solidStepsGauge));
    newElements.push(placeholder({ x: 0, y: 0 }, sceneScript));
  }
}
normal[0] = newElements.map((bytes, index) => ({ bytes, index, type: 0 }));

const optimization = await optimizeFaceResources(normal);
console.log('Native resource optimization:', JSON.stringify(optimization));

// Relocate existing original blocks and newly created resources. All internal
// references are section indexes, so only descriptor and header offsets change.
const pairs = [];
for (const [index, choice] of clockChoices.entries()) {
  const sections = normal.map((blocks) => [...blocks]);
  for (const [i, bytes] of clockElementsByStyle[index].entries()) {
    sections[0][clockStart + i] = { ...sections[0][clockStart + i], bytes };
  }
  const clockImage = await tile(clock, choice.children, samples, '#00000000');
  const full = await sharp(Buffer.from(previewSvg)).composite([{ input: await png(clockImage), left: clock.x, top: clock.y }]).ensureAlpha().raw().toBuffer();
  const preview = Buffer.from(encodeRgbaBlock(rgba(full, layout.canvas.width, layout.canvas.height), true).block);
  // Use the optimized wake outline in AOD so even palette conversion is shared.
  const { digitList, colonImage } = aodStyles[index].outline;
  const aodSections = aod.map((blocks) => [...blocks]);
  aodSections[2][0] = { ...aodSections[2][0], bytes: findBlock(2, colonImage.index) };
  aodSections[3][0] = { ...aodSections[3][0], bytes: findBlock(3, digitList.index) };
  pairs.push({ name: choice.name, sections, preview, aod: false }, { name: choice.name, sections: aodSections, aod: true });
}

// Every theme has its own reachable resources and globally distinct definition
// indexes (except the positional element records). Keep the themes independent
// even if firmware caches resource indexes across face records.
const nextIndex = Array(sectionCount).fill(0);
function isolateTheme(sections) {
  const output = Array.from({ length: sectionCount }, () => []);
  const mapped = new Map();
  function copyBlock(type, index) {
    const key = `${type}:${index}`;
    if (mapped.has(key)) return mapped.get(key);
    const source = sections[type].find((block) => block.index === index);
    assert(source, `Missing theme reference ${key}`);
    const bytes = Buffer.from(source.bytes);
    const target = { type, index: type === 0 || type === 5 ? index : nextIndex[type]++, bytes };
    mapped.set(key, target);
    output[type].push(target);
    const remap = (offset) => reference(bytes, offset, copyBlock(bytes[offset + 3], bytes.readUIntLE(offset, 3)));
    if (type === 0 || type === 4) remap(0);
    // Lua loads its embedded PNGs by filename instead of descriptor index.
    if (type === 5 && index === sceneScript.index) {
      for (const sprite of sceneSprites) copyBlock(5, sprite.index);
    }
    if (type === 7) {
      assert([1, 2].includes(bytes[3] >> 4), 'Unsupported theme widget class');
      remap(8);
      if ((bytes[3] >> 4) === 1 && bytes[19] === 2) remap(16);
    }
    if (type === 8) {
      const count = bytes.readUInt32LE(0);
      for (let i = 0; i < count; i++) remap(4 + 4 * i);
    }
    if (type === 9) {
      const count = bytes.readUInt16LE(40);
      remap(36);
      for (let i = 0; i < count; i++) remap(48 + 8 * i);
      remap(44 + 8 * count);
    }
    return target;
  }
  for (const element of sections[0]) copyBlock(0, element.index);
  for (const blocks of output) blocks.sort((a, b) => a.index - b.index);
  return output;
}
for (const pair of pairs) pair.sections = isolateTheme(pair.sections);

const main = Buffer.from(binary.subarray(0, headerSize));
main[6] = 1;
main[22] = 1;
main.writeUInt16LE(pairs.length, 28);
main.writeUInt16LE(6, 30); // Gear menu with named styles and complications.
main.fill(0, 40, 49);
const faceId = locale.faceId;
main.write(faceId, 40, 'ascii');
main.fill(0, 104, 164);
assert(Buffer.byteLength(locale.name) < 60);
main.write(locale.name, 104, 60, 'utf8');
// Paired long headers use the same style name and mark the sleeping face.
const headers = pairs.map(({ name, aod }) => {
  const header = Buffer.alloc(faceHeaderSize + 72);
  header.writeUInt32LE(0x80000000, 0);
  const title = locale.choiceName(name);
  assert(Buffer.byteLength(title) < 64);
  header.write(title, faceHeaderSize, 64, 'utf8');
  header.writeUInt32LE(Number(aod), faceHeaderSize + 68);
  return header;
});
const parts = [main, ...headers];
let offset = parts.reduce((sum, item) => sum + item.length, 0);
const imageOffsets = new Map();
let sharedImageBytes = 0;
for (const [index, { sections, preview }] of pairs.entries()) {
  const header = headers[index];
  const descriptorTables = [];
  for (let type = 0; type < sectionCount; type++) {
    const descriptors = Buffer.alloc(sections[type].length * 16);
    header.writeUInt32LE(sections[type].length, 8 + 8 * type);
    header.writeUInt32LE(offset, 12 + 8 * type);
    descriptorTables.push(descriptors);
    parts.push(descriptors);
    offset += descriptors.length;
  }
  const writeSection = (type) => {
    for (const [i, block] of sections[type].entries()) {
      const descriptor = descriptorTables[type];
      const start = i * 16;
      reference(descriptor, start, block);
      // Share identical image and Lua payloads. Each theme still has its own
      // descriptor indexes, properties and independently generated previews.
      const key = (type === 2 || type === 3 || type === 5)
        ? `${type}:${createHash('sha256').update(block.bytes).digest('hex')}` : undefined;
      let location = key === undefined ? undefined : imageOffsets.get(key);
      if (location === undefined) {
        if (type === 5 && offset % 4) {
          const padding = Buffer.alloc(4 - offset % 4);
          parts.push(padding);
          offset += padding.length;
        }
        location = offset;
        if (key !== undefined) imageOffsets.set(key, location);
        parts.push(block.bytes);
        offset += block.bytes.length;
      } else {
        sharedImageBytes += block.bytes.length;
      }
      descriptor.writeUInt32LE(location, start + 8);
      descriptor.writeUInt32LE(block.bytes.length, start + 12);
    }
  };
  for (const type of [0, 1, 4, 5, 6, 7, 8, 9]) writeSection(type);
  if (preview) {
    if (index === 0) main.writeUInt32LE(offset, 32);
    header.writeUInt32LE(offset, 4);
    parts.push(preview);
    offset += preview.length;
  } else header.writeUInt32LE(0, 4);
  for (const type of [2, 3]) writeSection(type);
}
const result = Buffer.concat(parts);
assert.equal(result.length, offset);
const checked = inspectWatchFace(result);
assert.equal(checked.header.id, faceId);
assert.equal(checked.header.name, locale.name);
assert.equal(checked.header.styleCount, 6);
assert.deepEqual(checked.warnings, []);
assert.equal(checked.header.faceCount, 6);
assert.equal(checked.header.namedFaces, true);
const checkedResources = new Set();
const checkedClockImages = [];
function clockSpriteOffset(face, element) {
  const type = element.referenceType === 7 ? 3 : 2;
  const index = element.details?.imageListIndex ?? element.referenceIndex;
  const sprite = face.definitions.find((definition) => definition.type === type && definition.index === index);
  assert(sprite, 'Missing clock sprite');
  return sprite.offset;
}

const expectedChoiceNames = [...upperChoices, ...dateChoices, ...healthChoices, ...activityChoices]
  .map(({ name }) => locale.choiceName(name)).sort();
for (const [index, face] of checked.faces.entries()) {
  assert.equal(face.header.name, locale.choiceName(pairs[index].name));
  assert.equal(result.readUInt32LE(face.header.offset + faceHeaderSize + 68), Number(pairs[index].aod));
  assert.equal(face.elements.filter((element) => element.referenceType === 8).length, index % 2 ? 0 : 4);
  const choiceNames = face.definitions.filter(({ type }) => type === 9)
    .map(({ offset }) => result.toString('utf8', offset, offset + 36).split('\0', 1)[0]).sort();
  assert.deepEqual(choiceNames, index % 2 ? [] : expectedChoiceNames);
  const wakeAnimations = face.elements.filter(({ referenceType, details }) => referenceType === 4 && details.repeat === 1);
  assert.equal(wakeAnimations.length, index % 2 ? 0 : 2);
  for (const animation of wakeAnimations) {
    assert.equal(animation.details.intervalMs, wakeIntervalMs);
    const wakeImages = face.definitions.find(({ type, index }) => type === 3 && index === animation.details.imageListIndex);
    const frames = decodeImageListBlock(result, wakeImages.offset);
    const isClock = animation.y === clock.y;
    assert.equal(frames.length, isClock ? wakeFrameCount : horizonWake.frameCount);
    assert(frames[0].rgba.every((channel, i) => i % 4 !== 3 || channel === (isClock ? 255 : 0)));
    assert(frames.at(-1).rgba.every((channel, i) => i % 4 !== 3 || channel === 0));
    if (isClock) {
      const sleeping = checked.faces[index + 1];
      for (const [i, aodElement] of sleeping.elements.entries()) {
        const outline = face.elements[animation.index + 1 + i];
        assert.deepEqual([outline.x, outline.y, outline.dataSource], [aodElement.x, aodElement.y, aodElement.dataSource]);
        assert.equal(clockSpriteOffset(face, outline), clockSpriteOffset(sleeping, aodElement), 'Wake outline and AOD must share their sprite');
      }
    }
  }
  for (const definition of face.definitions.filter(({ type }) => type !== 0 && type !== 5)) {
    const key = `${definition.type}:${definition.index}`;
    assert(!checkedResources.has(key), `Duplicate theme resource ${key}`);
    checkedResources.add(key);
  }
  const clockElement = face.elements.find((element) => element.x === clock.x && element.y === clock.y && element.referenceType === 7);
  const clockList = face.definitions.find((definition) => definition.type === 3 && definition.index === clockElement.details.imageListIndex);
  const zero = decodeImageListBlock(result, clockList.offset)[0];
  assert(checkedClockImages.every((image) => !Buffer.from(zero.rgba).equals(image)), 'Duplicate clock appearance');
  checkedClockImages.push(Buffer.from(zero.rgba));
}
const installFile = installFilename(previewProject.manifest.version);
await writeFile(path.join(dist, installFile), result);
await writeFile(path.join(dist, 'synthwave-angular-refined-customizable.face'), result);
console.log(`Shared ${sharedImageBytes} bytes of identical images.`);
const previewLayers = [];
let previewY = 10;
for (const choice of choicePreviews) {
  const name = locale.choiceName(choice.name);
  const options = { size: 15, fill: '#e5e9f5', weight: 500 };
  const size = 15 * Math.min(1, 149 / measureText(name, options));
  const label = textPath(name, 3, 21, { ...options, size });
  previewLayers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="155" height="30">${label}</svg>`), left: 10, top: previewY + Math.floor((choice.image.height - 30) / 2) });
  previewLayers.push({ input: await png(choice.image), left: 170, top: previewY });
  previewY += choice.image.height + 12;
}
await sharp({ create: { width: 392, height: previewY, channels: 4, background: '#191820' } })
  .composite(previewLayers).png().toFile(path.join(directory, 'build', 'preview-customization.png'));
console.log(`Customizable face built: ${result.length} bytes, 3 paired styles, 4 slots, ${complicationChoiceCount} complication choices.`);

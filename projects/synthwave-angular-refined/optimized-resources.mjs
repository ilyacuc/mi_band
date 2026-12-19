import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { decodeImageBlock, decodeImageListBlock } from '../../.toolkit/parser/imageCodec.ts';
import { encodeRgbaBlock, encodeRgbaList } from '../../.toolkit/parser/imageEncode.ts';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');

// Repeated consecutive thresholds can be omitted: the firmware selects the
// last frame whose threshold does not exceed the current source value.
function compactThresholds(sections) {
  let removed = 0;
  for (const list of sections[3]) {
    const references = sections[7].filter(({ bytes }) => bytes[11] === 3 && bytes.readUIntLE(8, 3) === list.index);
    if (!references.length || references.some(({ bytes }) => (bytes[3] & 0xf0) !== 0x20)) continue;
    if (sections[4].some(({ bytes }) => bytes[3] === 3 && bytes.readUIntLE(0, 3) === list.index)) continue;
    const count = list.bytes[1];
    if (references.some(({ bytes }) => bytes.length !== 16 + 4 * count)) continue;
    const frames = decodeImageListBlock(list.bytes, 0);
    const keep = frames.flatMap((frame, i) => i === 0 || !Buffer.from(frame.rgba).equals(frames[i - 1].rgba) ? [i] : []);
    if (keep.length === count) continue;
    for (const widget of references) {
      const property = Buffer.alloc(16 + keep.length * 4);
      widget.bytes.copy(property, 0, 0, 16);
      for (const [i, old] of keep.entries()) widget.bytes.copy(property, 16 + i * 4, 16 + old * 4, 20 + old * 4);
      widget.bytes = property;
    }
    list.bytes = Buffer.from(encodeRgbaList(keep.map((i) => frames[i]), true).block);
    removed += count - keep.length;
  }
  return removed;
}

function cropTransparentList(resource, element) {
  const frames = decodeImageListBlock(resource.bytes, 0);
  const { width, height } = frames[0];
  let left = width, top = height, right = -1, bottom = -1;
  for (const frame of frames) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (frame.rgba[(y * width + x) * 4 + 3] === 0) continue;
        left = Math.min(left, x); top = Math.min(top, y);
        right = Math.max(right, x); bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < left) return 0;
  const croppedWidth = right - left + 1, croppedHeight = bottom - top + 1;
  if (croppedWidth === width && croppedHeight === height) return 0;
  const cropped = frames.map((frame) => {
    const rgba = Buffer.alloc(croppedWidth * croppedHeight * 4);
    for (let row = 0; row < croppedHeight; row++) {
      const start = ((top + row) * width + left) * 4;
      rgba.set(frame.rgba.subarray(start, start + croppedWidth * 4), row * croppedWidth * 4);
    }
    return { width: croppedWidth, height: croppedHeight, rgba };
  });
  resource.bytes = Buffer.from(encodeRgbaList(cropped, true).block);
  element.bytes.writeInt16LE(element.bytes.readInt16LE(4) + left, 4);
  element.bytes.writeInt16LE(element.bytes.readInt16LE(6) + top, 6);
  return width * height - croppedWidth * croppedHeight;
}

function cropStandaloneAnimationsAndSun(sections) {
  let removedPixels = 0;
  for (const element of sections[0]) {
    const type = element.bytes[3];
    const index = element.bytes.readUIntLE(0, 3);
    const property = sections[type]?.find((block) => block.index === index)?.bytes;
    if (!property) continue;
    const isSun = type === 7 && property.subarray(0, 2).toString('hex') === '0811' && (property[3] & 0xf0) === 0x20;
    if (type !== 4 && !isSun) continue;
    const listIndex = property.readUIntLE(type === 4 ? 0 : 8, 3);
    const animationUsers = sections[4].filter(({ bytes }) => bytes[3] === 3 && bytes.readUIntLE(0, 3) === listIndex);
    const widgetUsers = sections[7].filter(({ bytes }) => bytes[11] === 3 && bytes.readUIntLE(8, 3) === listIndex);
    if (animationUsers.length + widgetUsers.length !== 1) continue;
    if (sections[0].filter(({ bytes }) => bytes[3] === type && bytes.readUIntLE(0, 3) === index).length !== 1) continue;
    const resource = sections[3].find((block) => block.index === listIndex);
    assert(resource);
    removedPixels += cropTransparentList(resource, element);
  }
  return removedPixels;
}

function reduceAnimationCadence(sections) {
  const changes = [];
  for (const animation of sections[4]) {
    const interval = animation.bytes.readUInt16LE(6);
    const resource = sections[3].find((item) => item.index === animation.bytes.readUIntLE(0, 3));
    const count = resource?.bytes[1];
    const targetInterval = interval === 200 && count === 60 ? 250 : interval === 500 && count === 12 ? 600 : 0;
    if (!targetInterval) continue;
    const shared = sections[4].filter(({ bytes }) => bytes.readUIntLE(0, 3) === resource.index).length !== 1 ||
      sections[7].some(({ bytes }) => bytes[11] === 3 && bytes.readUIntLE(8, 3) === resource.index);
    if (shared) continue;
    const frames = decodeImageListBlock(resource.bytes, 0);
    const duration = interval * count;
    const targetCount = duration / targetInterval;
    assert(Number.isInteger(targetCount));
    const reduced = Array.from({ length: targetCount }, (_, index) => frames[Math.floor(index * targetInterval / interval)]);
    resource.bytes = Buffer.from(encodeRgbaList(reduced, true).block);
    animation.bytes.writeUInt16LE(targetInterval, 6);
    changes.push({ interval, targetInterval, count, targetCount, duration });
  }
  return changes;
}

// Limit colour error on both black and white backgrounds so translucent glow
// and antialiasing remain visually intact. Retain the original when a palette
// exceeds the error budget or does not yield a smaller native resource.
async function quantize(frame) {
  const { width, height } = frame;
  const raw = { width, height, channels: 4 };
  const encoded = await sharp(Buffer.from(frame.rgba), { raw }).png({ palette: true, colours: 256, dither: 0, effort: 10 }).toBuffer();
  const pixels = await sharp(encoded).ensureAlpha().raw().toBuffer();
  let squareError = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const oldAlpha = frame.rgba[i + 3] / 255, newAlpha = pixels[i + 3] / 255;
    for (let c = 0; c < 3; c++) {
      const black = pixels[i + c] * newAlpha - frame.rgba[i + c] * oldAlpha;
      const white = black + (oldAlpha - newAlpha) * 255;
      const error = Math.max(Math.abs(black), Math.abs(white));
      if (error > 32) return undefined;
      squareError += error * error;
    }
  }
  if (Math.sqrt(squareError / (width * height * 3)) > 1.5) return undefined;
  return { width, height, rgba: pixels };
}

export async function optimizeFaceResources(sections) {
  const size = () => sections.flat().reduce((sum, item) => sum + item.bytes.length, 0);
  const before = size();
  const removedFrames = compactThresholds(sections);
  const animations = reduceAnimationCadence(sections);
  const croppedPixels = cropStandaloneAnimationsAndSun(sections);
  let palettes = 0;
  for (const type of [2, 3]) {
    for (const resource of sections[type]) {
      // Tiny resources, or those already using an indexed palette, benefit little.
      if (resource.bytes[0] !== 0 || resource.bytes.length < 4000) continue;
      const frames = type === 3 ? decodeImageListBlock(resource.bytes, 0) : [decodeImageBlock(resource.bytes, 0)];
      const optimized = [];
      for (const frame of frames) {
        const candidate = await quantize(frame);
        if (!candidate) break;
        optimized.push(candidate);
      }
      if (optimized.length !== frames.length) continue;
      const encoded = type === 3 ? encodeRgbaList(optimized, true) : encodeRgbaBlock(optimized[0], true);
      if (encoded.sign !== 0x10 || encoded.block.length >= resource.bytes.length) continue;
      resource.bytes = Buffer.from(encoded.block);
      palettes++;
    }
  }
  return { before, after: size(), removedFrames, croppedPixels, palettes, animations };
}

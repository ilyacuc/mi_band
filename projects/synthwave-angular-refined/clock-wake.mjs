import assert from 'node:assert/strict';

export const wakeIntervalMs = 24;
export const wakeFrameCount = 9;

export function splitWakeGlyph(active, outlineMask) {
  assert.equal(active.width, outlineMask.width);
  assert.equal(active.height, outlineMask.height);
  const fill = Buffer.alloc(active.rgba.length);
  const outline = Buffer.alloc(active.rgba.length);
  for (let pixel = 0; pixel < active.rgba.length; pixel += 4) {
    const alpha = pixel + 3;
    const activeAlpha = active.rgba[alpha];
    if (activeAlpha === 0) continue;

    // Both layers use the final pixel color. Solve for the fill opacity
    // that reproduces the active glyph when the outline is composited over it.
    const outlineAlpha = Math.min(activeAlpha, outlineMask.rgba[alpha]);
    outline[alpha] = outlineAlpha;
    fill[alpha] = outlineAlpha === 255 ? 0 : Math.round((activeAlpha - outlineAlpha) * 255 / (255 - outlineAlpha));
    if (outlineAlpha > 0) outline.set(active.rgba.subarray(pixel, alpha), pixel);
    if (fill[alpha] > 0) fill.set(active.rgba.subarray(pixel, alpha), pixel);
  }
  const { width, height } = active;
  return { fill: { width, height, rgba: fill }, outline: { width, height, rgba: outline } };
}

export function wakeFadeFrames(backdrop) {
  const { width, height } = backdrop;
  return Array.from({ length: wakeFrameCount }, (_, index) => {
    const t = index / (wakeFrameCount - 1);
    const opacity = 1 - t * t * (3 - 2 * t);
    const rgba = Buffer.from(backdrop.rgba);
    for (let alpha = 3; alpha < rgba.length; alpha += 4) rgba[alpha] = Math.round(rgba[alpha] * opacity);
    return { width, height, rgba };
  });
}

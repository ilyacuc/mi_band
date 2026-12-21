import assert from 'node:assert/strict';

export const wakeIntervalMs = 24;
export const wakeFrameCount = 19;

export function splitWakeGlyph(active, aod) {
  assert.equal(active.width, aod.width);
  assert.equal(active.height, aod.height);
  const fill = Buffer.alloc(active.rgba.length);
  const outline = Buffer.alloc(active.rgba.length);
  for (let pixel = 0; pixel < active.rgba.length; pixel += 4) {
    const activeAlpha = active.rgba[pixel + 3];
    if (activeAlpha === 0) continue;

    // Choose the closest AOD color whose source-over composite can still
    // reconstruct the original active pixel once the fade is transparent.
    const outlineAlpha = Math.min(activeAlpha, aod.rgba[pixel + 3]);
    outline[pixel + 3] = outlineAlpha;
    const remaining = activeAlpha - outlineAlpha;
    fill[pixel + 3] = remaining === 0 ? 0 : Math.round(remaining * 255 / (255 - outlineAlpha));
    for (let channel = pixel; channel < pixel + 3; channel++) {
      const activeColor = active.rgba[channel] * activeAlpha;
      const outlineColor = Math.max(activeColor - 255 * remaining,
        Math.min(activeColor, aod.rgba[channel] * outlineAlpha));
      if (outlineAlpha > 0) outline[channel] = Math.round(outlineColor / outlineAlpha);
      if (remaining > 0) fill[channel] = Math.round((activeColor - outlineColor) / remaining);
    }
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

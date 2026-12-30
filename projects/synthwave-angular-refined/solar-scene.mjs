import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { requireStagedAsset } from '../../.toolkit/builder/assets.ts';
import { renderThemeSvg } from '../../.toolkit/builder/render.ts';
import { DEFAULT_SIMULATION } from '../../.toolkit/core/index.ts';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');

export async function buildSolarCorrections(project, assets) {
  const normal = project.layout.normal;
  const sun = normal.widgets.find(({ id }) => id === 'weather-sun');
  assert(sun?.type === 'image-list' && sun.source === 'hour');
  const [night, day, sunset] = sun.items;
  assert(night.value === 0 && sunset.asset === night.asset);
  const { width, height } = requireStagedAsset(assets, day.asset);
  const bounds = { left: sun.x, top: sun.y, width, height };

  async function render(phase, weatherCondition) {
    // Include the foreground and clouds so a correction can recolor the sun
    // without covering the cloud artwork or the mountains.
    const widgets = normal.widgets
      .filter(({ id }) => ['background', 'weather-sun', 'weather-scene', 'landscape'].includes(id))
      .map((widget) => widget === sun ? { ...widget, type: 'image', asset: phase.asset } : widget);
    const svg = await renderThemeSvg(project, { ...normal, widgets }, assets, { ...DEFAULT_SIMULATION, weatherCondition });
    return sharp(Buffer.from(svg)).extract(bounds).ensureAlpha().raw().toBuffer();
  }

  function difference(target, original) {
    const overlay = Buffer.from(target);
    for (let i = 0; i < overlay.length; i += 4) {
      if (target[i] === original[i] && target[i + 1] === original[i + 1] &&
          target[i + 2] === original[i + 2] && target[i + 3] === original[i + 3]) {
        overlay[i + 3] = 0;
      }
    }
    return sharp(overlay, { raw: { width, height, channels: 4 } }).png().toBuffer();
  }

  const sprites = [];
  for (const [condition, name] of [[0, 'clear'], [1, 'partly']]) {
    const [dayPixels, nightPixels] = await Promise.all([render(day, condition), render(night, condition)]);
    const [dayOverlay, nightOverlay] = await Promise.all([
      difference(dayPixels, nightPixels), difference(nightPixels, dayPixels),
    ]);
    sprites.push([`solar-day-${name}.png`, dayOverlay], [`solar-night-${name}.png`, nightOverlay]);
  }
  return { x: sun.x, y: sun.y, sunrise: day.value * 60, sunset: sunset.value * 60, sprites };
}

import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');
const project = path.dirname(fileURLToPath(import.meta.url));

async function frame(name, width, height, art = '') {
  const asset = `assets/runtime/animation/${name}.png`;
  const target = path.join(project, asset);
  await mkdir(path.dirname(target), { recursive: true });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${art}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(target);
  return asset;
}

export async function createAnimations() {
  const starWidth = 69;
  const starHeight = 40;
  const empty = await frame('star/empty', starWidth, starHeight);
  const starFrames = await Promise.all(Array.from({ length: 8 }, (_, index) => {
    const progress = index / 7;
    const x = 54 - 42 * progress;
    const y = 7 + 23 * progress;
    const opacity = 0.3 + 0.7 * Math.sin(Math.PI * progress);
    const art = `<defs><linearGradient id="tail" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#b5ffff"/><stop offset=".35" stop-color="#ff11bb" stop-opacity=".8"/><stop offset="1" stop-color="#ff11bb" stop-opacity="0"/></linearGradient><radialGradient id="glow"><stop stop-color="#10e5ff" stop-opacity=".8"/><stop offset="1" stop-color="#10e5ff" stop-opacity="0"/></radialGradient></defs><g opacity="${opacity}"><path d="M${x} ${y} l12 -6.5" fill="none" stroke="url(#tail)" stroke-width="1.2" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="3" fill="url(#glow)"/><circle cx="${x}" cy="${y}" r="1" fill="#c7ffff"/></g>`;
    return frame(`star/${index}`, starWidth, starHeight, art);
  }));

  const horizonFrames = await Promise.all(Array.from({ length: 12 }, (_, index) => {
    const intensity = (1 - Math.cos(2 * Math.PI * index / 12)) / 2;
    const opacity = 0.05 + intensity * 0.22;
    const radiusX = 12 + intensity * 7;
    const radiusY = 7 + intensity * 4;
    const art = `<defs><radialGradient id="glow"><stop stop-color="#d9ffff" stop-opacity=".8"/><stop offset=".45" stop-color="#10e5ff" stop-opacity=".75"/><stop offset="1" stop-color="#10e5ff" stop-opacity="0"/></radialGradient></defs><ellipse cx="20" cy="13" rx="${radiusX}" ry="${radiusY}" fill="url(#glow)" opacity="${opacity}"/>`;
    return frame(`horizon/${String(index).padStart(2, '0')}`, 40, 26, art);
  }));

  return {
    star: { id: 'shooting-star', label: 'Падающая звезда', type: 'animation', x: 108, y: 106, z: 3,
      allowOverlap: true, intervalMs: 200, repeat: 0,
      frames: [...Array(12).fill(empty), ...starFrames, ...Array(40).fill(empty)] },
    horizon: { id: 'horizon-twinkle', label: 'Мерцание горизонта', type: 'animation', x: 86, y: 195, z: 6,
      allowOverlap: true, intervalMs: 500, repeat: 0, frames: horizonFrames },
  };
}

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { packageProject } from '../../.toolkit/builder/package.ts';
import { labelArt } from './label-art.mjs';
import { clockVariant, installFilename, watchFaceLocale } from './localization.mjs';

const sharp = createRequire(new URL('../../.toolkit/package.json', import.meta.url))('sharp');
const run = promisify(execFile);

async function localizeLayout(directory, layout, locale) {
  const weekday = layout.normal.widgets.find(({ id }) => id === 'weekday');
  const pulse = layout.normal.widgets.find(({ id }) => id === 'heart-rate');
  assert(weekday?.type === 'image-list' && weekday.source === 'weekday');
  assert(pulse?.type === 'number' && pulse.unitAsset);
  assert.deepEqual(weekday.items.map(({ value }) => value).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6]);

  await mkdir(path.join(directory, 'assets/runtime/ru'), { recursive: true });

  async function sprite(name, sourceAsset, text, color, baseline, inkHeight) {
    const { width, height } = await sharp(path.join(directory, sourceAsset)).metadata();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${labelArt(text, width, baseline, inkHeight, color)}</svg>`;
    const asset = `assets/runtime/ru/${name}.png`;
    await sharp(Buffer.from(svg)).png().toFile(path.join(directory, asset));
    return asset;
  }

  weekday.items = await Promise.all(weekday.items.map(async ({ value, asset }) => {
    const label = locale.weekdays[value];
    return { value, label, asset: await sprite(`weekday-${value}`, asset, label, '#cc659f', 26, 22) };
  }));
  pulse.unitAsset = await sprite('pulse-unit', pulse.unitAsset, locale.pulseUnit, '#10e5ff', 26, 17);
}

export async function buildRussianRelease(project, defaultClock = 'cyan') {
  const locale = watchFaceLocale('ru');
  const variant = clockVariant(defaultClock);
  const staging = await mkdtemp(path.join(project, '.build-ru-'));

  try {
    await cp(path.join(project, 'assets'), path.join(staging, 'assets'), { recursive: true });
    const manifest = JSON.parse(await readFile(path.join(project, 'manifest.json'), 'utf8'));
    const layout = JSON.parse(await readFile(path.join(project, 'layout.json'), 'utf8'));
    manifest.name = locale.name;
    manifest.description = 'Пейзаж в стиле synthwave с погодой, угловатыми цифрами и показателем пульса.';
    await localizeLayout(staging, layout, locale);
    await Promise.all([
      writeFile(path.join(staging, 'manifest.json'), JSON.stringify(manifest)),
      writeFile(path.join(staging, 'layout.json'), JSON.stringify(layout)),
    ]);

    await packageProject(staging);
    const { stdout } = await run(process.execPath, [
      path.join(project, 'customizable.mjs'), '--locale=ru', '--input-directory', staging, '--default-clock', defaultClock,
    ]);
    process.stdout.write(stdout);

    const dist = path.join(project, 'dist', 'ru', variant.directory);
    const filename = installFilename(manifest.version);
    await mkdir(dist, { recursive: true });
    await rename(path.join(staging, 'dist', variant.directory, filename), path.join(dist, filename));
    console.log(`Russian installation file: ${path.join(dist, filename)}`);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

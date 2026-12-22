import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SIMULATION } from '../../.toolkit/core/index.ts';
import { packageProject } from '../../.toolkit/builder/package.ts';
import { renderPreviewPng } from '../../.toolkit/builder/render.ts';

const projectDirectory = await realpath(import.meta.dirname);
const buildDirectory = path.join(projectDirectory, 'build');
const resolved = await realpath(buildDirectory).catch((error) => {
  if (error.code === 'ENOENT') return buildDirectory;
  throw error;
});
if (resolved !== buildDirectory) throw new Error('Unexpected build directory location');

const { sample } = JSON.parse(await readFile(new URL('editor.json', import.meta.url), 'utf8'));
const simulation = { ...DEFAULT_SIMULATION, ...sample };
const build = await packageProject(projectDirectory);
const { project, normalAssets, aodAssets, facePath, binPath, bytes } = build;
const { normal, aod } = project.layout;
const dist = path.dirname(binPath);

await renderPreviewPng(project, normal, normalAssets, path.join(dist, 'preview.png'), simulation);
if (aod?.enabled) {
  await renderPreviewPng(project, aod, aodAssets, path.join(dist, 'preview-aod.png'), simulation);
}

console.log(`${facePath}\n${binPath} (${bytes} bytes)`);

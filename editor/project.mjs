import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile, readdir, realpath, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { collectAssetReferences, DEFAULT_SIMULATION, layoutSchema, manifestSchema } from '../.toolkit/core/index.ts';
import { loadProject, resolveProjectAsset } from '../.toolkit/builder/project.ts';
import { validateLoadedProject } from '../.toolkit/builder/validate.ts';
import { packageProject } from '../.toolkit/builder/package.ts';
import { groupsFor, identity, normalizeTransforms, scaledSize, transformedWidget } from './model.mjs';

const sharp = createRequire(new URL('../.toolkit/package.json', import.meta.url))('sharp');
const run = promisify(execFile);
const hash = (data) => createHash('sha256').update(data).digest('hex');
const json = (data) => `${JSON.stringify(data, null, 2)}\n`;

async function optionalJson(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}

async function atomicWrite(file, data) {
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, data);
  await rename(temporary, file);
}

export async function discoverProjects(root) {
  const directory = await realpath(root);
  const projects = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(entry.name)) continue;
    const projectDir = path.join(directory, entry.name);
    if (await realpath(projectDir) !== projectDir) continue;
    try {
      const manifest = manifestSchema.parse(await optionalJson(path.join(projectDir, 'manifest.json')));
      if (!(await stat(path.join(projectDir, 'layout.json'))).isFile()) continue;
      projects.push({ id: entry.name, directory: projectDir, name: manifest.name });
    } catch (error) {
      console.warn(`Skipping ${entry.name}: ${error.message}`);
    }
  }
  return projects.sort((a, b) => a.name.localeCompare(b.name));
}

export class EditorProject {
  constructor(descriptor) {
    this.descriptor = descriptor;
    this.directory = descriptor.directory;
    this.layoutPath = path.join(this.directory, 'layout.json');
    this.statePath = path.join(this.directory, 'editor-state.json');
    this.busy = false;
  }

  async load() {
    const project = await loadProject(this.directory);
    const config = await optionalJson(path.join(this.directory, 'editor.json')) ?? {};
    const revision = hash(await readFile(this.layoutPath));
    let baseline = project.layout;
    let transforms = {};
    try {
      const saved = await optionalJson(this.statePath);
      if (saved?.revision === revision) {
        baseline = layoutSchema.parse(saved.baseline);
        transforms = saved.transforms;
      }
    } catch (error) {
      console.warn(`Editor state ignored (${this.descriptor.id}):`, error.message);
    }
    const groups = groupsFor(baseline, config.groups);
    const references = [...new Set(collectAssetReferences(baseline).map((reference) => reference.path))];
    const sizes = Object.fromEntries(await Promise.all(references.map(async (reference) => {
      const { width, height } = await sharp(resolveProjectAsset(project, reference)).metadata();
      return [reference, { width, height }];
    })));
    this.state = { project, baseline, groups, sizes, transforms: normalizeTransforms(groups, transforms), revision, sample: { ...DEFAULT_SIMULATION, ...config.sample }, weatherVariants: config.weatherVariants };
  }

  async refresh() {
    if (!this.state || (!this.busy && hash(await readFile(this.layoutPath)) !== this.state.revision)) await this.load();
  }

  async payload() {
    // Reload the manifest and editor configuration as well as the layout on
    // each project open, so a newly edited project is visible without restarting.
    if (!this.busy || !this.state) await this.load();
    const { project, baseline, groups, sizes, revision, transforms, sample, weatherVariants } = this.state;
    return { id: this.descriptor.id, manifest: project.manifest, baseline, groups, sizes, revision, transforms, sample, weatherVariants };
  }

  async asset(reference) {
    if (!this.state) await this.refresh();
    if (!Object.hasOwn(this.state.sizes, reference)) return undefined;
    return readFile(resolveProjectAsset(this.state.project, reference));
  }

  async download(extension) {
    await this.refresh();
    const output = this.state.project.manifest.output;
    if (path.basename(output) !== output || !output || !['face', 'bin'].includes(extension)) throw new Error('Invalid output filename');
    const name = `${output}.${extension}`;
    return { name, content: await readFile(path.join(this.directory, 'dist', name)) };
  }

  async materialize(transforms) {
    const { state } = this;
    const layout = structuredClone(state.baseline);
    const scaledAssets = new Map();
    const scaleAsset = (reference, transform) => {
      const { width, height } = scaledSize(state.sizes[reference], transform);
      const original = state.sizes[reference];
      if (width === original.width && height === original.height) return Promise.resolve(reference);
      const key = `${reference}:${width}x${height}`;
      if (!scaledAssets.has(key)) scaledAssets.set(key, (async () => {
        const input = await readFile(resolveProjectAsset(state.project, reference));
        const name = `${hash(input).slice(0, 20)}-${width}x${height}.png`;
        const relative = `assets/editor/${name}`;
        await mkdir(path.join(this.directory, 'assets', 'editor'), { recursive: true });
        await sharp(input).ensureAlpha().resize(width, height, { fit: 'fill' }).png().toFile(path.join(this.directory, relative));
        return relative;
      })());
      return scaledAssets.get(key);
    };
    for (const mode of ['normal', 'aod']) {
      if (mode === 'aod' && !layout.aod?.enabled) continue;
      for (const [index, original] of state.baseline[mode].widgets.entries()) {
        const group = state.groups.find((item) => item.mode === mode && item.widgetIds.includes(original.id));
        const transform = transforms[group.id] ?? identity;
        const widget = transformedWidget(original, group, transform);
        if (widget.type === 'image') widget.asset = await scaleAsset(original.asset, transform);
        if (widget.type === 'image-list') widget.items = await Promise.all(original.items.map(async (item) => ({ ...item, asset: await scaleAsset(item.asset, transform) })));
        if (widget.type === 'animation') widget.frames = await Promise.all(original.frames.map((asset) => scaleAsset(asset, transform)));
        if (widget.type === 'number') {
          const set = state.baseline.assets.digitSets[original.digitSet];
          const suffix = transform.sx === 100 && transform.sy === 100 ? '' : `-${transform.sx}x${transform.sy}`;
          widget.digitSet = `${original.digitSet}${suffix}`;
          if (suffix && !layout.assets.digitSets[widget.digitSet]) layout.assets.digitSets[widget.digitSet] = {
            digits: await Promise.all(set.digits.map((asset) => scaleAsset(asset, transform))),
            minus: await scaleAsset(set.minus, transform),
          };
          if (original.unitAsset) widget.unitAsset = await scaleAsset(original.unitAsset, transform);
        }
        layout[mode].widgets[index] = widget;
      }
    }
    return layoutSchema.parse(layout);
  }

  async build() {
    const script = path.join(this.directory, 'build.mjs');
    const customBuild = await stat(script).catch((error) => { if (error.code === 'ENOENT') return undefined; throw error; });
    if (customBuild?.isFile()) {
      await run(process.execPath, [script], { cwd: this.directory, windowsHide: true, timeout: 120000 });
    } else {
      const buildDir = path.join(this.directory, 'build');
      const resolved = await realpath(buildDir).catch((error) => { if (error.code === 'ENOENT') return buildDir; throw error; });
      if (resolved !== buildDir) throw new Error('Unexpected build directory location');
      await packageProject(this.directory);
    }
  }

  async save(input) {
    if (this.busy) throw new Error('Сборка уже выполняется.');
    this.busy = true;
    try {
      if (!this.state) await this.load();
      const { state } = this;
      if (input.revision !== state.revision || hash(await readFile(this.layoutPath)) !== state.revision) throw new Error('Макет изменился на диске. Обновите страницу.');
      const transforms = normalizeTransforms(state.groups, input.transforms);
      const layout = await this.materialize(transforms);
      const report = await validateLoadedProject({ ...state.project, layout });
      if (!report.valid) throw new Error(report.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join('\n'));
      const serialized = json(layout);
      const revision = hash(serialized);
      await atomicWrite(this.layoutPath, serialized);
      await atomicWrite(this.statePath, json({ revision, baseline: state.baseline, transforms }));
      this.state = { ...state, revision, transforms, project: { ...state.project, layout } };
      if (input.build) {
        try { await this.build(); }
        catch (error) { return { revision, issues: report.issues, buildError: error.stderr || error.message }; }
      }
      return { revision, issues: report.issues, built: Boolean(input.build) };
    } finally {
      this.busy = false;
    }
  }
}

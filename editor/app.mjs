import { identity, scaledSize, transformedWidget } from './model.mjs';
import { showsStepOverflow, stepProgressPercent } from './step-progress.mjs';
import { formatNumberValue, getSourceValue, selectImageListItem } from '/simulator.js';

const $ = (id) => document.getElementById(id);
const defaultWeather = [
  { code: 0, name: 'Ясно', temp: 23 },
  { code: 1, name: 'Переменная облачность', temp: 16 },
  { code: 2, name: 'Облачно', temp: 11 },
  { code: 7, name: 'Дождь', temp: 8 },
  { code: 14, name: 'Снег', temp: -2 },
  { code: 4, name: 'Гроза', temp: 12 },
  { code: 18, name: 'Туман', temp: 5 },
  { code: 99, name: 'Нет данных', temp: 0 },
];
const clone = (data) => structuredClone(data);
const clamp = (value, min, max) => Math.round(Math.max(min, Math.min(max, value)));
const legacyDraftKey = 'synthwave-editor-draft-v1';
let draftKey, apiBase;
let weather = defaultWeather;
const images = new Map();
const masks = new Map();
const ALPHA_THRESHOLD = 24;
const history = [];
const future = [];
let data, transforms, savedTransforms, simulation, revision;
let mode = 'normal';
let selected = 'normal:clock';
let drag;
let scheduled = false;
let focusScene;
let saving = false;
let animationEpoch = 0;
const variantViews = [];

function status(message, kind = '') {
  $('status').textContent = message;
  $('status').className = kind;
}

function dirty() {
  return JSON.stringify(transforms) !== JSON.stringify(savedTransforms);
}

function persistDraft() {
  try {
    if (dirty()) localStorage.setItem(draftKey, JSON.stringify({ revision, transforms }));
    else localStorage.removeItem(draftKey);
  } catch { /* editing still works when local storage is unavailable */ }
  if (!saving) status(dirty() ? 'Есть несохранённые изменения' : 'Макет сохранён. Можно редактировать превью.');
}

function remember() {
  history.push(clone(transforms));
  if (history.length > 100) history.shift();
  future.length = 0;
  updateHistory();
}

function updateHistory() {
  $('undo').disabled = history.length === 0;
  $('redo').disabled = future.length === 0;
}

function undo(redo = false) {
  const from = redo ? future : history;
  const to = redo ? history : future;
  if (!from.length) return;
  to.push(clone(transforms));
  transforms = from.pop();
  changed();
  updateHistory();
}

function groupById(id) { return data.groups.find((group) => group.id === id); }

function changed() {
  updateInspector();
  updateLayerPositions();
  persistDraft();
  scheduleRender();
}

function setTransform(patch, record = true) {
  const old = transforms[selected] ?? identity;
  const next = { ...old, ...patch };
  next.dx = clamp(next.dx, -999, 999);
  next.dy = clamp(next.dy, -999, 999);
  next.sx = clamp(next.sx, 25, 200);
  next.sy = clamp(next.sy, 25, 200);
  if (JSON.stringify(old) === JSON.stringify(next)) return;
  if (record) remember();
  transforms[selected] = next;
  changed();
}

function select(id) {
  if (!groupById(id)) return;
  selected = id;
  for (const button of $('layers').children) button.classList.toggle('active', button.dataset.id === id);
  updateInspector();
  scheduleRender();
}

function setMode(next) {
  mode = next;
  $('mode-normal').classList.toggle('active', mode === 'normal');
  $('mode-aod').classList.toggle('active', mode === 'aod');
  if (groupById(selected)?.mode !== mode) selected = data.groups.find((group) => group.mode === mode && group.id.endsWith(':clock'))?.id ?? data.groups.find((group) => group.mode === mode)?.id;
  buildLayers();
  updateInspector();
  scheduleRender();
}

function buildLayers() {
  $('layers').replaceChildren();
  for (const group of data.groups.filter((item) => item.mode === mode)) {
    const button = document.createElement('button');
    button.className = 'layer';
    button.dataset.id = group.id;
    button.classList.toggle('active', selected === group.id);
    const label = document.createElement('span');
    label.textContent = group.label;
    const detail = document.createElement('small');
    button.append(label, detail);
    button.addEventListener('click', () => select(group.id));
    $('layers').append(button);
  }
  updateLayerPositions();
}

function updateLayerPositions() {
  for (const button of $('layers').children) {
    const t = transforms[button.dataset.id];
    const group = groupById(button.dataset.id);
    button.lastElementChild.textContent = `${group.x + t.dx}, ${group.y + t.dy}`;
  }
}

function updateInspector() {
  const group = groupById(selected);
  if (!group) return;
  const t = transforms[group.id];
  $('selection-name').textContent = group.label;
  $('position-x').value = group.x + t.dx;
  $('position-y').value = group.y + t.dy;
  $('scale-x').value = t.sx;
  $('scale-y').value = t.sy;
  $('scale-slider').value = t.sx;
  $('scale-value').textContent = t.sx === t.sy ? `${t.sx}%` : `${t.sx}% × ${t.sy}%`;
}

function imageCommand(reference, x, y, transform) {
  return { reference, x, y, ...scaledSize(data.sizes[reference], transform) };
}

// Measure the artwork once. Transparent padding belongs to the sprite, but
// should neither intercept clicks nor affect alignment of the visible element.
function imageMask(image) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const { data: pixels } = ctx.getImageData(0, 0, width, height);
  const alpha = new Uint8Array(width * height);
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      alpha[index] = pixels[index * 4 + 3];
      if (alpha[index] < ALPHA_THRESHOLD) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }
  return { width, height, alpha, bounds: right > left ? { x: left, y: top, width: right - left, height: bottom - top } : undefined };
}

function visibleBounds(command) {
  const mask = masks.get(command.reference);
  if (!mask?.bounds) return undefined;
  const { bounds } = mask;
  const sx = command.width / mask.width;
  const sy = command.height / mask.height;
  return { x: command.x + bounds.x * sx, y: command.y + bounds.y * sy, width: bounds.width * sx, height: bounds.height * sy };
}

function commandsFor(widget, transform, sample) {
  if (widget.type === 'image') return [imageCommand(widget.asset, widget.x, widget.y, transform)];
  if (widget.type === 'animation') {
    const elapsed = Math.max(0, performance.now() - animationEpoch);
    const index = Math.floor(elapsed / widget.intervalMs) % widget.frames.length;
    return [imageCommand(widget.frames[index], widget.x, widget.y, transform)];
  }
  if (widget.type === 'image-list') {
    const value = showsStepOverflow(widget) ? stepProgressPercent(sample) : getSourceValue(widget.source, sample);
    const item = selectImageListItem(widget.items, value, widget.fallback);
    return item ? [imageCommand(item.asset, widget.x, widget.y, transform)] : [];
  }
  if (widget.type !== 'number') return [];
  const set = data.baseline.assets.digitSets[widget.digitSet];
  const text = formatNumberValue(getSourceValue(widget.source, sample), widget.digits, widget.leadingZero ?? false);
  const assets = [...text].map((character) => character === '-' ? set.minus : set.digits[Number(character)]);
  const spacing = widget.spacing ?? 0;
  const width = assets.reduce((sum, asset) => sum + scaledSize(data.sizes[asset], transform).width, 0) + Math.max(0, assets.length - 1) * spacing;
  let x = widget.x - (widget.align === 'center' ? width / 2 : widget.align === 'right' ? width : 0);
  const commands = assets.map((asset) => {
    const command = imageCommand(asset, x, widget.y, transform);
    x += command.width + spacing;
    return command;
  });
  if (widget.unitAsset) commands.push(imageCommand(widget.unitAsset, x, widget.y, transform));
  return commands;
}

function boundsFor(commands) {
  const bounds = commands.map(visibleBounds).filter(Boolean);
  if (!bounds.length) return undefined;
  const x = Math.min(...bounds.map((rect) => rect.x));
  const y = Math.min(...bounds.map((rect) => rect.y));
  const right = Math.max(...bounds.map((rect) => rect.x + rect.width));
  const bottom = Math.max(...bounds.map((rect) => rect.y + rect.height));
  return { x, y, width: right - x, height: bottom - y };
}

function selectedCommands(group) {
  const t = transforms[group.id];
  return data.baseline[group.mode].widgets
    .filter((widget) => group.widgetIds.includes(widget.id) && widget.visible !== false && widget.opacity !== 0)
    .flatMap((widget) => commandsFor(transformedWidget(widget, group, t), t, simulation));
}

function centerSelection(horizontal, vertical) {
  const group = groupById(selected);
  if (!group) return;
  const bounds = boundsFor(selectedCommands(group));
  if (!bounds) return;
  const t = transforms[group.id];
  const patch = {};
  if (horizontal) patch.dx = t.dx + (data.baseline.canvas.width - bounds.width) / 2 - bounds.x;
  if (vertical) patch.dy = t.dy + (data.baseline.canvas.height - bounds.height) / 2 - bounds.y;
  setTransform(patch);
}

function render(canvas, currentMode, sample, interactive = false) {
  const ctx = canvas.getContext('2d');
  const theme = data.baseline[currentMode];
  const widgets = [...theme.widgets].filter((widget) => widget.visible !== false && widget.opacity !== 0).sort((a, b) => a.z - b.z);
  ctx.clearRect(0, 0, 212, 520);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, 212, 520, 106);
  ctx.clip();
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, 212, 520);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const rendered = [];
  for (const original of widgets) {
    const group = data.groups.find((item) => item.mode === currentMode && item.widgetIds.includes(original.id));
    const t = transforms[group.id];
    const widget = transformedWidget(original, group, t);
    const commands = commandsFor(widget, t, sample);
    ctx.globalAlpha = widget.opacity ?? 1;
    for (const command of commands) ctx.drawImage(images.get(command.reference), command.x, command.y, command.width, command.height);
    if (interactive) rendered.push({ group: group.id, commands, bounds: boundsFor(commands) });
  }
  ctx.globalAlpha = 1;
  if (interactive && $('guides').checked) {
    ctx.strokeStyle = '#b7f9e52e';
    ctx.lineWidth = .55;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(106, 0); ctx.lineTo(106, 520);
    ctx.moveTo(0, 260); ctx.lineTo(212, 260);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const bounds = interactive ? boundsFor(rendered.filter((item) => item.group === selected).flatMap((item) => item.commands)) : undefined;
  ctx.restore();
  if (interactive && bounds) {
    $('selection-size').textContent = `${Math.round(bounds.width)} × ${Math.round(bounds.height)} px при текущих данных`;
    if ($('selection').checked) {
      ctx.strokeStyle = '#65e8d8';
      ctx.lineWidth = 1;
      ctx.strokeRect(bounds.x - 1, bounds.y - 1, bounds.width + 2, bounds.height + 2);
      ctx.fillStyle = '#65e8d8';
      ctx.fillRect(bounds.x + bounds.width - 2, bounds.y + bounds.height - 2, 6, 6);
    }
  }
  if (interactive) focusScene = { mode: currentMode, rendered };
}

function scheduleRender() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    render($('watch'), mode, simulation, true);
    for (const view of variantViews) {
      const active = view.mode === 'aod' ? mode === 'aod' : mode === 'normal' && (view.code === undefined || simulation.weatherCondition === view.code);
      view.button.classList.toggle('active', active);
      const temp = simulation.weatherCondition === view.code ? simulation.temperatureC : view.temp;
      if (view.code !== undefined) view.temperature.textContent = `${temp}°C`;
      render(view.canvas, view.mode, view.code === undefined ? simulation : { ...simulation, weatherCondition: view.code, temperatureC: temp });
    }
  });
}

function buildVariants() {
  const all = weather.length ? weather.map((variant) => ({ ...variant, mode: 'normal' })) : [{ mode: 'normal', name: 'Экран' }];
  if (data.baseline.aod?.enabled) all.push({ mode: 'aod', name: 'Always-on display' });
  for (const item of all) {
    const button = document.createElement('button');
    button.className = 'variant';
    button.title = item.name;
    const canvas = document.createElement('canvas');
    canvas.width = 212;
    canvas.height = 520;
    const caption = document.createElement('span');
    caption.className = 'caption';
    caption.textContent = item.name;
    const temperature = document.createElement('span');
    temperature.className = 'condition-temp';
    temperature.textContent = item.mode === 'aod' ? 'AOD' : item.code === undefined ? '' : `${item.temp}°C`;
    button.append(canvas, caption, temperature);
    button.addEventListener('click', () => {
      if (item.code !== undefined) {
        simulation.weatherCondition = item.code;
        simulation.temperatureC = item.temp;
        updateSimulation();
      }
      setMode(item.mode);
    });
    $('variants').append(button);
    variantViews.push({ ...item, button, canvas, temperature });
  }
}

const fields = [
  ['battery', 'battery', 0, 100], ['heart-rate', 'heartRate', 0, 250],
  ['steps', 'steps', 0, 999999], ['goal', 'stepGoal', 1, 999999], ['temperature', 'temperatureC', -99, 99],
  ['calories', 'calories', 0, 99999],
];

function updateSimulation() {
  for (const [id, key] of fields) $(id).value = simulation[key];
  $('date-time').value = simulation.dateTime.slice(0, 19);
  $('condition').value = simulation.weatherCondition;
  scheduleRender();
}

function wireSimulation() {
  for (const item of weather) $('condition').add(new Option(item.name, item.code));
  $('weather-fields').hidden = !weather.length;
  $('calories-field').hidden = !data.baseline.normal.widgets.some((widget) => widget.source === 'calories' || widget.source === 'calorieProgress');
  for (const [id, key, min, max] of fields) {
    $(id).addEventListener('input', () => {
      if ($(id).value === '') return;
      simulation[key] = clamp(Number($(id).value), min, max);
      scheduleRender();
    });
    $(id).addEventListener('change', () => { $(id).value = simulation[key]; });
  }
  $('date-time').addEventListener('input', () => {
    if ($('date-time').value) simulation.dateTime = $('date-time').value;
    scheduleRender();
  });
  $('condition').addEventListener('change', () => {
    const choice = weather.find((item) => item.code === Number($('condition').value));
    simulation.weatherCondition = choice.code;
    simulation.temperatureC = choice.temp;
    updateSimulation();
  });
  $('sample').addEventListener('click', () => { simulation = clone(data.sample); updateSimulation(); });
  $('min-values').addEventListener('click', () => {
    simulation = { ...data.sample, dateTime: '2026-01-01T00:00:00', battery: 0, heartRate: 0, steps: 0, weatherCondition: 99, temperatureC: 0 };
    updateSimulation();
  });
  $('max-values').addEventListener('click', () => {
    simulation = { ...data.sample, dateTime: '2026-12-31T23:59:00', battery: 100, heartRate: 199, steps: 123456, weatherCondition: 14, temperatureC: -25 };
    updateSimulation();
  });
}

function point(event) {
  const rect = $('watch').getBoundingClientRect();
  return { x: (event.clientX - rect.left) * 212 / rect.width, y: (event.clientY - rect.top) * 520 / rect.height };
}

function inside(bounds, p, padding = 0) {
  return bounds && p.x >= bounds.x - padding && p.x <= bounds.x + bounds.width + padding && p.y >= bounds.y - padding && p.y <= bounds.y + bounds.height + padding;
}

function paintedAt(command, p, padding) {
  const mask = masks.get(command.reference);
  if (!mask || !inside(command, p, padding)) return false;
  const left = Math.max(0, Math.floor((p.x - padding - command.x) * mask.width / command.width));
  const right = Math.min(mask.width - 1, Math.floor((p.x + padding - command.x) * mask.width / command.width));
  const top = Math.max(0, Math.floor((p.y - padding - command.y) * mask.height / command.height));
  const bottom = Math.min(mask.height - 1, Math.floor((p.y + padding - command.y) * mask.height / command.height));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (mask.alpha[y * mask.width + x] >= ALPHA_THRESHOLD) return true;
    }
  }
  return false;
}

function pickLayer(p) {
  const layers = [...focusScene.rendered].reverse().filter((layer) => !layer.group.endsWith(':background'));
  // Exact painted pixels take priority over a generous hit area around thin strokes.
  for (const padding of [0, 2]) {
    const hit = layers.find((layer) => inside(layer.bounds, p, padding) && layer.commands.some((command) => paintedAt(command, p, padding)));
    if (hit) return hit.group;
  }
  return undefined;
}

function wireCanvas() {
  const canvas = $('watch');
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !focusScene || focusScene.mode !== mode) return;
    const p = point(event);
    const group = groupById(selected);
    const commands = selectedCommands(group);
    const bounds = boundsFor(commands);
    const resize = $('selection').checked && bounds && Math.abs(p.x - bounds.x - bounds.width) < 9 && Math.abs(p.y - bounds.y - bounds.height) < 9;
    const clickTarget = pickLayer(p);
    const hitBounds = clickTarget ? boundsFor(selectedCommands(groupById(clickTarget))) : undefined;
    const selectedArea = bounds ? bounds.width * bounds.height : Infinity;
    const hitArea = hitBounds ? hitBounds.width * hitBounds.height : Infinity;
    // Keep an explicitly selected element draggable through overlap with a
    // larger layer. A click on a visible smaller element can still pick it.
    const keepSelected = inside(bounds, p, 2) && (commands.some((command) => paintedAt(command, p, 1)) || selectedArea <= hitArea);
    const target = resize || keepSelected ? selected : clickTarget;
    if (!target) return;
    select(target);
    drag = { start: p, original: clone(transforms[target]), clickTarget, resize, bounds, moved: false };
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const p = point(event);
    const dx = p.x - drag.start.x;
    const dy = p.y - drag.start.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 1) return;
    if (!drag.moved) { remember(); drag.moved = true; }
    if (drag.resize && drag.bounds) {
      const sx = drag.original.sx * (1 + dx / Math.max(1, drag.bounds.width));
      const sy = drag.original.sy * (1 + dy / Math.max(1, drag.bounds.height));
      if ($('lock-ratio').checked) {
        const change = Math.abs(dx / drag.bounds.width) >= Math.abs(dy / drag.bounds.height) ? sx : sy;
        setTransform({ sx: change, sy: change }, false);
      } else setTransform({ sx, sy }, false);
    } else setTransform({ dx: drag.original.dx + dx, dy: drag.original.dy + dy }, false);
  });
  canvas.addEventListener('pointerup', () => {
    if (drag && !drag.moved && !drag.resize && drag.clickTarget) select(drag.clickTarget);
    drag = undefined;
  });
  for (const name of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(name, () => { drag = undefined; });
  $('zoom').addEventListener('change', () => {
    const zoom = Number($('zoom').value);
    canvas.style.width = `${212 * zoom}px`;
    canvas.style.height = `${520 * zoom}px`;
    $('watch-shell').style.borderRadius = `${106 * zoom + 6}px`;
  });
  $('guides').addEventListener('change', scheduleRender);
  $('selection').addEventListener('change', scheduleRender);
}

function wireInspector() {
  $('center-x').addEventListener('click', () => centerSelection(true, false));
  $('center-y').addEventListener('click', () => centerSelection(false, true));
  $('center-both').addEventListener('click', () => centerSelection(true, true));
  for (const [id, axis] of [['position-x', 'x'], ['position-y', 'y']]) $(id).addEventListener('change', () => {
    const value = Number($(id).value);
    const group = groupById(selected);
    if (Number.isFinite(value)) setTransform({ [`d${axis}`]: value - group[axis] });
    updateInspector();
  });
  for (const [id, axis] of [['scale-x', 'sx'], ['scale-y', 'sy']]) $(id).addEventListener('change', () => {
    const value = Number($(id).value);
    if (Number.isFinite(value)) setTransform($('lock-ratio').checked ? { sx: value, sy: value } : { [axis]: value });
    updateInspector();
  });
  let sliding = false;
  $('scale-slider').addEventListener('input', () => {
    if (!sliding) { remember(); sliding = true; }
    const value = Number($('scale-slider').value);
    setTransform({ sx: value, sy: value }, false);
  });
  $('scale-slider').addEventListener('change', () => { sliding = false; });
  $('reset-one').addEventListener('click', () => setTransform(identity));
  $('reset-all').addEventListener('click', () => {
    remember();
    transforms = Object.fromEntries(data.groups.map((group) => [group.id, { ...identity }]));
    changed();
  });
  $('undo').addEventListener('click', () => undo());
  $('redo').addEventListener('click', () => undo(true));
  $('mode-normal').addEventListener('click', () => setMode('normal'));
  $('mode-aod').addEventListener('click', () => setMode('aod'));
  document.addEventListener('keydown', (event) => {
    if (event.target.matches('input, select, textarea')) return;
    if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      undo(event.shiftKey || event.key.toLowerCase() === 'y');
      return;
    }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!arrows[event.key] || !selected) return;
    event.preventDefault();
    const [dx, dy] = arrows[event.key];
    const step = event.shiftKey ? 10 : 1;
    const t = transforms[selected];
    setTransform({ dx: t.dx + dx * step, dy: t.dy + dy * step });
  });
}

async function save(build) {
  if (saving) return;
  saving = true;
  $('save').disabled = $('build').disabled = $('project-select').disabled = true;
  const snapshot = clone(transforms);
  status(build ? 'Сохранение макета и сборка .face…' : 'Сохранение макета…');
  try {
    const response = await fetch(`${apiBase}/save`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision, transforms: snapshot, build }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    revision = result.revision;
    savedTransforms = snapshot;
    if (result.buildError) status(`Макет сохранён. Ошибка сборки: ${result.buildError}`, 'error');
    else {
      const warnings = result.issues.filter((issue) => issue.severity === 'warning');
      const text = build ? 'Циферблат собран. Файлы .face и .bin готовы.' : 'Макет сохранён в layout.json.';
      status(`${text}${warnings.length ? ` Предупреждений: ${warnings.length}. ${warnings.map((issue) => issue.message).join(' · ')}` : ''}${dirty() ? ' Есть новые несохранённые изменения.' : ''}`, warnings.length ? '' : 'success');
    }
    try { if (dirty()) localStorage.setItem(draftKey, JSON.stringify({ revision, transforms })); else localStorage.removeItem(draftKey); } catch { /* optional draft */ }
  } catch (error) {
    status(error.message, 'error');
  } finally {
    saving = false;
    $('save').disabled = $('build').disabled = $('project-select').disabled = false;
  }
}

async function start() {
  const listing = await fetch('/api/projects');
  if (!listing.ok) throw new Error('Не удалось получить список проектов');
  const projects = await listing.json();
  if (!projects.length) throw new Error('В папке projects нет циферблатов');
  let lastProject;
  try { lastProject = localStorage.getItem('watch-face-editor-project'); } catch { /* optional preference */ }
  const requested = new URLSearchParams(location.search).get('project') ?? lastProject;
  const project = projects.find((item) => item.id === requested) ?? projects.find((item) => item.id === 'synthwave') ?? projects[0];
  apiBase = `/api/projects/${encodeURIComponent(project.id)}`;
  draftKey = `watch-face-editor-draft-v1:${project.id}`;
  for (const item of projects) {
    const duplicate = projects.some((other) => other.id !== item.id && other.name === item.name);
    $('project-select').add(new Option(duplicate ? `${item.name} (${item.id})` : item.name, item.id));
  }
  $('project-select').value = project.id;
  $('project-select').addEventListener('change', () => {
    persistDraft();
    location.search = `?project=${encodeURIComponent($('project-select').value)}`;
  });
  try { localStorage.setItem('watch-face-editor-project', project.id); } catch { /* optional preference */ }
  const response = await fetch(apiBase);
  if (!response.ok) throw new Error(`Не удалось загрузить макет (${response.status})`);
  data = await response.json();
  document.title = `${data.manifest.name} — редактор циферблата`;
  $('project-name').textContent = data.manifest.name;
  $('download-face').href = `${apiBase}/download/face`;
  $('download-bin').href = `${apiBase}/download/bin`;
  $('download-face').download = `${data.manifest.output}.face`;
  $('download-bin').download = `${data.manifest.output}.bin`;
  $('mode-aod').disabled = !data.baseline.aod?.enabled;
  selected = data.groups.find((group) => group.id === 'normal:clock')?.id ?? data.groups.find((group) => group.mode === 'normal')?.id;
  weather = data.baseline.normal.widgets.some((widget) => widget.source === 'weatherCondition') ? data.weatherVariants ?? defaultWeather : [];
  revision = data.revision;
  savedTransforms = clone(data.transforms);
  transforms = clone(savedTransforms);
  try {
    const stored = localStorage.getItem(draftKey) ?? (project.id === 'synthwave' ? localStorage.getItem(legacyDraftKey) : null);
    const draft = JSON.parse(stored);
    if (draft?.revision === revision) {
      transforms = Object.fromEntries(data.groups.map((group) => [group.id, draft.transforms[group.id] ?? savedTransforms[group.id]]));
      if (project.id === 'synthwave') localStorage.removeItem(legacyDraftKey);
    }
  } catch { /* optional draft */ }
  simulation = clone(data.sample);
  await Promise.all(Object.keys(data.sizes).map(async (reference) => {
    const image = new Image();
    image.src = `${apiBase}/asset/${encodeURIComponent(reference)}`;
    await image.decode();
    images.set(reference, image);
    masks.set(reference, imageMask(image));
  }));
  animationEpoch = performance.now();
  const intervals = [data.baseline.normal, data.baseline.aod].flatMap((theme) =>
    (theme?.widgets ?? []).filter((widget) => widget.type === 'animation' && widget.visible !== false).map((widget) => widget.intervalMs));
  if (intervals.length) setInterval(scheduleRender, Math.max(100, Math.min(...intervals)));
  buildLayers();
  buildVariants();
  wireInspector();
  wireSimulation();
  wireCanvas();
  updateInspector();
  updateSimulation();
  updateHistory();
  $('save').addEventListener('click', () => save(false));
  $('build').addEventListener('click', () => save(true));
  $('project-select').disabled = false;
  persistDraft();
}

start().catch((error) => { console.error(error); status(`Ошибка загрузки: ${error.message}`, 'error'); });

export const identity = { dx: 0, dy: 0, sx: 100, sy: 100 };

export function groupsFor(layout, definitionsByMode = {}) {
  const result = [];
  const add = (mode, id, label, widgets) => {
    if (!widgets.length) return;
    const { x, y } = widgets[0];
    result.push({ id: `${mode}:${id}`, mode, label, widgetIds: widgets.map((widget) => widget.id), x, y });
  };
  for (const mode of ['normal', 'aod']) {
    if (mode === 'aod' && !layout.aod?.enabled) continue;
    const widgets = layout[mode]?.widgets ?? [];
    const definitions = definitionsByMode[mode] ?? [];
    const assigned = new Set();
    for (const [id, label, ids] of definitions) {
      const members = ids.map((widgetId) => widgets.find((widget) => widget.id === widgetId && !assigned.has(widget.id))).filter(Boolean);
      add(mode, id, label, members);
      members.forEach((widget) => assigned.add(widget.id));
    }
    for (const widget of widgets) {
      if (!assigned.has(widget.id)) add(mode, widget.id, widget.label ?? widget.id, [widget]);
    }
  }
  return result;
}

export function transformedWidget(widget, group, transform) {
  const { dx, dy, sx, sy } = transform;
  const x = Math.round(group.x + dx + (widget.x - group.x) * sx / 100);
  const y = Math.round(group.y + dy + (widget.y - group.y) * sy / 100);
  const result = { ...widget, x, y };
  if (widget.type === 'number') result.spacing = Math.round((widget.spacing ?? 0) * sx / 100);
  return result;
}

export function scaledSize(size, { sx, sy }) {
  return { width: Math.max(1, Math.round(size.width * sx / 100)), height: Math.max(1, Math.round(size.height * sy / 100)) };
}

export function normalizeTransforms(groups, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid transforms');
  const result = {};
  for (const group of groups) {
    const t = input[group.id] ?? identity;
    const { dx, dy, sx, sy } = t;
    if (![dx, dy, sx, sy].every(Number.isInteger) || Math.abs(dx) > 999 || Math.abs(dy) > 999 || sx < 25 || sx > 200 || sy < 25 || sy > 200) {
      throw new Error(`Invalid position or scale for ${group.label}`);
    }
    result[group.id] = { dx, dy, sx, sy };
  }
  return result;
}

export function stepProgressPercent({ steps, stepGoal }) {
  return Math.floor(steps * 100 / Math.max(1, stepGoal));
}

export function showsStepOverflow(widget) {
  return widget.type === 'image-list' && widget.source === 'stepProgress' &&
    widget.items.some(({ value }) => value > 100);
}

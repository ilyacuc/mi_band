export const clockGradient = '<defs><linearGradient id="aodGradient" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#10cce0"/><stop offset="1" stop-color="#e34ba7"/></linearGradient></defs>';

export function gradientClockSvg(svg, filled = false, stroke = 'url(#aodGradient)') {
  const opening = svg.match(/^<svg[^>]*>/)[0];
  const transform = svg.match(/<\/defs><g transform="([^"]*)">/)[1];
  const d = svg.match(/<path d="([^"]+)" fill="url\(#clockFill\)"/)[1];
  const fill = filled ? 'url(#aodGradient)' : 'none';
  return `${opening}${clockGradient}<g transform="${transform}"><path d="${d}" fill="${fill}" fill-rule="evenodd" stroke="${stroke}" stroke-width="2" stroke-linejoin="bevel"/></g></svg>`;
}

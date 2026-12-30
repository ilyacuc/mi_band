const segmentCount = 16;
const startAngle = -68;
const endAngle = 68;
const stepAngle = (endAngle - startAngle) / segmentCount;
const halfGap = 0.82;
const thickness = 6;
const cornerStroke = 2.6;
const centerRadius = 91;
const outerRadius = centerRadius + (thickness - cornerStroke) / 2;
const innerRadius = centerRadius - (thickness - cornerStroke) / 2;
const cornerInset = 0.82;
export const gaugeSize = { width: 186, height: 74 };
export const gaugeProgressSteps = segmentCount * 2;
const overflowColor = '#cc659f';

function point(angle, radius, lower) {
  const radians = angle * Math.PI / 180;
  const x = gaugeSize.width / 2 + radius * Math.sin(radians);
  const top = 103 - radius * Math.cos(radians);
  const y = lower ? gaugeSize.height - top : top;
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

function arc(radius, angle, lower, reverse = false) {
  return `A${radius} ${radius} 0 0 ${Number(lower === reverse)} ${point(angle, radius, lower)}`;
}

function ribbon(start, end, lower, outer = outerRadius, inner = innerRadius) {
  return `M${point(start, outer, lower)} ${arc(outer, end, lower)}
    L${point(end, inner, lower)} ${arc(inner, start, lower, true)} Z`;
}

function segment(start, end, lower, color) {
  return `<path d="${ribbon(start, end, lower)}" fill="${color}" stroke="${color}" stroke-width="${cornerStroke}" stroke-linejoin="round"/>`;
}

function segmentBounds(index) {
  const cellStart = startAngle + index * stepAngle;
  return [cellStart + halfGap + cornerInset, cellStart + stepAngle - halfGap - cornerInset];
}

function gaugeDocument(lower, track, lit, red, neon = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${gaugeSize.width}" height="${gaugeSize.height}">
    <defs>
      ${lower ? '' : `<linearGradient id="neon" gradientUnits="userSpaceOnUse" x1="12" x2="174" y1="0" y2="0">
        <stop stop-color="#ff4abd"/><stop offset="1" stop-color="#79efff"/>
      </linearGradient>`}
      <filter id="halo" x="-15%" y="-30%" width="130%" height="160%">
        <feGaussianBlur stdDeviation="2.1"/>
      </filter>
    </defs>
    ${track}<g opacity=".36" filter="url(#halo)">${lit}${red}</g>${neon}${lit}${red}
  </svg>`;
}

export function lowerGaugeMaskSvg() {
  const openings = Array.from({ length: segmentCount }, (_, index) =>
    segment(...segmentBounds(index), true, '#fff')).join('');
  // Keep the gaps in the lit core and let the third-lap halo extend beyond it.
  const outer = ribbon(startAngle - 4, endAngle + 4, true, centerRadius + 11, centerRadius + 3.7);
  const inner = ribbon(startAngle - 4, endAngle + 4, true, centerRadius - 3.7, centerRadius - 11);
  const haloOpenings = `<defs><filter id="feather"><feGaussianBlur stdDeviation=".6"/></filter></defs>
    <path d="${outer} ${inner}" fill="#fff" filter="url(#feather)"/>`;
  return gaugeDocument(true, haloOpenings, openings, '');
}

function overflowGlow(start, end) {
  const path = `M${point(start, centerRadius, true)} ${arc(centerRadius, end, true)}`;
  return `<defs>
    <filter id="neon-soft" filterUnits="userSpaceOnUse" x="0" y="0" width="${gaugeSize.width}" height="${gaugeSize.height}">
      <feGaussianBlur stdDeviation="3.1"/>
    </filter>
  </defs>
  <path d="${path}" fill="none" stroke="#ff36b8" stroke-width="10" stroke-linecap="round" opacity=".92" filter="url(#neon-soft)"/>
  <path d="${path}" fill="none" stroke="#ff73d1" stroke-width="8" stroke-linecap="round" opacity=".72" filter="url(#halo)"/>`;
}

export function gaugeSvg(lower, fillRatio, { solid = false, redOnly = false } = {}) {
  const activeColor = lower ? '#42eeff' : 'url(#neon)';
  const dim = lower ? '#182b3f' : '#312039';
  const angleFor = (ratio) => startAngle + Math.max(0, Math.min(ratio, 1)) * (endAngle - startAngle);
  const fillAngle = angleFor(fillRatio);
  const redAngle = angleFor(fillRatio - 1);
  const neonAngle = angleFor(fillRatio - 2);
  const track = [];
  const active = [];
  const overflow = [];
  const highlightRadius = outerRadius + 0.15;
  const ranges = solid
    ? [[segmentBounds(0)[0], segmentBounds(segmentCount - 1)[1]]]
    : Array.from({ length: segmentCount }, (_, index) => segmentBounds(index));
  for (const [start, end] of ranges) {
    track.push(segment(start, end, lower, dim));
    if (fillAngle <= start) continue;

    const filledEnd = Math.min(end, fillAngle);
    if (lower && redAngle > start) {
      const redEnd = Math.min(end, redAngle);
      overflow.push(segment(start, redEnd, lower, overflowColor));
      if (redEnd === end) continue;
    }
    active.push(segment(start, filledEnd, lower, activeColor));
    if (!lower) {
      active.push(`<path d="M${point(start, highlightRadius, lower)} ${arc(highlightRadius, filledEnd, lower)}" fill="none" stroke="#fff4ff" stroke-width=".7" stroke-linecap="round" opacity=".55"/>`);
    }
  }
  const [neonStart] = segmentBounds(0);
  const [, neonEnd] = segmentBounds(segmentCount - 1);
  const neon = lower && neonAngle > neonStart ? overflowGlow(neonStart, Math.min(neonEnd, neonAngle)) : '';
  return gaugeDocument(lower, redOnly ? '' : track.join(''), redOnly ? '' : active.join(''), overflow.join(''), neon);
}

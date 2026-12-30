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

function ribbon(start, end, lower) {
  return `M${point(start, outerRadius, lower)} ${arc(outerRadius, end, lower)}
    L${point(end, innerRadius, lower)} ${arc(innerRadius, start, lower, true)} Z`;
}

function segment(start, end, lower, color) {
  return `<path d="${ribbon(start, end, lower)}" fill="${color}" stroke="${color}" stroke-width="${cornerStroke}" stroke-linejoin="round"/>`;
}

export function gaugeSvg(lower, fillRatio, redOnly = false) {
  const activeColor = lower ? '#42eeff' : 'url(#neon)';
  const dim = lower ? '#182b3f' : '#312039';
  const fillAngle = startAngle + Math.min(fillRatio, 1) * (endAngle - startAngle);
  const redAngle = startAngle + Math.max(0, Math.min(fillRatio - 1, 1)) * (endAngle - startAngle);
  const track = [];
  const active = [];
  const overflow = [];
  const highlightRadius = outerRadius + 0.15;
  for (let index = 0; index < segmentCount; index++) {
    const cellStart = startAngle + index * stepAngle;
    // Leave room for the round stroke so the gap and total thickness stay visible.
    const start = cellStart + halfGap + cornerInset;
    const end = cellStart + stepAngle - halfGap - cornerInset;
    track.push(segment(start, end, lower, dim));
    if (fillAngle <= cellStart + halfGap) continue;

    const filledEnd = Math.max(start + 0.01, Math.min(end, fillAngle - halfGap - cornerInset));
    if (lower && redAngle > cellStart + halfGap) {
      const redEnd = Math.max(start + 0.01, Math.min(end, redAngle - halfGap - cornerInset));
      overflow.push(segment(start, redEnd, lower, '#ff354f'));
      if (redEnd === end) continue;
    }
    active.push(segment(start, filledEnd, lower, activeColor));
    if (!lower) {
      active.push(`<path d="M${point(start, highlightRadius, lower)} ${arc(highlightRadius, filledEnd, lower)}" fill="none" stroke="#fff4ff" stroke-width=".7" stroke-linecap="round" opacity=".55"/>`);
    }
  }
  const lit = redOnly ? '' : active.join('');
  const red = overflow.join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${gaugeSize.width}" height="${gaugeSize.height}">
    <defs>
      ${lower ? '' : `<linearGradient id="neon" gradientUnits="userSpaceOnUse" x1="12" x2="174" y1="0" y2="0">
        <stop stop-color="#ff4abd"/><stop offset="1" stop-color="#79efff"/>
      </linearGradient>`}
      <filter id="halo" x="-15%" y="-30%" width="130%" height="160%">
        <feGaussianBlur stdDeviation="2.1"/>
      </filter>
    </defs>
    ${redOnly ? '' : track.join('')}<g opacity=".36" filter="url(#halo)">${lit}${red}</g>${lit}${red}
  </svg>`;
}

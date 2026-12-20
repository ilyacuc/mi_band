const segmentCount = 16;
const startAngle = -68;
const endAngle = 68;
const stepAngle = (endAngle - startAngle) / segmentCount;
const halfGap = 0.82;
const outerRadius = 94;
const innerRadius = 88;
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

export function gaugeSvg(lower, fillRatio) {
  const [first, last, dim] = lower
    ? ['#b073ff', '#42eeff', '#182b3f']
    : ['#ff4abd', '#79efff', '#312039'];
  const fillAngle = startAngle + fillRatio * (endAngle - startAngle);
  const track = [];
  const active = [];
  for (let index = 0; index < segmentCount; index++) {
    const start = startAngle + index * stepAngle + halfGap;
    const end = start + stepAngle - 2 * halfGap;
    track.push(`<path d="${ribbon(start, end, lower)}" fill="${dim}"/>`);
    if (fillAngle <= start) continue;

    const filledEnd = Math.min(end, fillAngle);
    const highlightRadius = outerRadius - 1.15;
    active.push(
      `<path d="${ribbon(start, filledEnd, lower)}" fill="url(#neon)"/>`,
      `<path d="M${point(start, highlightRadius, lower)} ${arc(highlightRadius, filledEnd, lower)}" fill="none" stroke="#fff4ff" stroke-width=".75" opacity=".55"/>`,
    );
  }
  const lit = active.join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${gaugeSize.width}" height="${gaugeSize.height}">
    <defs>
      <linearGradient id="neon" gradientUnits="userSpaceOnUse" x1="12" x2="174" y1="0" y2="0">
        <stop stop-color="${first}"/><stop offset="1" stop-color="${last}"/>
      </linearGradient>
      <filter id="halo" x="-15%" y="-30%" width="130%" height="160%">
        <feGaussianBlur stdDeviation="2.1"/>
      </filter>
    </defs>
    ${track.join('')}<g opacity=".36" filter="url(#halo)">${lit}</g>${lit}
  </svg>`;
}

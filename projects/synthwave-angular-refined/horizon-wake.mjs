export const horizonWake = { x: 0, y: 181, width: 212, height: 22, frameCount: 22 };

export function horizonWakeSvg(index) {
  const { width, height, frameCount } = horizonWake;
  const delayFrames = 5;
  const wrap = (content) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content}</svg>`;
  if (index < delayFrames || index === frameCount - 1) return wrap('');

  const progress = (index - delayFrames + 1) / (frameCount - delayFrames);
  const center = width / 2;
  const horizon = 11;
  const distance = (center + 8) * (1 - (1 - progress) ** 1.4);
  const envelope = Math.sin(progress * Math.PI) ** 0.8;
  const bloom = Math.sin(Math.min(1, progress / 0.42) * Math.PI) * 0.48;
  const pulses = [-1, 1].map((direction) => {
    const head = center + direction * distance;
    const tail = head - direction * Math.min(distance, 33);
    const gradient = direction === -1 ? 'left' : 'right';
    return `
      <linearGradient id="${gradient}" gradientUnits="userSpaceOnUse" x1="${tail}" y1="${horizon}" x2="${head}" y2="${horizon}">
        <stop stop-color="#b44ff8" stop-opacity="0"/>
        <stop offset=".65" stop-color="#3bcbff" stop-opacity=".45"/>
        <stop offset="1" stop-color="#d8fcff"/>
      </linearGradient>
      <path d="M${tail} ${horizon}H${head}" stroke="url(#${gradient})" stroke-width="1.25" opacity="${envelope * 0.72}"/>
      <ellipse cx="${head}" cy="${horizon}" rx="15" ry="5" fill="url(#head)" opacity="${envelope * 0.62}"/>
      <ellipse cx="${head}" cy="${horizon + 2.8}" rx="17" ry="2.8" fill="url(#reflection)" opacity="${envelope * 0.38}"/>
    `;
  }).join('');
  return wrap(`
    <defs>
      <radialGradient id="head">
        <stop stop-color="#deffff"/><stop offset=".35" stop-color="#42eeff" stop-opacity=".65"/>
        <stop offset="1" stop-color="#42eeff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="reflection">
        <stop stop-color="#f263d6"/><stop offset="1" stop-color="#f263d6" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="${center}" cy="${horizon}" rx="22" ry="8" fill="url(#head)" opacity="${bloom}"/>
    ${pulses}
  `);
}

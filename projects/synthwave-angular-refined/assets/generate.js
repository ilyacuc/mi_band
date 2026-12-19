const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('../../../.toolkit/node_modules/sharp');

async function main() {
  const manifest = JSON.parse(await fs.readFile(path.join(__dirname, 'manifest.json'), 'utf8'));
  for (const { svg, png, width, height } of Object.values(manifest.assets)) {
    const target = path.join(__dirname, png);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await sharp(path.join(__dirname, svg), { density: 216 })
      .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
      .png()
      .toFile(target);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

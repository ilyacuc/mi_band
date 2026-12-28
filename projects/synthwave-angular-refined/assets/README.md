# Synthwave Angular Refined — Xiaomi Smart Band 10

Editable SVG artwork and matching native-resolution PNG sprites for the 212 × 520 display. The project layout and its runtime resources are defined in the parent directory.

- `svg/` contains the editable artwork.
- `png/` contains the rasterized artwork.
- `manifest.json` records the source sprites and their dimensions.
- `previews/` and `preview.png` show the assembled design.

After editing an SVG, run `node projects/synthwave-angular-refined/assets/generate.js` from the repository root, followed by `node projects/synthwave-angular-refined/build.mjs --refresh-assets` and `node projects/synthwave-angular-refined/build.mjs`.

Run `node projects/synthwave-angular-refined/build.mjs --locale=ru` to build the Russian customizable edition from the current layout. The installation file is written to `dist/ru/` with the manifest version in its name.

The weather artwork is grouped with the temperature, above the compact mountain and horizon layer. The active design uses one heart icon and a dynamic pulse value with its unit. The clock retains chamfered italic numerals with a softened pink outline.

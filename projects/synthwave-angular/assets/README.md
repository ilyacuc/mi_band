# Synthwave Watch Face — Xiaomi Smart Band 10

Original modular recreation of the supplied design, at the device's native 212 × 520 pixel resolution.

## Files
- png/: individual native-resolution transparent RGBA PNG assets (background is opaque black).
- svg/: equivalent editable SVG sources.
- previews/: assembled watch-face examples.
- preview.png: six reference weather states at their real pixel size.
- manifest.json: positions, dimensions, stacking order and gauge frame selection.
- generate.js: generator (Node.js + sharp; no installed fonts needed).
- generate.js defines the chamfered clock glyphs and the original italic glyphs for other readouts, symbols and labels.

## Assembly
Set a 212 × 520 canvas. Render the background first. Place the weather icon before the landscape so the weather artwork can sit behind the mountain peaks. The temperature is separate from the icon. Add dynamic glyphs for the date, time, battery, pulse and steps. Align readouts using the layout in manifest.json; center battery and steps using the actual tile widths, including spaces. For the arcs, use the matching 00–25 frame (each segment is 4%). The step arc is steps divided by the user goal. Unlit segments remain visible.

Weather art includes the six reference states, plus optional dawn/day and two night variants. Sun color switching can be configured by the watch-face editor if it supports time-based conditions.

This archive is an asset pack, not a compiled or installable watch face. It does not claim compatibility with a specific custom face editor or firmware; actual data-source wiring is editor-dependent. All visible letters and digits are SVG geometry (no text elements or font dependencies). Use the PNG exports directly on the band.

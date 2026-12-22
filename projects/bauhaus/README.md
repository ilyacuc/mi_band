# Bauhaus — Mi Band 10 design assets (draft)

Original Bauhaus-inspired watch face, targeting standard Xiaomi Smart Band 10 (`o66`, 212 × 520 px). This folder is **artwork and a handoff specification**, not yet a compilable Toolkit project. No `manifest.json` or editor `layout.json` is present at the project root intentionally.

![Five assembled states](assets/preview/states.png)

![Asset overview](assets/preview/assets.png)

## Design intent

- Retain the approved asymmetrical ivory Bauhaus composition, using sparse construction lines rather than panels. The geometric time numerals are custom artwork, not a system font.
- Weather changes the entire compact landscape area, not an extra icon next to temperature. Weather art is anchored to the left edge, and temperature stays right-aligned.
- Red, yellow, and cobalt accent fills, 10 battery dots and 8 square step-progress segments. Keep icon placement and geometry consistent in each state.
- Match `assets/reference/concept.png` for artistic intent; the SVG/PNG preview is the deterministic, manually redrawn interpretation. Any differences should be reviewed before the final release.

## Assets

| Path | Contents |
| --- | --- |
| `assets/svg/time/`, `assets/png/time/` | Custom 0–9 clock digits, 42×74 px cells, and 14×74 colon. |
| `assets/{svg,png}/{battery,temperature,metrics,date}/` | Equal-cell digits, unit signs, temperature minus and degree, 7 English weekdays, BPM label. Jost Bold converted to paths; no live font dependency. |
| `assets/{svg,png}/weather/` | 15 equally-sized 130×82 transparent abstract weather tiles, including clear/partly cloudy day and night, overcast, rain, drizzle, heavy rain, thunderstorm, snow, sleet, hail, fog, wind and unknown. |
| `assets/{svg,png}/battery/` | 11 complete 212×78 gauge images with 0–10 filled circles, plus atomic dot variants. |
| `assets/{svg,png}/progress/` | Nine 148×15 eight-segment bar states with 0–8 filled squares, plus one empty and one filled square. |
| `assets/{svg,png}/icons/` | Heart and walking pictograms. |
| `assets/{svg,png}/layers/` | Static 212×520 backdrop and transparent construction lines. |
| `assets/{svg,png}/examples/` | Five fully composed example faces. |
| `assets/layout.json` | Pixel positions, layers, dimensions, palette and draft quantity-to-state rules. **Not Toolkit schema**. |
| `assets/source/generate.py` | Regenerates all editable SVGs and native-size RGBA PNGs. |
| `assets/reference/concept.png` | Approved AI concept before deterministic vector redraw. |

## Rebuild artwork

Requires Python 3, `fonttools`, and Inkscape 1.4 (or compatible) on PATH. An open-source Jost Bold font plus SIL OFL license is bundled for reproducibility. The generated graphics use outlines, so the font need not be installed.

```sh
python -m pip install fonttools
python projects/bauhaus/assets/source/generate.py
```

## Next implementation session

1. Read the repo's `MI_BAND_10_WATCH_FACE_REQUIREMENTS.md` and the existing Toolkit projects. Build proper project-root `manifest.json` and Toolkit `layout.json` for `o66`, using a unique nine-digit face ID, the assets and `assets/layout.json` as the design specification.
2. Bind 24-hour time with leading zeroes, battery percent, battery arc states (0–10), day/month and weekday, Celsius temperature with minus, weather condition artwork, heart rate, steps and step-goal percentage. Preserve the chosen layout and art direction. Use exact weather source mapping from the Toolkit; **the named weather tiles are not asserted to be native code IDs**. Include neutral fallback/missing data and verify the actual firmware's supported mappings. Default example goal is 10,000 but the real goal should use the device's step-goal percentage; use 8 segments in this design, not the older 10-segment steps default.
3. Use a black, low-lit AOD design separately rather than rendering this bright active face continuously. Decide whether to use the custom silhouettes or a simplified clock.
4. Review the render at 212×520, including 00:00, 23:59, 100% battery, negative temperature, all ten glyphs, 5-digit step count, 3-digit heart rate, missing readings, goals beyond 100%, and clipping. Current steps row is designed for up to five digits; define a 6-digit fallback (smaller type or constrained display) if required. Test on hardware with the repo's existing toolchain; no firmware binary is included yet.
5. Keep editable vectors and raster art, validate using the current Toolkit and editor, and export `.face`/`.bin` after device tests.

Design choices: manually rebuilt 0–9 shapes from the selected visual concept, thin structural lines separated from weather art, fixed-size bitmap cells, upright date typography, primary-color battery progression, custom 8-block steps progress. These differ from the original mockup only where needed for a usable, consistent sprite system; final proportions are still tunable.

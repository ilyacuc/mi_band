# Bauhaus — Xiaomi Smart Band 10

Bauhaus-inspired watch face for the standard Xiaomi Smart Band 10 (`o66`, 212 × 520 px). The project includes the editable artwork, the native Toolkit layout and active and always-on previews.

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

## Build and preview

Run the build from the repository root with Node.js 22.22+ and the Toolkit dependencies installed.

```sh
node projects/bauhaus/build.mjs
```

The build writes `dist/bauhaus.face`, `dist/bauhaus.bin`, `dist/preview.png` and `dist/preview-aod.png`. Open the project in the shared editor at [localhost:8765/?project=bauhaus](http://127.0.0.1:8765/?project=bauhaus) after starting `node editor/server.mjs`.

The active display shows 24-hour time, date and weekday, battery, weather, Celsius temperature, heart rate and up to six digits of step count. The eight blocks use the band's daily goal percentage. Clear weather switches between the day and night artwork at 06:00 and 20:00 using the band's local time. Other scenes use the reported weather code. Unknown weather and zero heart rate display a dash for the corresponding reading. AOD uses a smaller, dim geometric clock on black.

After changing the source placements or artwork, run `node projects/bauhaus/generate-layout.mjs` to recreate the native layout and its supporting sprites. This command replaces the project-root `layout.json`. A regular build uses the current layout from the editor.

The native package was built and inspected with Band 10 Toolkit. Physical band installation and firmware behavior still need verification.

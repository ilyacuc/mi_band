# Default watch face

- Use Synthwave Angular Refined unless the user specifies another watch face.

# Publishing watch face builds

- After each successful watch face build, commit the build-related changes and push them to `origin/main`.

# Delivering Synthwave Angular Refined

- For every new version, bump the project manifest version and assign a new, unused watch face ID in the customizable binary header.
- Give the user only the customizable installation file. Include the manifest version in its filename as `synthwave-angular-refined-customizable-v<VERSION>.bin`.
- Build the standard face as the input to the customizable build.
- Put the gradient clock style and its matching AOD pair first in every customizable build.

## Xiaomi Smart Band 10 data sources

- When adding or changing a watch face data source, check `toolkit-extensions/band10-dataman.json` for the Lua keys tested on a physical Band 10.
- Treat `observed` as verified on the tested device and `no-reading` as inconclusive. Use the live `healthStepTarget` from Lua when a feature needs the user's configured step goal.
- Lua `dataman` keys and native widget source IDs are separate interfaces. A verified Lua key needs an independently verified numeric ID before it can be used as a native widget source.

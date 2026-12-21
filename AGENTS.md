# Delivering Synthwave Angular Refined

- For every new version, bump the project manifest version and assign a new, unused watch face ID in the customizable binary header.
- Give the user only the customizable installation file. Include the manifest version in its filename as `synthwave-angular-refined-customizable-v<VERSION>.bin`.
- Build the standard face as the input to the customizable build.

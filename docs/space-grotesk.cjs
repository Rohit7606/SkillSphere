// Use the same local variable font as apps/web/app/layout.tsx in every artwork export.
module.exports = require('node:fs').readFileSync(
  require.resolve('@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2'),
);

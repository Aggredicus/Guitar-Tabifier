#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
test "$version" = "$(node -p "require('./manifest.json').version")"
files=(LICENSE README.md docs/RIGHTS.md index.html afterglow.svg app.js input.js view.js analyze.js core.mjs style.css)
mkdir -p release
archive="release/Guitar-Tabifier-${version}.zip"
rm -f "$archive"
zip -Xq "$archive" "${files[@]}" manifest.json background.js
unzip -tq "$archive"
node scripts/portable.mjs
(cd release && sha256sum Guitar-Tabifier.html "Guitar-Tabifier-${version}.zip" > SHA256SUMS)

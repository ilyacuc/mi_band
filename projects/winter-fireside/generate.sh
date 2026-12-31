#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p assets build
g++ -O3 -ffast-math -std=c++17 render.cpp -o build/render
ffmpeg -v error -i plate.png -vf scale=400:983:flags=lanczos -pix_fmt rgb24 -f rawvideo - >build/base.rgb
build/render <build/base.rgb >build/sequence.rgb
node sprites.mjs
ffmpeg -v error -y -framerate 10 -i build/demo-%d.png -vf 'split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle' -loop 0 preview.gif

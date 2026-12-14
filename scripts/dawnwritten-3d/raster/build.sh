#!/bin/sh
set -eu
# Regenerate the CPU worker asset at the repository root. No compiler needed at runtime.
npm exec --yes --package=assemblyscript@0.27.31 -- asc scripts/dawnwritten-3d/raster/frame.ts --runtime stub --noAssert --initialMemory 144 --maximumMemory 144 --optimize -o src/lib/server/dawnwritten/frame.wasm

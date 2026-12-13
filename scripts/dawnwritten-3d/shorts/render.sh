#!/usr/bin/env bash
# Run only trusted local storyboards. Never pass an uploaded script to Python.
set -euo pipefail
base="$(cd "$(dirname "$0")" && pwd)"
export DW_ACTING=0
preview=0
for flag in "${@:2}"; do
  case "$flag" in
    --performance) export DW_ACTING=1 ;;
    --preview) preview=1 ;;
    *) echo "Unknown option: $flag" >&2; exit 2 ;;
  esac
done
export PYTHONPATH="$base/..:${PYTHONPATH:-}"
ff="$(cd "$base/../../.." && node -p "require('@ffmpeg-installer/ffmpeg').path")"
mkdir "${1:?Specify a new output directory}"
cd "$1"
python3 -B "$base/film.py"
if [[ "$preview" == 1 ]]; then exit 0; fi
python3 -B "$base/title.py"
python3 -B "$base/music.py"
python3 -B "$base/film.py" full
"$ff" -v error -nostdin -threads 2 -i silent.mp4 -loop 1 -framerate 24 -i title.png \
  -filter_complex_threads 2 -filter_complex "[1:v]format=rgba,fade=in:st=53.62:d=1.0:alpha=1,fade=out:st=57.15:d=1.48:alpha=1[t];[0:v][t]overlay=shortest=1:enable='gte(t,53.6)',format=yuv420p[out]" \
  -map '[out]' -an -c:v libx264 -threads 3 -preset veryfast -crf 18 -movflags +faststart -t 59 picture.mp4

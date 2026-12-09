#!/bin/bash
# Assemble the v4 demo from the stills in this directory and the voice clips.
# v4 is v3 with the things v3 never showed: a market that is not a Gno.land
# question (market 17, Ethereum's next upgrade), the agent's backtest, and the
# receipts page. Scenes 1-5 and 7-8 reuse the v3 narration; scene 6 is a new
# line in the same voice.
set -e
cd "$(dirname "$0")"
SEG=segments; mkdir -p $SEG

for f in vo1.wav vo2.wav vo3.wav vo4.wav vo5.wav vo6.wav vo7.wav vo8.wav; do
  [ -f "$f" ] || { echo "missing $f"; exit 1; }
done

# mkseg <name> <vo> <image> [<image> ...]
mkseg() {
  local name=$1; local vo=$2; shift 2
  local dur
  dur=$(python3 -c "print(round(float('$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$vo")') + 0.5, 2))")
  local n=$#; local inputs=(); local filter=""; local labels=""
  local per
  per=$(python3 -c "print(round($dur/$n, 3))")
  local j=0
  for img in "$@"; do
    inputs+=(-loop 1 -i "$img")
    filter+="[$j:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x16100a,setsar=1,fps=30,trim=duration=$per,setpts=PTS-STARTPTS[v$j];"
    labels+="[v$j]"
    j=$((j+1))
  done
  filter+="${labels}concat=n=$n:v=1:a=0[v]"
  ffmpeg -y -v error "${inputs[@]}" -filter_complex "$filter" -map "[v]" -an -t "$dur" -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p $SEG/$name.mp4
  ffmpeg -y -v error -i $SEG/$name.mp4 -i "$vo" -filter_complex "[1:a]apad=whole_dur=$dur[a]" -map 0:v -map "[a]" -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a aac -shortest $SEG/${name}_av.mp4
}

mkseg "$@"

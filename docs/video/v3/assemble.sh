#!/bin/bash
# Assemble the v3 demo from the stills in this directory and the voice clips
# vo1.wav .. vo7.wav. Durations come from the clips, so a re-record only means
# re-running this. Output: tankard_demo_v3.mp4 at 1920x1080.
set -e
cd "$(dirname "$0")"
SEG=segments; mkdir -p $SEG

for f in vo1.wav vo2.wav vo3.wav vo4.wav vo5.wav vo6.wav vo7.wav; do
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
  ffmpeg -y -v error "${inputs[@]}" -filter_complex "$filter" -map "[v]" -an -t "$dur" -c:v libx264 -pix_fmt yuv420p $SEG/$name.mp4
  ffmpeg -y -v error -i $SEG/$name.mp4 -i "$vo" -filter_complex "[1:a]apad=whole_dur=$dur[a]" -map 0:v -map "[a]" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest $SEG/${name}_av.mp4
}

mkseg seg1 vo1.wav s1_board.png
mkseg seg2 vo2.wav s2_market.png
mkseg seg3 vo3.wav s2b_timeline.png
mkseg seg4 vo4.wav s3_court.png
mkseg seg5 vo5.wav s5_agent.png
mkseg seg6 vo6.wav s6_how.png
mkseg seg7 vo7.wav s7_close.png

: > concat.txt
for s in 1 2 3 4 5 6 7; do echo "file 'segments/seg${s}_av.mp4'" >> concat.txt; done
ffmpeg -y -v error -f concat -safe 0 -i concat.txt -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart tankard_demo_v3.mp4
echo "duration: $(ffprobe -v error -show_entries format=duration -of csv=p=0 tankard_demo_v3.mp4) s"
echo "DONE: $(pwd)/tankard_demo_v3.mp4"

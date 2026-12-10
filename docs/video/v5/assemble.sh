#!/bin/bash
# Assemble the v5 demo from the stills in this directory and the voice clips.
# v5 is v4 re-shot against the current app: the board tags thin markets, the bet
# panel opens on the smallest honest stake, the receipts page carries today's
# numbers and 122 tests, and scene 6's line no longer quotes a balance that
# drifts (the frame and the narration now agree without naming a figure).
# Usage: ./assemble.sh [seg1 seg2 ...]   (no args builds every scene, then joins)
set -e
cd "$(dirname "$0")"
SEG=segments; mkdir -p $SEG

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
  echo "built $name ($(ffprobe -v error -show_entries format=duration -of csv=p=0 $SEG/${name}_av.mp4)s)"
}

seg1() { mkseg seg1 vo1.wav s1_board.png; }
seg2() { mkseg seg2 vo2.wav s2_market.png s2c_market17.png; }
seg3() { mkseg seg3 vo3.wav s2b_timeline.png; }
seg4() { mkseg seg4 vo4.wav s3_court.png; }
seg5() { mkseg seg5 vo5.wav s5_agent.png s5b_backtest.png; }
seg6() { mkseg seg6 vo8.wav s8_proof.png; }
seg7() { mkseg seg7 vo6.wav s6_how.png; }
seg8() { mkseg seg8 vo7.wav s7_close.png; }

if [ $# -gt 0 ]; then
  for s in "$@"; do $s; done
  exit 0
fi

for s in seg1 seg2 seg3 seg4 seg5 seg6 seg7 seg8; do $s; done
: > concat.txt
for s in 1 2 3 4 5 6 7 8; do echo "file 'segments/seg${s}_av.mp4'" >> concat.txt; done
ffmpeg -y -v error -f concat -safe 0 -i concat.txt -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a aac -movflags +faststart tankard_demo_v5.mp4
echo "duration: $(ffprobe -v error -show_entries format=duration -of csv=p=0 tankard_demo_v5.mp4) s"

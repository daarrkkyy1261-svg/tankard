#!/bin/bash
# Tankard demo video assembly. Run after shot5a_resolve.png, shot5b_claim.png, shot5c_leaderboard.png exist.
set -e
cd "$(dirname "$0")"
SEG=segments; mkdir -p $SEG
# per-segment image list and total duration (= VO duration + 0.5s tail)
# args: segname img1:frac1 img2:frac2 ... vofile totaldur
mkseg() {
  local name=$1; local vo=$2; local dur=$3; shift 3
  local n=$#
  local inputs=(); local fc=""
  local i=0
  for img in "$@"; do inputs+=(-loop 1 -i "$img"); i=$((i+1)); done
  # build split durations
  local per=$(python3 -c "print($dur/$n)")
  local filter=""
  local vlabels=""
  for j in $(seq 0 $((n-1))); do
    filter+="[$j:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x16100a,setsar=1,fps=30,trim=duration=$per,setpts=PTS-STARTPTS[v$j];"
    vlabels+="[v$j]"
  done
  filter+="${vlabels}concat=n=$n:v=1:a=0[v]"
  ffmpeg -y -v error "${inputs[@]}" -filter_complex "$filter" -map "[v]" -an -t "$dur" -c:v libx264 -pix_fmt yuv420p $SEG/$name.mp4
  ffmpeg -y -v error -i $SEG/$name.mp4 -i "$vo" -filter_complex "[1:a]apad=whole_dur=$dur[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -shortest $SEG/${name}_av.mp4
}
mkseg seg1 vo1.wav 13.3 shot1_board.png
mkseg seg2 vo2.wav 12.0 shot2_market.png
mkseg seg3 vo3.wav 9.2 shot3a_before.png shot3b_after.png
mkseg seg4 vo4.wav 14.6 shot4a_gnoweb.png shot4b_code.png
mkseg seg5 vo5.wav 10.9 shot5a_resolve.png shot5b_claim.png shot5c_leaderboard.png
mkseg seg6 vo6.wav 6.8 shot6_closing.png
cat > concat.txt <<EOF
file 'segments/seg1_av.mp4'
file 'segments/seg2_av.mp4'
file 'segments/seg3_av.mp4'
file 'segments/seg4_av.mp4'
file 'segments/seg5_av.mp4'
file 'segments/seg6_av.mp4'
EOF
ffmpeg -y -v error -f concat -safe 0 -i concat.txt -c:v libx264 -pix_fmt yuv420p -c:a aac tankard_demo.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 tankard_demo.mp4
echo "DONE: $(pwd)/tankard_demo.mp4"

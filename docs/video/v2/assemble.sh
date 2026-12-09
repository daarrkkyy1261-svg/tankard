#!/bin/bash
set -e
cd "$(dirname "$0")"; mkdir -p seg
mkseg() { local name=$1 vo=$2; shift 2; [ -f seg/${name}_av.mp4 ] && return 0
  local d=$(python3 -c "import subprocess;print(round(float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0','$vo']))+0.6,2))")
  local n=$#; local inputs=() filter="" vl="" j=0
  for img in "$@"; do inputs+=(-loop 1 -i "$img"); done
  local per=$(python3 -c "print($d/$n)")
  for j in $(seq 0 $((n-1))); do filter+="[$j:v]scale=1920:1080,setsar=1,fps=30,trim=duration=$per,setpts=PTS-STARTPTS[v$j];"; vl+="[v$j]"; done
  filter+="${vl}concat=n=$n:v=1:a=0[v]"
  ffmpeg -y -v error "${inputs[@]}" -filter_complex "$filter" -map "[v]" -an -t "$d" -c:v libx264 -preset ultrafast -pix_fmt yuv420p seg/$name.mp4
  ffmpeg -y -v error -i seg/$name.mp4 -i "$vo" -filter_complex "[1:a]apad=whole_dur=$d[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -shortest seg/${name}_av.mp4
}





mkseg s1 vo1.wav s1_home.png
mkseg s2 vo2.wav s2_market5.png s2b_market5_timeline.png
mkseg s3 vo3.wav s3_market6.png s3b_market6_timeline.png
mkseg s4 vo4.wav s4_market7.png
mkseg s5 vo5.wav s5_gnoweb.png
mkseg s6 vo6.wav s6_leaders.png s7_create.png
mkseg s7 vo7.wav s8_closing.png
: > concat.txt; for i in 1 2 3 4 5 6 7; do echo "file 'seg/s${i}_av.mp4'" >> concat.txt; done
ffmpeg -y -v error -f concat -safe 0 -i concat.txt -c:v libx264 -pix_fmt yuv420p -c:a aac tankard_demo_v2.mp4
ffprobe -v error -show_entries format=duration,size -of csv=p=0 tankard_demo_v2.mp4

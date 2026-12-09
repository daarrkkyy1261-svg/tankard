#!/bin/bash
# One-pass segment: <name> <vo.wav> <image> [<image> ...]. Video from the
# stills, audio from the clip padded to the same length, both in one encode so
# the whole cut assembles quickly and every segment carries identical params
# (which lets the final concat copy the streams instead of re-encoding them).
set -e
name=$1; vo=$2; shift 2
dur=$(python3 -c "print(round(float('$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$vo")') + 0.5, 2))")
n=$#; per=$(python3 -c "print(round($dur/$n, 3))")
inputs=(); filter=""; labels=""; j=0
for img in "$@"; do
  inputs+=(-loop 1 -t "$per" -i "$img")
  filter+="[$j:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x16100a,setsar=1,fps=30[v$j];"
  labels+="[v$j]"; j=$((j+1))
done
filter+="${labels}concat=n=$n:v=1:a=0[v]"
ffmpeg -y -v error "${inputs[@]}" -i "$vo" \
  -filter_complex "$filter;[${n}:a]apad=whole_dur=$dur,aformat=sample_rates=48000:channel_layouts=mono[a]" \
  -map "[v]" -map "[a]" -t "$dur" \
  -c:v libx264 -preset veryfast -crf 22 -pix_fmt yuv420p -c:a aac -b:a 96k -ar 48000 segments/${name}.mp4
echo "$name $(ffprobe -v error -show_entries format=duration -of csv=p=0 segments/${name}.mp4)"

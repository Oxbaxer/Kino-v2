#!/bin/sh
# Test pictures only: one film any screen reads, one that must be converted, one that is not shared, and a big catalogue.
set -e
F="/usr/lib/jellyfin-ffmpeg/ffmpeg -v error -y"
S="/media/Partages"; P="/media/Prives"
mkdir -p "$S/Essai Direct (2026) [tmdbid-900001]" "$S/Essai Conversion (2026) [tmdbid-900002]" "$P/Essai Prive (2026) [tmdbid-900003]"
$F -f lavfi -i "testsrc2=size=1920x1080:rate=24,noise=alls=30:allf=t" -f lavfi -i anullsrc=r=48000:cl=stereo -t 240 -c:v libx264 -preset ultrafast -b:v 12M -maxrate 12M -bufsize 24M -pix_fmt yuv420p -g 48 -c:a aac -movflags +faststart "$S/Essai Direct (2026) [tmdbid-900001]/Essai Direct (2026).mp4" &
i=0; while [ $i -lt 60 ]; do printf '%d\n00:%02d:%02d,000 --> 00:%02d:%02d,500\nLigne %d\n\n' $((i+1)) $((i*2/60)) $((i*2%60)) $((i*2/60)) $((i*2%60+1)) $((i+1)); i=$((i+1)); done > /tmp/s.srt
$F -f lavfi -i testsrc2=size=1280x720:rate=24 -f lavfi -i anullsrc=r=48000:cl=5.1 -i /tmp/s.srt -t 120 -c:v libx265 -x265-params log-level=error -preset ultrafast -pix_fmt yuv420p10le -c:a ac3 -c:s srt -metadata:s:s:0 language=fre "$S/Essai Conversion (2026) [tmdbid-900002]/Essai Conversion (2026).mkv" &
$F -f lavfi -i testsrc2=size=320x180:rate=24 -t 4 -c:v libx264 -preset ultrafast -pix_fmt yuv420p /media/petit.mp4
cp /media/petit.mp4 "$P/Essai Prive (2026) [tmdbid-900003]/Essai Prive (2026).mp4"
N=${CATALOGUE:-400}; i=1
while [ $i -le $N ]; do d="$S/Titre $i ($((1950+i%75))) [tmdbid-$i]"; mkdir -p "$d"; ln -f /media/petit.mp4 "$d/Titre $i ($((1950+i%75))).mp4"; i=$((i+1)); done
wait
du -sh /media; ls "$S" | wc -l

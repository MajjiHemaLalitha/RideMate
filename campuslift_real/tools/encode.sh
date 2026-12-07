set -e
cd /home/claude/build/out
A=/home/claude/build/site_assets
ffmpeg -loglevel error -y -framerate 24 -i frames/f%04d.jpg -c:v libx264 -pix_fmt yuv420p -crf 22 -preset slow -movflags +faststart $A/film/campuslift-dawn-commute.mp4
ffmpeg -loglevel error -y -framerate 24 -i frames/f%04d.jpg -c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 -vf scale=1280:720 $A/film/campuslift-dawn-commute.webm
rm -rf $A/film/seq && mkdir -p $A/film/seq
for i in $(seq 0 2 239); do n=$(printf "%04d" $i); o=$(printf "%03d" $((i/2))); ffmpeg -loglevel error -y -i frames/f$n.jpg -vf scale=1280:720 -c:v libwebp -quality 68 $A/film/seq/$o.webp; done
ffmpeg -loglevel error -y -i frames/f0000.jpg -vf scale=1600:900 -q:v 3 $A/film/poster.jpg
for n in pickup campus night route; do ffmpeg -loglevel error -y -i still-$n.png -vf scale=1800:-1 -c:v libwebp -quality 74 $A/img/still-$n.webp; done
rm -rf /home/claude/campuslift_v3/assets/film/seq; cp -r $A/film/* /home/claude/campuslift_v3/assets/film/; cp $A/img/* /home/claude/campuslift_v3/assets/img/
du -sh $A/film

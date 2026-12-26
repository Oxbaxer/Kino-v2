// Kino updater: is there a graphics chip that really converts videos? A chip can be listed and still refuse to work (some
// NAS, Docker on Windows), so a short video is converted in a throwaway container before the server is touched.

/** What the server calls each codec, and the profile that says the chip reads it. « 10 »: the same in 10 bits (4K, HDR). */
const PROFILES = {
  h264: "VAProfileH264High", hevc: "VAProfileHEVCMain", hevc10: "VAProfileHEVCMain10", mpeg2video: "VAProfileMPEG2Main",
  vc1: "VAProfileVC1Advanced", vp8: "VAProfileVP8Version0_3", vp9: "VAProfileVP9Profile0", vp910: "VAProfileVP9Profile2", av1: "VAProfileAV1Profile0",
};

/**
 * Shell, run in the server's image with /dev/dri. Tries Quick Sync, then VA-API (older chips), each the usual way then in
 * low power (all that some recent chips have). Prints « KINO_CHIP type mode device codecs [hdr] » for the first that converts,
 * « hdr » when it also adapts HDR colours (OpenCL).
 */
export const CHIP_PROBE = `F=\${KINO_FFMPEG:-/usr/lib/jellyfin-ffmpeg}
D=\${KINO_DRI:-/dev/dri}
convert() {
  type=$1; dev=$2; shift 2
  if [ "$type" = qsv ]; then
    set -- -init_hw_device "vaapi=va:$dev,driver=iHD" -init_hw_device qsv=hw@va -filter_hw_device hw -f lavfi -i testsrc2=s=1280x720:r=25:d=1 -vf format=nv12,hwupload=extra_hw_frames=16 -c:v h264_qsv "$@"
  else
    set -- -init_hw_device "vaapi=hw:$dev" -filter_hw_device hw -f lavfi -i testsrc2=s=1280x720:r=25:d=1 -vf format=nv12,hwupload -c:v h264_vaapi "$@"
  fi
  timeout 20 "$F/ffmpeg" -v error "$@" -b:v 2M -maxrate 2M -bufsize 4M -f null - </dev/null >/dev/null 2>&1
}
codecs() {
  "$F/vainfo" --display drm --device "$1" 2>/dev/null | awk '/VAEntrypointVLD/ { sub(/:.*/, ""); gsub(/[ \\t]/, ""); seen[$0] = 1 }
    END { out = ""; ${Object.entries(PROFILES).map(([id, profile]) => `if ("${profile}" in seen) out = out ",${id}";`).join(" ")} print substr(out, 2) }'
}
hdr() {
  timeout 20 "$F/ffmpeg" -v error -init_hw_device "vaapi=va:$1" -init_hw_device opencl=ocl@va -filter_hw_device ocl -f lavfi -i testsrc2=s=1280x720:r=25:d=1 \
    -vf setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc,format=p010,hwupload,tonemap_opencl=format=nv12:p=bt709:t=bt709:m=bt709:tonemap=bt2390:peak=100:desat=0,hwdownload,format=nv12 \
    -f null - </dev/null >/dev/null 2>&1 && echo " hdr"
}
for type in qsv vaapi; do
  for dev in "$D"/renderD*; do
    [ -e "$dev" ] || continue
    mode=""
    if convert $type "$dev"; then mode=full; elif convert $type "$dev" -low_power 1; then mode=low; fi
    [ -z "$mode" ] || { echo "KINO_CHIP $type $mode \${dev##*/} $(codecs "$dev")$(hdr "$dev")"; exit 0; }
  done
done
exit 1
`;

/** The chip a job found, from its log: { type, lowPower, device, codecs, hdr }, or null. */
export function chipOf(lines) {
  const found = lines.map((l) => /^KINO_CHIP (qsv|vaapi) (full|low) (renderD\d{1,3}) ?([a-z0-9,]*)( hdr)?$/.exec(l.trim())).filter(Boolean).pop();
  if (!found) return null;
  return { type: found[1], lowPower: found[2] === "low", device: `/dev/dri/${found[3]}`, codecs: found[4].split(",").filter((c) => Object.hasOwn(PROFILES, c)), hdr: Boolean(found[5]) };
}

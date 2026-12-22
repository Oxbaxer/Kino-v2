// Generate local calibration clips in the lab only. Never replace an existing file.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cwd = fileURLToPath(new URL('.',import.meta.url));
function run(args,input) {
  return execFileSync('docker',['compose','--env-file','empty.env','-p','kino-v2-lab','-f','compose.yaml',...args],{cwd,input,maxBuffer:16000000});
}
const config=JSON.parse(run(['config','--format','json']));
const media=config.services.requests.volumes.find(v=>v.target==='/media');
if(media.type!=='volume' || config.volumes[media.source].name!=='kino-v2-lab_media') throw Error('Expected isolated media volume');
const write = `
const fs = require('node:fs');
const path = require('node:path');
const file = process.argv[1];
const dir = path.dirname(file);
fs.mkdirSync(dir,{recursive:true});
if(fs.realpathSync(dir)!==dir) throw Error('Unexpected media path');
const clip = fs.readFileSync(0);
try { fs.writeFileSync(file,clip,{flag:'wx'}); }
catch(e) { if(e.code!=='EEXIST') throw e; }
console.log(file,fs.statSync(file).size);
`;
const extended=process.argv.includes('--extended');
const longFile='/media/Films/Kino Projection (2026)/Kino Projection (2026)';
const chapters=';FFMETADATA1\n'+['Ouverture','Intervalle','Final'].map((name,i)=>
  '[CHAPTER]\nTIMEBASE=1/1000\nSTART='+i*80000+'\nEND='+(i+1)*80000+'\ntitle='+name+'\n').join('');
if(extended) {
  const subs=Array.from({length:24},(_,i)=>{
    const stamp=s=>new Date(s*1000).toISOString().slice(11,19)+',000';
    return (i+1)+'\n'+stamp(i*10)+' --> '+stamp(i*10+8)+'\nKino · Essai '+(i+1)+'\n\n';
  }).join('');
  run(['exec','-T','requests','node','-e',write,longFile+'.fr.srt'],subs);
}
for (const [file,pattern,long,seconds] of extended ? [
  ['/media/Films/Kino Entracte (2026)/Kino Entracte (2026).mp4','smptebars',false,'720'],
  [longFile+'.mp4','smptebars',true],
  ['/media/Series/Kino Essais/Season 01/Kino Essais S01E02.mp4','smptebars']
] : [
  ['/media/Films/Kino Lab (2026)/Kino Lab (2026).mp4','smptebars'],
  ['/media/Series/Kino Essais/Season 01/Kino Essais S01E01.mp4','testsrc2']
]) {
  const clip=run(['exec','-T','kino','/usr/lib/jellyfin-ffmpeg/ffmpeg','-v','error',
    '-f','lavfi','-i',pattern+'=size=640x360:rate=24','-f','lavfi','-i','anullsrc=r=48000:cl=stereo',
    ...(long?['-f','ffmetadata','-i','pipe:0','-map','0:v','-map','1:a','-map_chapters','2','-metadata:s:a:0','language=fra']:[]),
    '-t',seconds || (long?'240':'30'),'-c:v','libx264','-threads','2','-preset','veryfast','-crf','28','-pix_fmt','yuv420p',
    '-c:a','aac','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1'],long?chapters:undefined);
  console.log(run(['exec','-T','requests','node','-e',write,file],clip).toString().trim());
  console.log(run(['exec','-T','kino','/usr/lib/jellyfin-ffmpeg/ffprobe','-v','error',
    '-show_entries','format=duration','-of','csv=p=0',file]).toString().trim(),'seconds');
}

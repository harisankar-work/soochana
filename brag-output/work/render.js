const { chromium } = require('playwright'); const {spawn}=require('child_process');
const W='/home/user/soochana/brag-output/work/';
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1920,height:1080}});
 await p.goto('file://'+W+'comp.html'); await p.evaluate(()=>document.fonts.ready); await p.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth));
 if(only){ for(const t of only){await p.evaluate(t=>render(t),t); await p.screenshot({path:W+`still-${t}.png`});} await b.close(); return; }
 const ff=spawn('ffmpeg',['-y','-f','image2pipe','-framerate','30','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-preset','medium',W+'video-silent.mp4'],{stdio:['pipe','inherit','inherit']});
 const N=630;
 for(let i=0;i<N;i++){await p.evaluate(t=>render(t),i/30); const buf=await p.screenshot({type:'png'}); if(!ff.stdin.write(buf)) await new Promise(r=>ff.stdin.once('drain',r));}
 ff.stdin.end(); await new Promise(r=>ff.on('close',r)); await b.close();
})();

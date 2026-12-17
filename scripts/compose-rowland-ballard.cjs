// Offline composition. Pass a reviewed facility manifest, the gym's raised
// badge file and an output folder. Needs @napi-rs/canvas 0.1.80 and FFmpeg.
// Nothing in this renderer changes a live assignment or the original artwork.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { createCanvas, loadImage, GlobalFonts, Path2D } = require('@napi-rs/canvas');

const [manifest, art, dest, mode] = process.argv.slice(2);
const kit = JSON.parse(fs.readFileSync(manifest, 'utf8'));
const { title, footage } = kit.render;
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
// Source-specific edits. The wider sweep has a baked dissolve near 5s.
const edits = {
  '51aa78b4e69987a88275ff64f73f4c498186d8705d094ff1ead3293035788baf': { start: 330, frames: 540, direction: 1, title: 'ATASCOCITA' },
  'f3c54edd7dc25ad331837ea16bcf6704df0bd6d03b5f60e376f3aef20374aed5': { start: 0, frames: 612, direction: -1, title: 'KINGWOOD' }
};
const shot = edits[hash(footage)];
if (!shot || shot.title !== title || hash(art) !== '1668b7f839c02e5e60a6494f13b8f952613e1f29a450b85983a6c0d6a8637b99') {
  throw new Error('Review the footage, location and artwork before applying these masks');
}
const font = path.resolve(__dirname, '../public/fonts/barlowcondensed/BarlowCondensed-Bold.ttf');
if (!GlobalFonts.registerFromPath(font, 'RBDisplay')) throw new Error('Missing display typeface');
const W = 1920, H = 1080, fps = 60, duration = 10, N = fps * duration;
const out = path.join(dest, kit.gymCode + '-Facility-Brand-Intro');
fs.mkdirSync(dest, { recursive: true });
const clamp = x => Math.max(0, Math.min(1, x));
function ramp(t, a, b) {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}
const bell = (t, center, width) => Math.exp(-(((t - center) / width) ** 2));
const layer = (w, h, draw) => {
  const canvas = createCanvas(w, h);
  draw(canvas.getContext('2d'));
  return canvas;
};
const gradient = (g, colors) => {
  for (const [stop, color] of colors) g.addColorStop(stop, color);
  return g;
};
function glow(c, x, y, r, color, strength) {
  if (strength < .002) return;
  c.save();
  c.globalAlpha *= strength;
  c.fillStyle = gradient(c.createRadialGradient(x, y, 0, x, y, r), [[0,color],[.3,color+'69'],[1,color+'00']]);
  c.fillRect(x-r, y-r, 2*r, 2*r);
  c.restore();
}
function glint(c, x, y, r, a, color) {
  if (a < .003) return;
  c.save();
  c.translate(x, y);
  c.globalAlpha *= a;
  c.globalCompositeOperation = 'lighter';
  glow(c, 0, 0, r*.66, color, .72);
  c.fillStyle = gradient(c.createLinearGradient(-r,0,r,0), [[0,color+'00'],[.5,'#ffffff'],[1,color+'00']]);
  c.rotate(-.12);
  for (const scale of [1, .45]) {
    c.scale(scale, 1);
    c.beginPath();
    c.moveTo(-r,0); c.lineTo(0,-2.5); c.lineTo(r,0); c.lineTo(0,2.5); c.closePath();
    c.fill();
    c.rotate(Math.PI/2);
  }
  c.restore();
}

// Only the bead and its existing shadow are masked. Crossfading to the
// untouched badge puts every edge, highlight and bevel back in its place.
const texas = new Path2D('M142 48H245V112Q284 122 301 135Q333 124 354 135L370 140Q379 143 379 158L379 182C379 196 398 195 396 228Q396 253 370 269C337 288 309 295 314 328C317 348 325 373 294 376Q272 378 245 365Q231 358 227 333C220 295 174 263 139 296Q121 289 106 257C94 232 63 223 59 189Q56 175 72 175H142Z');
function badgeLayers(badge) {
  const under = layer(1254,1254,c => {
    c.drawImage(badge, 0, 0);
    c.translate(390,375);
    // Extend the bottom dividing seam until Texas takes its place. Keep
    // this temporary backing inside the white enamel of the monogram.
    const enamel = new Path2D('M125 23H274V83L362 112L362 143L407 143V260H362V319L332 318L329 391L272 398L207 364L175 321L122 326L36 202L65 177L78 167H125Z');
    c.fillStyle = gradient(c.createLinearGradient(85,70,330,340),[[0,'#f8f8f9'],[.8,'#f3f3f4'],[1,'#f2f2f3']]);
    c.fill(enamel);
    const divider = new Path2D('M203 43L226 67V405L203 381Z');
    c.fillStyle = gradient(c.createLinearGradient(202,0,227,0),
      [[0,'#693600'],[.13,'#ffe884'],[.19,'#fffcdf'],[.32,'#864900'],[.36,'#0d0d17'],
       [.61,'#0d0d17'],[.65,'#864900'],[.73,'#ffd960'],[.89,'#fffcdf'],[1,'#693600']]);
    c.fill(divider);
    c.strokeStyle='#784300'; c.lineWidth=1.3; c.stroke(divider);
  });
  const center = layer(1254,1254,c => {
    c.translate(390,375);
    c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.lineWidth = 10;
    c.fill(texas); c.stroke(texas);
    c.globalCompositeOperation = 'source-in';
    c.drawImage(badge,-390,-375);
  });
  const shine = layer(1254,1254,c => {
    c.drawImage(badge,0,0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = gradient(c.createLinearGradient(0,0,1254,0),[[0,'#78c5ff'],[.5,'#ffffff'],[1,'#8bd3ff']]);
    c.fillRect(0,0,1254,1254);
  });
  return { under,center,shine };
}
function textStrip(text, size, tracking) {
  const canvas = createCanvas(1700, Math.ceil(size*1.45));
  const c = canvas.getContext('2d');
  c.font = 'bold '+size+'px RBDisplay';
  const glyphs = [...text].map(ch => ({ch, width:c.measureText(ch).width}));
  const width = glyphs.reduce((n,g) => n+g.width,0)+tracking*(glyphs.length-1);
  if (width>1450) throw new Error('Title exceeds safe area');
  let x = (canvas.width-width)/2;
  c.fillStyle = '#fff'; c.shadowColor = '#001330d0'; c.shadowBlur = 14; c.shadowOffsetY = 5;
  for (const {ch, width:w} of glyphs) {
    c.fillText(ch,x,size);
    x += w+tracking;
  }
  return { canvas, width, size };
}
const wordmark = textStrip('ROWLAND BALLARD',148,4);
const location = textStrip(title,104,18);
const wash = layer(W,H,c => {
  c.fillStyle = gradient(c.createLinearGradient(0,0,0,H),
    [[0,'#071f41ad'],[.32,'#1a3c668f'],[.64,'#092b57c7'],[.89,'#021536ed'],[1,'#041b39e3']]);
  c.fillRect(0,0,W,H);
  glow(c,960,365,660,'#1171bc',.47);
  c.fillStyle = gradient(c.createRadialGradient(960,460,280,960,460,1120),[[0,'#01152e00'],[1,'#000f2f77']]);
  c.fillRect(0,0,W,H);
});
const screen = createCanvas(W,H), c = screen.getContext('2d');
const highlight = createCanvas(700,700), h = highlight.getContext('2d');
// Bake the cast shadow separately so it follows the exact same opacity as
// the badge, even with canvas backends that ignore globalAlpha on shadows.
const shadow = layer(800,800,ctx => {
  ctx.shadowColor = '#010918cf'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#041531';
  ctx.beginPath(); ctx.arc(400,400,289,0,2*Math.PI); ctx.fill();
});
const paint = (canvas,x,y,size,a) => {
  if (a <= 0) return;
  c.save(); c.globalAlpha *= a;
  c.drawImage(canvas,x-size/2,y-size/2,size,size);
  c.restore();
};

function frame(t, layers, badge) {
  c.clearRect(0,0,W,H);
  if (t < .48 || t >= 9.94) return;
  const fade = 1-ramp(t,8.94,9.80);
  // Briefly resolve to the brand blue behind the title during the cut.
  c.globalAlpha = ramp(t,8.04,8.60)*(1-ramp(t,9.15,9.94));
  c.fillStyle = '#1a3c66';
  c.fillRect(0,0,W,H);
  c.globalAlpha = ramp(t,.48,2.15)*(1-ramp(t,9.15,9.94));
  c.drawImage(wash,0,0);
  c.globalAlpha = fade;
  const rise = ramp(t,.91,2.48), state = ramp(t,2.36,3.39), land = ramp(t,3.06,4.37);
  const size = 635 - 65*(1-rise) - 29*land + 8*ramp(t,4.37,8.7);
  const x = W/2, y = 465+38*(1-rise)-94*land;
  const cx = x + size*.009, cy = y + size*.009;
  const radius = size*.486;
  const arc = ramp(t,.60,2.44);
  // A pair of blue edge lights follow the actual circular rim.
  const edge = ramp(t,.55,1.16)*(1-ramp(t,1.98,2.89));
  glow(c,x,y,radius*1.52,'#168eff',.82*edge+.52*bell(t,3.32,.38));
  if (edge > .001) {
    c.save(); c.globalAlpha *= edge;
    for (const sign of [-1,1]) {
      const end = -Math.PI/2 + sign*Math.PI*arc;
      const start = end - sign*Math.PI*Math.min(.55,arc);
      const r = radius + 12*(1-arc)+4;
      c.strokeStyle = '#80ddff'; c.lineWidth = 3;
      c.shadowColor = '#009aff'; c.shadowBlur = 13;
      c.beginPath(); c.arc(x,y,r,start,end,sign<0); c.stroke();
      glint(c,x+r*Math.cos(end),y+r*Math.sin(end),87,.98,'#81dbff');
    }
    c.restore();
  }
  const visible = ramp(t,.91,2.17);
  if (visible>0 && fade>0) {
    paint(shadow,x,y,size*800/600,visible);
    paint(state===1 ? badge : layers.under,cx,cy,size,visible);
    if (state>0 && state<1) paint(badge,cx,cy,size,state);
    // Sapphire light rolls across Texas, followed by a soft reflection on the rim.
    const flash = bell(t,3.19,.32)+.32*bell(t,6.1,.42);
    glow(c,x,y-5,size*.22,'#2ab6ff',flash*.58);
    for (const [when,length,level,mask] of [[2.58,1.31,.66,layers.center],[5.1,1.96,.24,layers.shine]]) {
      const p = (t-when)/length;
      if (p<=0 || p>=1) continue;
      const pos = 350 + (p-.5)*(mask===layers.center?580:1280)*shot.direction;
      h.clearRect(0,0,700,700);
      h.drawImage(mask,0,0,700,700);
      h.globalCompositeOperation='source-in';
      h.fillStyle = gradient(h.createLinearGradient(pos-90,310,pos+90,390),
        [[0,'#b1e8ff00'],[.36,'#c9ebff35'],[.49,'#fff'],[.57,'#ddf7ff80'],[1,'#8adfff00']]);
      h.fillRect(0,0,700,700);
      h.globalCompositeOperation='source-over';
      c.globalCompositeOperation='lighter';
      paint(highlight,cx,cy,size,level*Math.sin(Math.PI*p));
      c.globalCompositeOperation='source-over';
    }
    for (const [u,v,at,r] of [[.225,.161,2.08,65],[.444,.358,3.28,58],[.902,.698,4.32,77],[.088,.618,5.58,47],[.711,.076,6.83,70],[.725,.901,8.12,63]]) {
      glint(c,cx+size*(u-.5),cy+size*(v-.5),r,bell(t,at,.16),'#c7edff');
    }
  }
  function titleLine(strip,baseline,a) {
    if (a<=0) return;
    c.save(); c.globalAlpha *= a;
    c.drawImage(strip.canvas,(W-strip.canvas.width)/2,baseline-strip.size+Math.round(26*(1-a)));
    c.restore();
  }
  titleLine(wordmark,833,ramp(t,3.48,4.36));
  titleLine(location,961,ramp(t,4.03,4.88));
  const streak = ramp(t,4.18,5.17);
  if (streak>0) {
    const reach = wordmark.width/2, gap = location.width/2+38;
    for (const flip of [-1,1]) {
      c.save(); c.translate(x,925); c.scale(flip,1); c.globalAlpha *= streak;
      const end = gap+(reach-gap)*streak;
      c.fillStyle=gradient(c.createLinearGradient(gap,0,end,0),[[0,'#a2e2ff'],[.35,'#329cf1'],[1,'#1674d200']]);
      c.shadowBlur=14; c.shadowColor='#168cff';
      c.fillRect(gap,-3,end-gap,6);
      glint(c,end,0,68,Math.sin(Math.PI*streak),'#91d7ff');
      c.restore();
    }
  }
  c.globalAlpha=1;
}

async function render() {
  const badge = await loadImage(art);
  const layers = badgeLayers(badge);
  console.log(title, 'text widths', wordmark.width, location.width);
  if (mode==='proof') {
    for (const t of [1.45,2.3,2.94,3.5,4.45,7]) {
      frame(t,layers,badge);
      const ss=(shot.start+(t+1.4)*shot.frames/10.8)/fps;
      execFileSync('ffmpeg',['-loglevel','error','-y','-ss',String(ss),'-i',footage,'-i','pipe:0',
        '-filter_complex','[0:v][1:v]overlay,scale=800:450','-frames:v','1',out+'-'+t+'.jpg'],
        {input:screen.toBuffer('image/png')});
    }
    return;
  }
  // Retain 84 frames of preroll. Dissolve back to them just before the
  // loop boundary so that the last and first pictures are adjacent frames.
  const filter = '[0:v]trim=start_frame='+shot.start+':end_frame='+(shot.start+shot.frames)+
    ',settb=1/60000,setpts=round((PTS-STARTPTS)*648/'+shot.frames+'),framerate=fps=60:flags=0,'+
    'tpad=stop_mode=clone:stop=4,trim=end_frame=648,settb=1/60,setpts=N,split=2[main][pre];'+
    '[pre]trim=end_frame=84,setpts=PTS-STARTPTS[loop];'+
    '[main]trim=start_frame=84,setpts=PTS-STARTPTS[shot];'+
    '[shot][loop]xfade=duration=0.55:offset=8.6,format=yuv420p[room];'+
    '[room][1:v]overlay=shortest=1:format=yuv420[v]';
  const enc = spawn('ffmpeg',['-v','error','-y','-i',footage,'-f','rawvideo','-pix_fmt','rgba',
    '-s',W+'x'+H,'-framerate',String(fps),'-i','pipe:0','-filter_complex',filter,'-map','[v]',
    '-an','-frames:v',String(N),'-c:v','libx264','-threads','6','-preset','fast','-crf','17',
    '-pix_fmt','yuv420p','-movflags','+faststart',out+'.mp4'],{stdio:['pipe','inherit','inherit'],windowsHide:true});
  const finished = once(enc,'close');
  for(let n=0;n<N;n++){
    frame(n/fps,layers,badge);
    const rgba=c.getImageData(0,0,W,H).data;
    if (!enc.stdin.write(Buffer.from(rgba.buffer))) await once(enc.stdin,'drain');
    if (n%120===0) console.log(n+'/'+N);
  }
  enc.stdin.end();
  if ((await finished)[0]!==0) throw new Error('Encoder failed');
  const run = args => execFileSync('ffmpeg',['-v','error','-xerror','-y',...args]);
  run(['-i',out+'.mp4','-f','null','-']);
  run(['-ss','7','-i',out+'.mp4','-frames:v','1','-q:v','2',out+'.jpg']);
  run(['-i',out+'.mp4','-vf','fps=1,scale=448:252,tile=2x5','-frames:v','1','-q:v','2',out+'-sequence.jpg']);
  console.log(out, hash(out+'.mp4'),hash(out+'.jpg'));
}
render().catch(error=>{console.error(error);process.exitCode=1;});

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

// The profiles below use coordinates on the approved 1254 px artwork.
// Model Texas as a solid with a gold lip and polished blue enamel. Keep
// the same perimeter for the face texture, side quads and cast shadow.
const { sin, cos, PI } = Math;
const tau = PI * 2;
const profile = [[143,49],[244,49],[244,113]];
function curve(a,b,d,e,x,y) {
  const [sx,sy] = profile.at(-1);
  for (let i=1; i<=10; i++) {
    const t=i/10, q=1-t;
    profile.push([sx*q**3+3*a*q*q*t+3*d*q*t*t+x*t**3, sy*q**3+3*b*q*q*t+3*e*q*t*t+y*t**3]);
  }
}
curve(260,118,280,122,300,136);
curve(318,131,333,126,351,134);
curve(363,140,378,133,378,153);
profile.push([378,181]);
curve(378,198,395,194,395,225);
curve(395,251,381,260,361,272);
curve(339,285,309,294,313,331);
curve(314,343,327,376,291,375);
curve(266,374,243,365,236,356);
curve(225,343,231,322,210,301);
curve(189,279,164,277,139,294);
curve(124,285,115,267,107,253);
curve(96,234,68,223,61,197);
curve(58,185,58,176,71,176);
profile.push([143,176]);
const texas = new Path2D();
texas.moveTo(...profile[0]);
for (const [x,y] of profile.slice(1)) texas.lineTo(x,y);
texas.closePath();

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
  // Expose the navy field while the two independent metal pieces travel.
  const ring = layer(1254,1254,ctx => {
    ctx.drawImage(badge,0,0);
    ctx.fillStyle = gradient(ctx.createRadialGradient(612,578,36,615,614,444),
      [[0,'#103d76'],[.55,'#032958'],[.93,'#001e49'],[1,'#00183e']]);
    ctx.beginPath(); ctx.arc(615,614,441,0,tau); ctx.fill();
  });
  const monogram = new Path2D(
    'M278 391L395 274H845L952 392H914V520L853 583L916 648V837H941L860 922H459V709L389 638V921H355L282 840H306V648L368 587L305 522V392Z '+
    'M387 367H516L455 432V538L387 479Z M708 367H827V508H763V433Z M763 646H827V799H763Z'
  );
  const wings = [-1,1].map(side => layer(1254,1254,ctx => {
    ctx.beginPath();ctx.rect(side<0 ? 0:605,0,side<0 ? 605:649,1254);ctx.clip();
    ctx.clip(monogram,'evenodd');ctx.drawImage(under,0,0);
  }));
  const face = layer(450,420,ctx => {
    ctx.clip(texas);
    ctx.drawImage(badge,-390,-375);
  });
  const shadow = layer(650,620,ctx=>{
    ctx.translate(100,100);
    ctx.shadowColor='#000b22'; ctx.shadowBlur=25; ctx.fillStyle='#000b22'; ctx.fill(texas);
  });
  return { ring,wings,face,shadow };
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
// Soft shadow on the room, behind the medallion.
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


// Orthographic product shot. Rotate all 3 axes of the extruded profile,
// cull rear-facing walls and light the visible facets from the upper left.
function texasSolid(t, layers) {
  if (t < 2.36) return;
  const emerge = ramp(t,2.36,2.72);
  const flight = 1-(1-ramp(t,2.61,3.15))**2;
  const descend = ramp(t,3.50,4.11);
  const height = flight*(1-descend);
  const kick = .14*bell(t,4.22,.075);
  const scale = .12+.88*emerge+2.34*height+kick;
  const yaw = shot.direction * (-1.27*(1-emerge)-.46*emerge+.81*ramp(t,2.81,3.82))*(1-descend);
  const pitch = (.15 + .29*height - .36*ramp(t,3.02,3.90))*(1-descend);
  const roll = shot.direction * (-.21+.33*ramp(t,2.76,3.73))*(1-descend);
  const X=cos(yaw), Y=sin(yaw), P=cos(pitch), Q=sin(pitch);
  const z = 39*emerge*(1-descend)+6*kick;
  const lift = height*18;
  const centerX = 617 + 36*shot.direction*height*(1-2*ramp(t,2.85,3.87));
  const centerY = 587-lift;

  // The shadow shrinks and travels back under the Texas as it seats.
  c.save();
  c.translate(centerX+height*65,centerY+height*103+6);
  c.rotate(roll);
  c.globalAlpha = .56*emerge*(1-.38*height);
  c.scale(scale*(1-.22*height),scale*(1-.22*height));
  c.drawImage(layers.shadow,-327,-312); c.restore();

  c.save();
  c.translate(centerX,centerY); c.rotate(roll); c.scale(scale,scale);
  const wall = (from,to,lightness) => {
    const ax = -Y*P, ay = Q;
    for(let i=0;i<profile.length;i++){
      const [x,y] = profile[i], [u,v]=profile[(i+1)%profile.length];
      const nx=v-y, ny=x-u, length=Math.hypot(nx,ny);
      const facing=(-Y*nx+X*Q*ny)/length;
      if (facing<0) continue;
      const diffuse = clamp((-(nx*X+ny*Y*Q)*.41 - ny*P*.77)/length + .35*facing);
      const specular = bell(diffuse,.63,.083);
      const light = clamp(.11+.56*diffuse+.66*specular+lightness);
      c.fillStyle = 'rgb('+Math.round(83+172*light)+','+Math.round(34+199*light)+','+Math.round(4+142*light**2)+')';
      c.lineWidth=.72; c.strokeStyle=c.fillStyle; c.lineJoin='round';
      const a=X*(x-227)+Y*Q*(y-212), b=P*(y-212);
      const d=X*(u-227)+Y*Q*(v-212), e=P*(v-212);
      c.beginPath(); c.moveTo(a+ax*from,b+ay*from); c.lineTo(d+ax*from,e+ay*from);
      c.lineTo(d+ax*to,e+ay*to); c.lineTo(a+ax*to,b+ay*to); c.closePath(); c.fill();c.stroke();
    }
  };
  if(z>.3){
    wall(z,z*.87,.3); wall(z*.87,z*.77,-.24);
    wall(z*.77,z*.2,.01); wall(z*.2,z*.11,-.24); wall(z*.11,0,.36);
  }
  c.transform(X,0,Y*Q,P,0,0); c.translate(-227,-212);
  c.drawImage(layers.face,0,0);
  c.clip(texas);
  // The reflection moves across the rotating enamel, never across the room.
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = .78*height;
  c.fillStyle=gradient(c.createLinearGradient(100,30,250,358),
    [[0,'#2395ffb3'],[.46,'#0867df8a'],[1,'#012d870a']]);
  c.fillRect(0,0,450,420);
  const spec = 215+shot.direction*(ramp(t,2.72,3.84)-.5)*610;
  c.fillStyle=gradient(c.createLinearGradient(spec-93,175,spec+93,240),
    [[0,'#acdfff00'],[.39,'#84d4ff50'],[.55,'#dbf8ffb5'],[.6,'#b3eaff50'],[1,'#5ccaff00']]);
  c.fillRect(0,0,450,420);
  c.restore();
}

// Two opposing blue streaks physically trace the rim as the arcs close.
function assemble(t,layers) {
  const open = ramp(t,.52,1.57);
  const iris = ramp(t,.53,1.46);
  if (open<=0) return;
  c.save();
  c.beginPath(); c.arc(615,614,442*iris,0,tau); c.clip();
  c.drawImage(layers.ring,0,0); c.restore();
  for (const side of [-1,1]) {
    const start=side*PI/2, end=start+shot.direction*PI*open;
    c.save();c.translate(615,614);
    c.beginPath(); c.arc(0,0,656,start,end+shot.direction*.002,shot.direction<0);
    c.arc(0,0,440,end+shot.direction*.002,start,shot.direction>0); c.closePath();
    c.clip(); c.drawImage(layers.ring,-615,-614); c.restore();
    if (t<1.78) {
      const strength = ramp(t,.52,.68)*(1-ramp(t,1.47,1.78));
      c.save(); c.globalAlpha=strength; c.translate(615,614); c.rotate(end);
      c.fillStyle=gradient(c.createLinearGradient(0,-100,0,100),
        [[0,'#1477ff00'],[.4,'#019dff66'],[.5,'#e6ffff'],[.6,'#019dff66'],[1,'#1477ff00']]);
      c.fillRect(438,-100,174,200);
      glint(c,535,0,253,1,'#23aaff');
      c.restore();
    }
  }
}

function monogram(t,layers) {
  // Two white pieces interlock, recoil to let Texas pass, then close.
  const split = ramp(t,2.21,2.62)*(1-ramp(t,2.85,3.33));
  const spark = bell(t,1.76,.14)+bell(t,2.53,.19);
  for(const [i,side] of [-1,1].entries()) {
    const start = side===shot.direction ? 1.11 : .98;
    if(t<start) continue;
    const slide = ramp(t,start,1.76);
    const swing = (1-slide)**1.4;
    const shift = 678*swing + 16*bell(t,1.89,.06) + split*125;
    const factor = 1-.18*(1-slide);
    c.save(); c.translate(605+side*shift,600);
    c.rotate(side*(.11*split-.32*swing));
    c.scale(factor*Math.max(.002,cos(swing*PI/2)),factor);
    c.translate(-605,-600);
    c.shadowColor='#000613dd'; c.shadowBlur=18; c.shadowOffsetY=12;
    c.drawImage(layers.wings[i],0,0);
    c.restore();
  }
  if (spark>.005) {
    glow(c,605,576,331,'#007eff',spark*.72);
    glint(c,605,580,313,spark,'#85ddff');
  }
}
function impulse(t,when,power) {
  // A short ring of light and fine radial flecks mark launch and impact.
  const p=(t-when)/.72;
  if (p<=0 || p>=1) return;
  const q=1-(1-p)**3;
  c.save();c.translate(615,605);
  c.globalAlpha=power*(1-p)**2;
  c.globalCompositeOperation='lighter';
  c.shadowBlur=25;c.shadowColor='#25b5ff';
  c.beginPath();c.arc(0,0,92+829*q,0,tau);
  c.strokeStyle='#21adff';c.lineWidth=34*(1-p);c.stroke();
  c.lineWidth=5;c.strokeStyle='#c7f3ff';c.stroke();
  c.shadowBlur=0;
  for(let i=0;i<64;i++){
    const a=i*2.39996, speed=.65+.34*sin(i*18.37);
    const dist=82+q*(651+speed*580);
    const len=(1-q)*(36+115*speed);
    c.beginPath();c.moveTo(dist*cos(a),dist*sin(a));
    c.lineTo((dist+len)*cos(a),(dist+len)*sin(a));
    c.strokeStyle=i%5===0?'#ffda82':'#85e8ff';c.lineWidth=1+4*speed;c.stroke();
  }
  c.restore();
}

function frame(t, layers, badge) {
  c.clearRect(0,0,W,H);
  if (t < .44 || t >= 9.94) return;
  c.globalAlpha = ramp(t,8.04,8.60)*(1-ramp(t,9.15,9.94));
  c.fillStyle = '#1a3c66';
  c.fillRect(0,0,W,H);
  c.globalAlpha = ramp(t,.44,1.6)*(1-ramp(t,9.15,9.94));
  c.drawImage(wash,0,0);
  c.globalAlpha = 1;
  const land = ramp(t,4.16,5.24);
  const exit = ramp(t,9.03,9.66);
  const recoil = 1-.066*bell(t,2.92,.20)-.061*bell(t,4.10,.073)+.021*bell(t,4.23,.086);
  const size = (772 + 42*ramp(t,.65,2.39)-208*land+8*ramp(t,5.24,8.7))*recoil;
  const x=W/2, y=515-144*land;
  const unit = size*(1-exit)/1254;
  if (unit>0) {
    glow(c,x,y,size*.8,'#007dff',.56*bell(t,1.6,.5)+.91*bell(t,2.82,.43)+.68*bell(t,4.11,.18));
    paint(shadow,x,y,size*(1-exit)*800/600,ramp(t,.6,1.57));
    c.save();c.translate(x,y);c.scale(unit,unit);c.rotate(shot.direction*exit*.76);c.translate(-615,-614);
    if(t<4.06) {
      if(t<1.57) assemble(t,layers);
      else c.drawImage(layers.ring,0,0);
      if(t<2.57) texasSolid(t,layers);
      monogram(t,layers);
      impulse(t,2.64,.93);
      if(t>=2.57) texasSolid(t,layers);
    } else if(t<4.47) {
      // Texas has cleared the opening. The original plate sits beneath
      // its last few pixels of bounce and is the untouched final artwork.
      c.drawImage(badge,0,0);
      texasSolid(t,layers);
    } else {
      c.drawImage(badge,0,0);
    }
    impulse(t,4.06,.62);
    for (const [u,v,at,r] of [[.225,.161,1.62,114],[.902,.698,4.42,126],[.088,.618,5.71,98],[.711,.076,6.87,145],[.725,.901,8.12,122]]) {
      glint(c,1254*u,1254*v,r,bell(t,at,.16),'#c7edff');
    }
    c.restore();
    glint(c,x,y-15,186,bell(t,2.66,.087),'#4acfff');
    glint(c,x,y-13,130,bell(t,4.1,.07),'#84d8ff');
  }
  glint(c,x,y,317,bell(t,9.61,.097),'#68d5ff');
  c.globalAlpha = 1-ramp(t,8.86,9.35);
  function titleLine(strip,baseline,a) {
    if (a<=0) return;
    c.save(); c.globalAlpha *= a;
    c.drawImage(strip.canvas,(W-strip.canvas.width)/2,baseline-strip.size+Math.round(26*(1-a)));
    c.restore();
  }
  titleLine(wordmark,833,ramp(t,4.64,5.31));
  titleLine(location,961,ramp(t,5.05,5.74));
  const streak = ramp(t,5.23,5.95);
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
    for (const t of [.98,1.31,1.61,2.12,2.56,2.75,3,3.36,3.72,4.14,4.93,7]) {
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
  run(['-i',out+'.mp4','-vf','fps=2,scale=360:202,tile=4x5','-frames:v','1','-q:v','2',out+'-sequence.jpg']);
  console.log(out, hash(out+'.mp4'),hash(out+'.jpg'));
}
render().catch(error=>{console.error(error);process.exitCode=1;});

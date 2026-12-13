'use strict';
/* Ember Lake — offline fishing game.
   Loop: cast from a painterly-realistic lake surface, steer the sinking lure
   through four depth zones (deeper = rarer), hook a fish, then land it with a
   vertical catch-bar minigame. Sell the cooler, upgrade line/rod/lure/bait/
   cooler, go deeper. Procedural canvas, WebAudio, localStorage. No network. */

// ---------- Data ----------
const RARITY = {
  common:    { label:'COMMON',    color:'#5b7d8a', mult:1 },
  uncommon:  { label:'UNCOMMON',  color:'#2e9e5b', mult:2 },
  rare:      { label:'RARE',      color:'#2f6fd6', mult:4 },
  epic:      { label:'EPIC',      color:'#8b46c7', mult:9 },
  legendary: { label:'LEGENDARY', color:'#e08a00', mult:22 },
  junk:      { label:'JUNK',      color:'#8a7a5b', mult:0.4 },
};
const ZONES = [
  { name:'The Shallows', min:0,  max:15,  top:'#3d9db8', deep:'#1d6f8f', hint:'Sunlit and friendly. Learn the ropes here.' },
  { name:'Kelp Forest',  min:15, max:40,  top:'#1d6f8f', deep:'#0f4a6b', hint:'Weeds, shadows, and hungrier fish.' },
  { name:'The Deep',     min:40, max:80,  top:'#0f4a6b', deep:'#072a47', hint:'Cold, dark, and full of old giants.' },
  { name:'The Abyss',    min:80, max:999, top:'#072a47', deep:'#020a18', hint:'Near-black. Things down here glow back.' },
];
const zoneOf = d => d<15?0:d<40?1:d<80?2:3;
// move: smooth | dart | erratic | sinker | floater  (reel-bar behaviour)
const SPECIES = [
  // Zone 0 — Shallows
  { id:'minnow',   name:'Silver Minnow',   zone:0, rarity:'common',   w:[0.05,0.3], fight:1, move:'smooth',  body:'#c7d3d8', belly:'#eef4f5', fin:'#8fa3ab', pattern:'plain',   desc:'Tiny, quick, and very proud of itself.' },
  { id:'bluegill', name:'Bluegill',        zone:0, rarity:'common',   w:[0.1,0.8],  fight:1, move:'smooth',  body:'#5f8fae', belly:'#d9e6dd', fin:'#33566e', pattern:'stripes', desc:'A cheerful little panfish. Every angler starts here.' },
  { id:'perch',    name:'Yellow Perch',    zone:0, rarity:'common',   w:[0.2,1.2],  fight:2, move:'smooth',  body:'#d9b84a', belly:'#f4e3ac', fin:'#8a6d1f', pattern:'stripes', desc:'Golden sides, bold stripes, endless appetite.' },
  { id:'sunfish',  name:'Ember Sunfish',   zone:0, rarity:'uncommon', w:[0.3,1.4],  fight:2, move:'floater', body:'#e07840', belly:'#f7d9a8', fin:'#a34d24', pattern:'spots',   desc:'It carries a little sunset wherever it goes.' },
  { id:'carp',     name:'Mirror Carp',     zone:0, rarity:'uncommon', w:[1.5,7],    fight:4, move:'sinker',  body:'#c99a4e', belly:'#ecd3a0', fin:'#8a6425', pattern:'scales',  desc:'Scales like coins scattered on bronze.' },
  // Zone 1 — Kelp Forest
  { id:'crappie',  name:'Black Crappie',   zone:1, rarity:'common',   w:[0.3,1.6],  fight:2, move:'smooth',  body:'#7d8f7a', belly:'#e2e8d8', fin:'#4c5c4a', pattern:'spots',   desc:'Speckled, patient, and always near the weeds.' },
  { id:'catfish',  name:'Channel Catfish', zone:1, rarity:'common',   w:[0.8,4.5],  fight:4, move:'sinker',  body:'#6d7f8c', belly:'#c3cdd2', fin:'#42525e', pattern:'whiskers',desc:'Whiskers first, questions later.' },
  { id:'trout',    name:'Rainbow Trout',   zone:1, rarity:'uncommon', w:[0.4,2.5],  fight:4, move:'dart',    body:'#7fb3a3', belly:'#f0d9d4', fin:'#c96f7d', pattern:'spots',   desc:'A living ribbon of river colours.' },
  { id:'bass',     name:'Largemouth Bass', zone:1, rarity:'uncommon', w:[0.6,3.8],  fight:5, move:'erratic', body:'#5d8a4e', belly:'#dfe6c4', fin:'#39572e', pattern:'stripe',  desc:'Hits the lure like it owes him money.' },
  { id:'walleye',  name:'Glass Walleye',   zone:1, rarity:'rare',     w:[0.8,4.2],  fight:5, move:'dart',    body:'#9aa86a', belly:'#eef0d8', fin:'#66713f', pattern:'plain',   desc:'Its eyes gather what little light the kelp lets through.' },
  { id:'koi',      name:'Ghost Koi',       zone:1, rarity:'rare',     w:[1,5],      fight:3, move:'floater', body:'#f2ede2', belly:'#ffffff', fin:'#d8cfb8', pattern:'patch',   desc:'Pale as moonlight on still water.' },
  // Zone 2 — The Deep
  { id:'eel',      name:'Slate Eel',       zone:2, rarity:'uncommon', w:[0.6,3.5],  fight:5, move:'erratic', body:'#4a5a6e', belly:'#9fb2c2', fin:'#2c3847', pattern:'plain',   desc:'A ribbon of muscle that resents being caught.' },
  { id:'pike',     name:'Northern Pike',   zone:2, rarity:'rare',     w:[1.2,6.5],  fight:7, move:'dart',    body:'#6f9455', belly:'#e3e8c8', fin:'#476233', pattern:'spots',   desc:'A torpedo with teeth and a grudge.' },
  { id:'paddle',   name:'Paddlefish',      zone:2, rarity:'rare',     w:[3,12],     fight:6, move:'smooth',  body:'#8b93a3', belly:'#dde2ea', fin:'#5a6274', pattern:'plain',   desc:'It rows itself through the dark with that strange bill.' },
  { id:'sturgeon', name:'Lake Sturgeon',   zone:2, rarity:'rare',     w:[4,18],     fight:8, move:'sinker',  body:'#7a7f72', belly:'#cfd2c2', fin:'#4d5247', pattern:'ridges',  desc:'Older than the lake house. Older than the lake.' },
  { id:'muskie',   name:'Muskellunge',     zone:2, rarity:'epic',     w:[3,14],     fight:9, move:'erratic', body:'#8a9a5b', belly:'#e6e9c9', fin:'#5c6a38', pattern:'bars',    desc:'The fish of ten thousand casts.' },
  // Zone 3 — The Abyss
  { id:'tetra',    name:'Crystal Tetra',   zone:3, rarity:'rare',     w:[0.1,0.6],  fight:3, move:'dart',    body:'#bfe6f2', belly:'#ffffff', fin:'#7fc4de', pattern:'plain', glow:'#9fe8ff', desc:'A shard of living glass, lit from inside.' },
  { id:'golden',   name:'Golden Tench',    zone:3, rarity:'epic',     w:[0.8,3.2],  fight:6, move:'floater', body:'#f2b234', belly:'#ffe6a3', fin:'#c07f10', pattern:'plain', glow:'#ffcf5e', desc:'It glows even in the net. Probably magic.' },
  { id:'angler',   name:'Lantern Angler',  zone:3, rarity:'epic',     w:[1.5,6],    fight:7, move:'sinker',  body:'#3a3f5e', belly:'#7d84ad', fin:'#23273f', pattern:'spots', glow:'#ffe98a', desc:'It fishes for fish. Today, you fished better.' },
  { id:'ray',      name:'Abyssal Ray',     zone:3, rarity:'epic',     w:[5,20],     fight:8, move:'smooth',  body:'#4a4a72', belly:'#b9bce0', fin:'#2e2e4e', pattern:'spots', glow:'#8a9aff', desc:'A slow wing beating through the black water.' },
  { id:'moonfish', name:'Moonveil Fish',   zone:3, rarity:'legendary',w:[2,9],      fight:8, move:'floater', body:'#aebfe0', belly:'#eef2ff', fin:'#7286b3', pattern:'patch', glow:'#dfe9ff', desc:'Only bites where the light has given up.' },
  { id:'leviathan',name:'Ember Leviathan', zone:3, rarity:'legendary',w:[15,45],    fight:10,move:'erratic', body:'#b84a39', belly:'#e8a58a', fin:'#7c2d20', pattern:'ridges',glow:'#ff8a5e', desc:'The lake keeps one secret. You just caught it.' },
  // Junk — hook it on purpose, no fight
  { id:'boot',     name:'Old Boot',        zone:0, rarity:'junk',     w:[0.4,0.4],  fight:0, move:'sinker',  body:'#6e5136', belly:'#8a6a48', fin:'#4e3822', pattern:'plain', junk:true, desc:'Someone, somewhere, is hopping home.' },
  { id:'can',      name:'Rusty Can',       zone:1, rarity:'junk',     w:[0.1,0.1],  fight:0, move:'sinker',  body:'#9a8a7a', belly:'#c2b4a2', fin:'#6e6052', pattern:'stripes', junk:true, desc:'The lake returns what the shore throws away.' },
  { id:'chest',    name:'Sunken Chest',    zone:2, rarity:'junk',     w:[8,8],      fight:0, move:'sinker',  body:'#7a4a26', belly:'#c99a4e', fin:'#4e2e14', pattern:'bars',  junk:true, treasure:true, desc:'Locked, heavy, and rattling with old coins.' },
];
const LINE_DEPTH  = [25,45,70,100,140];
const COOLER_CAP  = [5,8,12,18,25];
const rodBarSize  = lv => 0.30 + (lv-1)*0.0375;          // fraction of reel track
const lureRadius  = lv => 135 + (lv-1)*34;               // px attraction
const baitSpeed   = lv => 1 + (lv-1)*0.45;              // bite-speed multiplier
const SHOP = [
  { id:'line',   icon:'🧵', name:'Line',   max:5, base:50,  desc:l=>`Lv ${l}: dive to ${LINE_DEPTH[l-1]} m${l>=4?' — into the Abyss':''}.` },
  { id:'rod',    icon:'🎣', name:'Rod',    max:5, base:60,  desc:l=>`Lv ${l}: green catch bar ${Math.round(rodBarSize(l)*100)}% of the track.` },
  { id:'lure',   icon:'✨', name:'Lure',   max:5, base:70,  desc:l=>`Lv ${l}: fish notice you from farther; rarer species drift closer.` },
  { id:'bait',   icon:'🪱', name:'Bait',   max:5, base:40,  desc:l=>`Lv ${l}: curious fish commit to the bite faster.` },
  { id:'cooler', icon:'🧺', name:'Cooler', max:5, base:55,  desc:l=>`Lv ${l}: carry ${COOLER_CAP[l-1]} fish before selling.` },
  { id:'snack',  icon:'🍙', name:'Trail Snack', max:99, base:25, desc:()=>'Eat now: restore 40 energy.' },
];
const WEATHERS = [
  { id:'sunny', label:'☀️ Sunny', bite:1.0 },
  { id:'cloudy',label:'☁️ Cloudy',bite:1.15 },
  { id:'rain',  label:'🌧️ Rain',  bite:1.35 },
  { id:'golden',label:'🌇 Golden hour', bite:1.25 },
];

// ---------- Save ----------
const SAVE_KEY = 'ember-lake-save-v2';
const freshSave = () => ({ coins:40, xp:0, level:1, score:0, energy:100, day:1,
  gear:{ line:1, rod:1, bait:1, lure:1, cooler:1 }, collection:{}, cooler:[],
  totalCaught:0, totalSold:0, muted:false, streak:0, bestStreak:0, tutorial:0,
  quests:[], questSeq:0, daily:null, location:'ember', milestones:{}, coach:0, musicOn:true });
let save = freshSave();
try { const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem('ember-lake-save-v1');
  if (raw){ const old=JSON.parse(raw); save=Object.assign(freshSave(),old);
    save.gear=Object.assign(freshSave().gear, old.gear||{}); save.cooler=old.cooler||[]; } } catch (e) {}
function persist(){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const lerp = (a,b,t)=>a+(b-a)*t;
const smooth = t => t*t*(3-2*t);
const REDUCED_MOTION = typeof matchMedia!=='undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeOutBack = t => { const c=1.70158; return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2); };
function hexRgb(h){ if(typeof h==='string'&&h.startsWith('rgb')){ const m=h.match(/[\d.]+/g); return [ +m[0], +m[1], +m[2] ]; } return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]; }
function mixHex(a,b,t){ const A=hexRgb(a),B=hexRgb(b);
  return `rgb(${A.map((v,i)=>Math.round(lerp(v,B[i],t))).join(',')})`; }
function rgba(hex,a){ const c=hexRgb(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
// deterministic pseudo-random for scenery
function rng(seed){ let s=seed>>>0; return ()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; }

let audioCtx=null, masterGain=null, noiseBuf=null, ambientNodes=null;
function ensureAudio(){
  if (audioCtx) { if (audioCtx.state==='suspended') audioCtx.resume(); return; }
  try {
    audioCtx = new (window.AudioContext||window.webkitAudioContext)();
    masterGain = audioCtx.createGain(); masterGain.gain.value = save.muted?0:0.9;
    masterGain.connect(audioCtx.destination);
    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate*2, audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    startAmbient();
  } catch(e){}
}
function tone(freq,dur=0.12,type='sine',gain=0.12,when=0,slideTo=null){ freq*=0.97+Math.random()*0.06; if(slideTo)slideTo*=0.97+Math.random()*0.06;
  if (!audioCtx) return;
  const t=audioCtx.currentTime+when, o=audioCtx.createOscillator(), g=audioCtx.createGain();
  o.type=type; o.frequency.setValueAtTime(freq,t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo,t+dur);
  g.gain.setValueAtTime(gain,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  o.connect(g).connect(masterGain); o.start(t); o.stop(t+dur+0.02);
}
function noise(dur=0.2,gain=0.1,filterFreq=1200,type='lowpass',when=0,slideTo=null){
  if (!audioCtx) return;
  const t=audioCtx.currentTime+when, src=audioCtx.createBufferSource(), g=audioCtx.createGain(),
        f=audioCtx.createBiquadFilter();
  src.buffer=noiseBuf; src.loop=true; f.type=type; f.frequency.setValueAtTime(filterFreq,t);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo,t+dur);
  g.gain.setValueAtTime(gain,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  src.connect(f).connect(g).connect(masterGain); src.start(t); src.stop(t+dur+0.02);
}
function startAmbient(){
  if (!audioCtx || ambientNodes) return;
  // gentle water/wind: looped filtered noise with slow LFO
  const src=audioCtx.createBufferSource(); src.buffer=noiseBuf; src.loop=true;
  const f=audioCtx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=420;
  const g=audioCtx.createGain(); g.gain.value=0.028;
  const lfo=audioCtx.createOscillator(), lg=audioCtx.createGain();
  lfo.frequency.value=0.09; lg.gain.value=0.014;
  lfo.connect(lg).connect(g.gain);
  src.connect(f).connect(g).connect(masterGain); src.start(); lfo.start();
  ambientNodes={src,g};
}
const sfx = {
  click(){ tone(740,.05,'triangle',.05); },
  charge(){ tone(180,.3,'sine',.03,0,320); },
  cast(){ noise(.34,.12,500,'bandpass',0,2600); tone(420,.22,'sine',.05,0,760); },
  plop(){ tone(300,.14,'sine',.16,0,90); noise(.16,.07,900); },
  tick(){ tone(1250,.045,'square',.035); },
  bite(){ noise(.22,.16,1600,'bandpass'); tone(990,.09,'square',.06); tone(1480,.13,'square',.06,.08); },
  hook(){ tone(620,.09,'square',.08,0,920); noise(.14,.1,2000,'highpass'); },
  reel(tension){ tone(300+tension*3,.035,'triangle',.028); },
  creak(tension){ tone(90+tension*1.1,.16,'sawtooth',.018,0,70+tension); },
  snap(){ noise(.28,.16,3000,'highpass'); tone(210,.32,'sawtooth',.1,0,60); },
  splashBig(){ noise(.4,.18,1100); tone(190,.25,'sine',.12,0,70); },
  catch_(rarity){ const base={common:523,uncommon:587,rare:659,epic:784,legendary:880}[rarity]||523;
    [1,1.25,1.5,2].forEach((m,i)=>tone(base*m,.26,'sine',.1,i*.1));
    if (rarity==='epic'||rarity==='legendary') [2.5,3].forEach((m,i)=>tone(base*m,.4,'sine',.08,.42+i*.13)); },
  coin(){ tone(1318,.08,'square',.04); tone(1760,.15,'square',.04,.06); },
  level(){ [440,554,659,880,1108].forEach((f,i)=>tone(f,.28,'triangle',.1,i*.11)); },
  sonar(){ tone(880,.18,'sine',.035,0,660); },
  sell(){ [988,1318,1568].forEach((f,i)=>tone(f,.12,'square',.04,i*.07)); },
  zone(){ tone(392,.2,'triangle',.06); tone(587,.26,'triangle',.06,.12); },
  junk(){ tone(220,.2,'triangle',.07,0,160); },
  bird(){ const f=2100+Math.random()*700; tone(f,.09,'sine',.022,0,f*1.25); tone(f*1.1,.08,'sine',.018,.13,f*.9); },
};

// ---------- Canvas / responsive DPR ----------
const canvas = $('game'), ctx = canvas.getContext('2d');
const W=1280, H=720, WATER_Y=452;
let viewScale=1, viewOX=0, viewOY=0;
function resize(){
  const dpr=Math.min(2, window.devicePixelRatio||1);
  canvas.width=Math.round(innerWidth*dpr); canvas.height=Math.round(innerHeight*dpr);
  viewScale=Math.min(canvas.width/W, canvas.height/H);
  viewOX=(canvas.width-W*viewScale)/2; viewOY=(canvas.height-H*viewScale)/2;
  buildStaticLayers();
}
window.addEventListener('resize', resize);

// ---------- State ----------
let state='idle'; // idle|charging|casting|waiting|bite|reeling|landing|caught
let paused=false, overlayOpen=false, holding=false;
let time=0, clockMin=8*60, weather=WEATHERS[0];
let power=0, powerDir=1, castDist=0, perfectCast=false;
let bobber=null, biteTimer=0, biteWindow=0, rippleTimer=0;
let nibbleTimers=[], nibbleDip=0, approachShadow=null;
let hooked=null, reelTick=0, creakTick=0;
let landing=null; // {species,weight,t,x,y}
let lure=null, fishes=[], camDepth=0, camT=0, currentZone=-1, depthBanner=0, sonarTimer=0;
let keys={}, pointerX=null, pointerActive=false, lastCatch=null, tripFish=0, tripCoins=0;
let plankton=[]; for (let i=0;i<90;i++) plankton.push({x:Math.random()*W,y:Math.random()*H,s:.6+Math.random()*2,ph:Math.random()*9});
let bubbles=[];
let particles=[], ripples=[], popups=[], clouds=[], shadows=[], rainDrops=[], ambientMotes=[];
let shake=0, slowmo=0, flashRed=0, bufferPressAt=-9, castAnim=0, birdTimer=6;
let dispCoins=save.coins, dispScore=save.score;
const MAX_PARTICLES=420;
for (let i=0;i<9;i++) clouds.push({x:Math.random()*(W+300)-150,y:30+Math.random()*105,s:.34+Math.random()*.5,v:3+Math.random()*6,seed:i*17+3});
for (let i=0;i<7;i++) shadows.push({x:520+Math.random()*680,y:WATER_Y+56+Math.random()*180,v:(Math.random()<.5?-1:1)*(13+Math.random()*20),s:.34+Math.random()*.34,ph:Math.random()*9,turn:0});
for (let i=0;i<150;i++) rainDrops.push({x:Math.random()*W,y:Math.random()*H,v:540+Math.random()*300});
for (let i=0;i<46;i++) ambientMotes.push({x:Math.random()*W,y:180+Math.random()*330,ph:Math.random()*9,s:1+Math.random()*2.2});

let toastTimer=0;
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.remove('hidden'); t.style.opacity=1;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>{t.style.opacity=0;setTimeout(()=>t.classList.add('hidden'),320);},2600); }
function prompt(msg){ $('prompt').textContent=msg; }
function popup(x,y,text,color='#fff',size=24){ popups.push({x,y,text,color,size,life:1.5,vy:-46}); }
function addShake(n){ shake=Math.min(14,shake+n); }

// ---------- Time-of-day palette (photographic grading) ----------
function palette(){
  const h=clockMin/60;
  // keyframes: [hour, skyTop, skyMid, horizon, waterTop, waterDeep, sun, haze, grade]
  const K=[
    [5.5,'#1d2a4d','#4a4a72','#c97b5a','#274b63','#0d2739','#ffb27a','rgba(190,150,160,', 'rgba(40,30,80,0.16)'],
    [7.0,'#5f9fd0','#a8cfe4','#f6dfae','#3a8296','#16405a','#ffd98a','rgba(240,220,190,','rgba(255,190,110,0.08)'],
    [10.0,'#3f8fd2','#8fc7e8','#dff3f2','#2f93a8','#123c52','#fff3c4','rgba(220,240,245,','rgba(255,255,255,0)'],
    [15.5,'#4a93c8','#9cc9e2','#e8f0dc','#2e8ca0','#123c52','#ffeeb8','rgba(225,238,230,','rgba(255,240,200,0.04)'],
    [17.8,'#6a6aa8','#d98a6a','#f9c976','#3a6d84','#142f47','#ffb35c','rgba(250,200,160,','rgba(255,150,70,0.13)'],
    [19.2,'#2c2c58','#7a4a72','#e88a5a','#2a4d68','#0e2438','#ff9a5c','rgba(220,160,170,','rgba(70,40,110,0.18)'],
    [21.0,'#141c38','#2c3460','#5a4a72','#1d3a52','#0a1e30','#e8ecff','rgba(160,170,210,','rgba(20,25,70,0.22)'],
  ];
  let a=K[0],b=K[K.length-1];
  for (let i=0;i<K.length-1;i++) if (h>=K[i][0]&&h<=K[i+1][0]){a=K[i];b=K[i+1];break;}
  const t=smooth(clamp((h-a[0])/Math.max(.01,b[0]-a[0]),0,1));
  const p={ skyTop:mixHex(a[1],b[1],t), skyMid:mixHex(a[2],b[2],t), horizon:mixHex(a[3],b[3],t),
    waterTop:mixHex(a[4],b[4],t), waterDeep:mixHex(a[5],b[5],t), sun:mixHex(a[6],b[6],t),
    hazeA:a[7], hazeB:b[7], hazeT:t, grade:t<.5?a[8]:b[8], hour:h };
  if (weather.id==='rain'){ p.skyTop='#54687a';p.skyMid='#7d97a6';p.horizon='#b6c4c4';p.waterTop='#3d6b7d';p.waterDeep='#17384c';p.sun='#cfd4c8'; }
  if (weather.id==='cloudy'){ p.skyTop=mixHex('#6f97ad',p.skyTop,.45); p.horizon=mixHex('#d7e6ea',p.horizon,.5); }
  if (weather.id==='golden' && h>15 && h<19){ p.horizon='#f9c976'; p.sun='#ffb35c'; }
  if (save.location==='falls'){ p.skyTop=mixHex('#7fb8a8',p.skyTop,.4); p.horizon=mixHex('#dff2e2',p.horizon,.45); p.waterTop=mixHex('#2e9e8a',p.waterTop,.4); }
  return p;
}
function sunPos(){ const t=clamp((clockMin/60-5.8)/13.4,0,1);
  return { x:lerp(150,1140,t), y:372-Math.sin(t*Math.PI)*292, t }; }

// ---------- Pre-rendered static layers ----------
let bgCanvas=null, bgKey='';
function makeLayer(){ const c=document.createElement('canvas'); c.width=W; c.height=H; return c; }
function buildStaticLayers(){
  const p=palette(), key=[weather.id,Math.round(clockMin/12),save.location].join('|');
  if (bgCanvas && key===bgKey) return; bgKey=key;
  bgCanvas=makeLayer(); const c=bgCanvas.getContext('2d'); const R=rng(12345);
  // sky multi-stop
  const sky=c.createLinearGradient(0,0,0,WATER_Y+10);
  sky.addColorStop(0,p.skyTop); sky.addColorStop(.45,p.skyMid);
  sky.addColorStop(.8,p.horizon); sky.addColorStop(1,mixHex('#ffffff',p.horizon,.35));
  c.fillStyle=sky; c.fillRect(0,0,W,WATER_Y+12);
  // sun atmospheric glow + god-ray wedges
  const s=sunPos();
  let g=c.createRadialGradient(s.x,s.y,4,s.x,s.y,340);
  g.addColorStop(0,'rgba(255,244,200,.95)'); g.addColorStop(.12,'rgba(255,226,160,.55)');
  g.addColorStop(.45,'rgba(255,210,140,.16)'); g.addColorStop(1,'rgba(255,210,140,0)');
  c.fillStyle=g; c.fillRect(0,0,W,WATER_Y+40);
  c.save(); c.globalCompositeOperation='lighter';
  for (let i=0;i<7;i++){ const ang=(i/7)*Math.PI*2+.4;
    c.fillStyle='rgba(255,236,190,.02)'; c.beginPath(); c.moveTo(s.x,s.y);
    c.lineTo(s.x+Math.cos(ang-.05)*560,s.y+Math.sin(ang-.05)*560);
    c.lineTo(s.x+Math.cos(ang+.05)*560,s.y+Math.sin(ang+.05)*560); c.closePath(); c.fill(); }
  c.restore();
  c.fillStyle=p.sun; c.beginPath(); c.arc(s.x,s.y,30,0,7); c.fill();
  c.fillStyle='rgba(255,255,255,.85)'; c.beginPath(); c.arc(s.x,s.y,21,0,7); c.fill();

  // distant snow-capped range with rock shading
  drawRange(c,R,{base:WATER_Y+6,peak:150,amp:120,color:'#7d94a8',shade:'#5d768c',snow:.62,haze:.5,p});
  drawRange(c,R,{base:WATER_Y+8,peak:215,amp:95,color:'#5d7f92',shade:'#42616f',snow:.78,haze:.34,p});
  // mid hills
  drawHills(c,R,p);
  // dense pine forest, two depths
  drawForest(c,R,{y:WATER_Y-4,hMin:34,hMax:82,color:'#33594a',dark:'#22402f',n:150,alpha:.75});
  drawForest(c,R,{y:WATER_Y+3,hMin:46,hMax:104,color:'#274a38',dark:'#17301f',n:104,alpha:.96});
  // haze band over treeline
  const hz=c.createLinearGradient(0,WATER_Y-130,0,WATER_Y+16);
  hz.addColorStop(0,'rgba(255,255,255,0)'); hz.addColorStop(1,hexA(p.horizon,.34));
  c.fillStyle=hz; c.fillRect(0,WATER_Y-130,W,146);
  // rocky shoreline left + grass
  drawShore(c,R,p);
}
function hexA(rgbStr,a){ // rgb(r,g,b) -> rgba
  if (rgbStr[0]==='#') return rgba(rgbStr,a);
  return rgbStr.replace('rgb(','rgba(').replace(')',`,${a})`);
}
function drawRange(c,R,o){
  // irregular ridge: random peak spacing/heights + shoulder noise, no repeating triangles
  const pts=[]; let x=-30;
  while (x<W+40){
    const peakY=o.peak+Math.pow(R(),1.4)*o.amp;
    pts.push([x,peakY,true]);
    const shoulderX=x+34+R()*70;
    pts.push([shoulderX,peakY+22+R()*o.amp*.42,false]);
    x=shoulderX+40+R()*86;
  }
  c.beginPath(); c.moveTo(-10,o.base);
  pts.forEach((pt,i)=>{
    if(i===0){c.lineTo(pt[0],pt[1]);return;}
    const [px,py]=pts[i-1], mx=(px+pt[0])/2, my=(py+pt[1])/2+(R()-.5)*16;
    c.quadraticCurveTo(px,py,mx,my); c.lineTo(pt[0],pt[1]);
  });
  c.lineTo(W+10,o.base); c.closePath();
  const g=c.createLinearGradient(0,o.peak,0,o.base);
  g.addColorStop(0,o.color); g.addColorStop(.55,mixHex(o.color,o.shade,.55)); g.addColorStop(1,o.shade);
  c.fillStyle=g; c.fill();
  c.save(); c.clip();
  // sunlit / shaded faces from true peaks only, soft alpha
  pts.forEach((pt,i)=>{
    if(!pt[2]) return;
    const [px,py]=pt;
    c.fillStyle='rgba(255,255,255,.09)';
    c.beginPath(); c.moveTo(px,py); c.lineTo(px-16-R()*30,o.base); c.lineTo(px+6,o.base); c.closePath(); c.fill();
    c.fillStyle='rgba(18,38,58,.15)';
    c.beginPath(); c.moveTo(px,py); c.lineTo(px+30+R()*56,o.base); c.lineTo(px+4,o.base); c.closePath(); c.fill();
    c.strokeStyle='rgba(28,48,68,.16)'; c.lineWidth=1.6;
    for(let j=0;j<2;j++){ c.beginPath(); c.moveTo(px+(R()-.5)*22,py+20);
      c.quadraticCurveTo(px+(R()-.5)*56,py+84,px+(R()-.5)*92,o.base); c.stroke(); }
    // snow only on the highest peaks, small + irregular
    if (py<o.peak+o.amp*o.snow*.55){
      const sw=13+R()*15, sd=12+R()*13;
      c.fillStyle='rgba(250,252,255,.9)'; c.beginPath();
      c.moveTo(px-sw,py+sd); c.lineTo(px-sw*.35,py+sd*.45); c.lineTo(px,py);
      c.lineTo(px+sw*.5,py+sd*.6); c.lineTo(px+sw,py+sd*1.15);
      c.lineTo(px+sw*.3,py+sd*.8); c.lineTo(px-sw*.15,py+sd*1.25); c.closePath(); c.fill();
      c.fillStyle='rgba(185,212,235,.5)'; c.beginPath();
      c.moveTo(px,py); c.lineTo(px+sw,py+sd*1.15); c.lineTo(px+sw*.3,py+sd*.8); c.closePath(); c.fill();
    }
  });
  for (let i=0;i<650;i++){ c.fillStyle=R()<.5?'rgba(255,255,255,.04)':'rgba(15,35,55,.06)';
    c.fillRect(R()*W,o.peak+R()*(o.base-o.peak),2,2); }
  c.restore();
  const hg=c.createLinearGradient(0,o.peak-10,0,o.base);
  hg.addColorStop(0,hexA(o.p.horizon,0)); hg.addColorStop(1,hexA(o.p.horizon,o.haze*.55));
  c.fillStyle=hg; c.fillRect(0,o.peak-10,W,o.base-o.peak+12);
}
function drawHills(c,R,p){
  for (const [off,col,amp] of [[0,'#4a7260',54],[1,'#3a604e',38]]){
    c.fillStyle=col; c.beginPath(); c.moveTo(0,WATER_Y+6);
    for (let x=0;x<=W;x+=32){ const y=WATER_Y-18-off*16-Math.abs(Math.sin(x*.006+off*2.1))*amp-Math.sin(x*.02+off)*7;
      c.lineTo(x,y); }
    c.lineTo(W,WATER_Y+6); c.closePath(); c.fill();
    c.save(); c.clip();
    for (let i=0;i<500;i++){ c.fillStyle=R()<.5?'rgba(255,255,230,.05)':'rgba(10,35,25,.09)';
      c.fillRect(R()*W,WATER_Y-90+R()*96,3,2); }
    c.restore();
  }
}
function pine(c,x,base,h,color,dark,R){
  const w=h*.34;
  c.fillStyle='#4a3520'; c.fillRect(x-2,base-h*.16,4,h*.16);
  for (let i=0;i<4;i++){ const t=i/4, y=base-h*.12-t*h*.72, ww=w*(1-t*.62);
    const g=c.createLinearGradient(x-ww,y,x+ww,y);
    g.addColorStop(0,dark); g.addColorStop(.55,color); g.addColorStop(1,dark);
    c.fillStyle=g; c.beginPath();
    c.moveTo(x,y-h*.34);
    // jagged branch edges
    for (let j=1;j<=4;j++) c.lineTo(x+ww*j/4, y-h*.34+ (h*.34)*j/4 + (R()-.5)*4);
    c.lineTo(x,y+3);
    for (let j=4;j>=1;j--) c.lineTo(x-ww*j/4, y-h*.34+(h*.34)*j/4+(R()-.5)*4);
    c.closePath(); c.fill();
  }
  c.fillStyle='rgba(255,240,200,.14)';
  c.beginPath(); c.moveTo(x,base-h); c.lineTo(x+w*.16,base-h*.55); c.lineTo(x,base-h*.5); c.closePath(); c.fill();
}
function drawForest(c,R,o){
  c.save(); c.globalAlpha=o.alpha;
  const trees=[];
  for (let i=0;i<o.n;i++) trees.push({x:-20+R()*(W+40),h:o.hMin+R()*(o.hMax-o.hMin),d:R()});
  trees.sort((a,b)=>a.h-b.h);
  trees.forEach(t=>pine(c,t.x,o.y+(t.d*8-4),t.h,o.color,o.dark,R));
  c.restore();
}
function drawShore(c,R,p){
  // rocks along left shore + scattered right
  for (let i=0;i<26;i++){ const x=R()*360-30, y=WATER_Y+8+R()*38, r=9+R()*30;
    const g=c.createRadialGradient(x-r*.3,y-r*.4,2,x,y,r);
    g.addColorStop(0,'#9aa4a6'); g.addColorStop(.6,'#6d7a7e'); g.addColorStop(1,'#48555a');
    c.fillStyle=g; c.beginPath();
    c.moveTo(x-r,y+r*.35);
    for (let j=0;j<=6;j++){ const a=Math.PI*(j/6); c.lineTo(x+Math.cos(Math.PI-a)*r*(0.8+R()*.3), y-Math.sin(a)*r*.62); }
    c.closePath(); c.fill();
    c.strokeStyle='rgba(255,255,255,.35)'; c.lineWidth=1.4;
    c.beginPath(); c.ellipse(x,y+r*.38,r*1.15,r*.2,0,0.15,Math.PI-.15); c.stroke(); // foam
  }
  // grass tufts
  c.strokeStyle='#4d7d46'; c.lineWidth=2; c.lineCap='round';
  for (let i=0;i<180;i++){ const x=R()*430-20, y=WATER_Y+16+R()*30, h=9+R()*20;
    c.strokeStyle=R()<.4?'#6d9a52':'#3f6d3c';
    c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x+(R()-.5)*8,y-h*.6,x+(R()-.5)*14,y-h); c.stroke(); }
}
function drawDock(c,R){
  R=R||rng(4242);
  const deckY=WATER_Y+4, deckFront=WATER_Y+25, x0=-6, x1=404;
  // posts going into the water (drawn first, deck overlaps tops)
  [38,150,262,372].forEach((x,i)=>{
    const g=c.createLinearGradient(x,0,x+17,0);
    g.addColorStop(0,'#3e2a18'); g.addColorStop(.45,'#6d4c2c'); g.addColorStop(1,'#2f2012');
    c.fillStyle=g; c.fillRect(x,deckY+8,17,118);
    c.fillStyle='rgba(16,42,54,.5)'; c.fillRect(x,deckFront+16,17,110); // submerged tint
    c.fillStyle='rgba(255,255,255,.30)'; c.fillRect(x-4,deckFront+13,25,3); // foam
    c.strokeStyle='rgba(255,255,255,.22)'; c.lineWidth=1.6;
    c.beginPath(); c.ellipse(x+8,deckFront+18+Math.sin(time*2+i*1.7)*1.6,27,5,0,.15,Math.PI-.15); c.stroke();
  });
  // diagonal cross braces between posts
  c.strokeStyle='rgba(74,50,28,.9)'; c.lineWidth=7; c.lineCap='round';
  [[46,158],[158,270],[270,380]].forEach(([a,b])=>{
    c.beginPath(); c.moveTo(a,deckFront+52); c.lineTo(b,deckFront+6); c.stroke(); });
  // deck: perspective top surface + front face
  const topG=c.createLinearGradient(0,deckY-8,0,deckFront);
  topG.addColorStop(0,'#b08254'); topG.addColorStop(1,'#8a6238');
  c.fillStyle=topG; c.beginPath();
  c.moveTo(x0,deckY); c.lineTo(x1-16,deckY); c.lineTo(x1,deckFront); c.lineTo(x0,deckFront);
  c.closePath(); c.fill();
  // plank seams running into the scene + grain + nails
  for(let x=8;x<x1-8;x+=38){
    c.strokeStyle='rgba(70,45,22,.55)'; c.lineWidth=2;
    c.beginPath(); c.moveTo(x,deckY+1); c.lineTo(x+7,deckFront-1); c.stroke();
    c.strokeStyle='rgba(90,60,32,.35)'; c.lineWidth=1;
    for(let j=0;j<3;j++){ const gy=deckY+5+j*5+R()*2;
      c.beginPath(); c.moveTo(x+3,gy); c.bezierCurveTo(x+13,gy+1,x+24,gy-1,x+34,gy+1); c.stroke(); }
    c.fillStyle='rgba(40,26,14,.75)';
    [[x+6,deckY+5],[x+30,deckY+5]].forEach(n=>{c.beginPath();c.arc(n[0],n[1],1.6,0,7);c.fill();});
  }
  c.fillStyle='rgba(255,238,205,.28)'; c.fillRect(x0,deckY,x1-x0,2.4); // sunlit edge
  // front face boards
  const frontG=c.createLinearGradient(0,deckFront,0,deckFront+16);
  frontG.addColorStop(0,'#6d4a28'); frontG.addColorStop(1,'#4a3018');
  c.fillStyle=frontG; c.fillRect(x0,deckFront,x1-x0,15);
  c.strokeStyle='rgba(40,26,12,.6)'; c.lineWidth=1.6;
  for(let x=10;x<x1;x+=38){ c.beginPath(); c.moveTo(x,deckFront); c.lineTo(x,deckFront+15); c.stroke(); }
  c.fillStyle='rgba(255,255,255,.20)'; c.fillRect(x0,deckFront+14,x1-x0,2.4);
  // rope coil
  c.strokeStyle='#b49b6d'; c.lineWidth=4;
  [0,1,2].forEach(i=>{c.beginPath();c.ellipse(72,deckY-3-i*3.4,21-i*4,6,0,0,7);c.stroke();});
  // tackle box
  const tg=c.createLinearGradient(0,deckY-34,0,deckY);
  tg.addColorStop(0,'#d95f43'); tg.addColorStop(1,'#a53e2b'); c.fillStyle=tg;
  c.beginPath(); c.roundRect(112,deckY-32,56,32,5); c.fill();
  c.fillStyle='#8c3322'; c.fillRect(112,deckY-32,56,9);
  c.strokeStyle='#5d2013'; c.lineWidth=2.4;
  c.beginPath(); c.arc(140,deckY-32,11,Math.PI,0); c.stroke();
  c.fillStyle='#e8c87a'; c.fillRect(135,deckY-25,10,7);
  // bucket with water sheen
  const bg=c.createLinearGradient(304,0,344,0);
  bg.addColorStop(0,'#c3d2d8'); bg.addColorStop(.5,'#8fa8b2'); bg.addColorStop(1,'#647e8a');
  c.fillStyle=bg; c.beginPath();
  c.moveTo(305,deckY-30); c.lineTo(343,deckY-30); c.lineTo(337,deckY); c.lineTo(311,deckY); c.closePath(); c.fill();
  c.fillStyle='#7fc4d4'; c.beginPath(); c.ellipse(324,deckY-30,19,4.5,0,0,7); c.fill();
  c.strokeStyle='rgba(60,80,90,.7)'; c.lineWidth=2;
  c.beginPath(); c.arc(324,deckY-30,19,Math.PI*1.08,Math.PI*1.92); c.stroke();
  // lantern on a post at the dock end
  c.fillStyle='#2e2a26'; c.fillRect(384,deckY-64,5,64);
  const lg=c.createRadialGradient(386,deckY-74,2,386,deckY-74,40);
  lg.addColorStop(0,'rgba(255,214,140,.85)'); lg.addColorStop(1,'rgba(255,214,140,0)');
  c.fillStyle=lg; c.fillRect(344,deckY-116,84,84);
  c.fillStyle='#3a332c'; c.fillRect(377,deckY-88,19,24);
  c.fillStyle='#ffd98a'; c.fillRect(380,deckY-84,13,16);
  c.strokeStyle='#3a332c'; c.lineWidth=2; c.strokeRect(377,deckY-88,19,24);
  c.beginPath(); c.moveTo(374,deckY-88); c.lineTo(386,deckY-98); c.lineTo(399,deckY-88); c.closePath();
  c.fillStyle='#3a332c'; c.fill();
}

// ---------- Fish rendering (realistic shading) ----------
function drawFish(c,sp,x,y,scale,dir,t,alpha=1){
  const L=96*scale,Hh=36*scale,wag=Math.sin(t*8+x*.02)*6*scale;
  c.save(); c.globalAlpha=alpha; c.translate(x,y); c.scale(dir,1);
  // soft shadow handled by caller for shadows; tail fin translucent
  c.fillStyle=rgba(sp.fin,.82); c.beginPath();
  c.moveTo(-L*.36,0);
  c.quadraticCurveTo(-L*.58,-Hh*.72+wag,-L*.66,-Hh*.78+wag);
  c.quadraticCurveTo(-L*.56,-Hh*.1,-L*.58,0);
  c.quadraticCurveTo(-L*.56,Hh*.1,-L*.66,Hh*.78+wag);
  c.quadraticCurveTo(-L*.58,Hh*.72+wag,-L*.36,0); c.fill();
  c.strokeStyle=rgba(sp.fin,.5); c.lineWidth=1.2*scale;
  for (let i=-2;i<=2;i++){ c.beginPath(); c.moveTo(-L*.4,i*2*scale);
    c.quadraticCurveTo(-L*.55,i*Hh*.2+wag*.7,-L*.64,i*Hh*.34+wag); c.stroke(); }
  // body path
  const bodyPath=()=>{ c.beginPath(); c.moveTo(-L*.44,0);
    c.bezierCurveTo(-L*.28,-Hh*.58,L*.12,-Hh*.66,L*.36,-Hh*.34);
    c.bezierCurveTo(L*.54,-Hh*.12,L*.56,Hh*.1,L*.36,Hh*.34);
    c.bezierCurveTo(L*.1,Hh*.64,-L*.3,Hh*.56,-L*.44,0); c.closePath(); };
  const g=c.createLinearGradient(0,-Hh*.65,0,Hh*.65);
  g.addColorStop(0,sp.fin); g.addColorStop(.32,sp.body);
  g.addColorStop(.62,mixHex(sp.body,sp.belly||'#e8eee8',.55)); g.addColorStop(1,sp.belly||'#e8eee8');
  bodyPath(); c.fillStyle=g; c.fill();
  c.save(); bodyPath(); c.clip();
  // scale texture rows
  c.strokeStyle='rgba(255,255,255,.20)'; c.lineWidth=1.1*scale;
  for (let row=0;row<5;row++) for (let i=0;i<9;i++){
    const sx=-L*.4+i*L*.105+(row%2)*L*.05, sy=-Hh*.42+row*Hh*.21;
    c.beginPath(); c.arc(sx,sy,L*.062,0.15*Math.PI,0.9*Math.PI); c.stroke(); }
  c.strokeStyle='rgba(15,35,45,.14)';
  for (let row=0;row<5;row++) for (let i=0;i<9;i++){
    const sx=-L*.4+i*L*.105+(row%2)*L*.05, sy=-Hh*.4+row*Hh*.21;
    c.beginPath(); c.arc(sx,sy,L*.062,0.2*Math.PI,0.85*Math.PI); c.stroke(); }
  // patterns
  if (sp.pattern==='stripes'||sp.pattern==='bars'){ c.fillStyle='rgba(18,38,48,.34)';
    for (let i=0;i<4;i++){ c.save(); c.translate(-L*.26+i*L*.17,0); c.rotate(.16);
      c.fillRect(-L*.028,-Hh*.7,L*.056,Hh*1.4); c.restore(); } }
  else if (sp.pattern==='spots'){ c.fillStyle='rgba(18,38,48,.42)';
    [[-.22,-.16],[-.02,.13],[.17,-.22],[.04,-.32],[-.34,.1],[.3,.04],[-.12,.3],[.24,.26]]
      .forEach(p=>{c.beginPath();c.arc(p[0]*L,p[1]*Hh,3.6*scale,0,7);c.fill();});
    c.fillStyle='rgba(220,110,120,.35)';
    [[-.1,-.05],[.12,.08]].forEach(p=>{c.beginPath();c.arc(p[0]*L,p[1]*Hh,6*scale,0,7);c.fill();}); }
  else if (sp.pattern==='stripe'){ const sg=c.createLinearGradient(0,-Hh*.12,0,Hh*.14);
    sg.addColorStop(0,'rgba(18,38,48,0)'); sg.addColorStop(.5,'rgba(18,38,48,.5)'); sg.addColorStop(1,'rgba(18,38,48,0)');
    c.fillStyle=sg; c.fillRect(-L*.48,-Hh*.13,L*1.02,Hh*.27); }
  else if (sp.pattern==='scales'){ c.strokeStyle='rgba(255,242,205,.65)'; c.lineWidth=2*scale;
    for (let i=0;i<6;i++) for (let j=0;j<3;j++){ c.beginPath();
      c.arc(-L*.34+i*L*.14,-Hh*.3+j*Hh*.3,8*scale,0,Math.PI); c.stroke(); } }
  else if (sp.pattern==='patch'){ c.fillStyle='rgba(232,97,60,.78)';
    c.beginPath(); c.ellipse(L*.03,-Hh*.08,L*.18,Hh*.36,.4,0,7); c.fill();
    c.fillStyle='rgba(232,97,60,.5)';
    c.beginPath(); c.ellipse(-L*.24,Hh*.16,L*.11,Hh*.24,-.3,0,7); c.fill(); }
  else if (sp.pattern==='ridges'){ c.fillStyle='rgba(255,255,255,.38)';
    for (let i=0;i<6;i++){ c.beginPath();
      c.moveTo(-L*.36+i*L*.13,-Hh*.4); c.lineTo(-L*.31+i*L*.13,-Hh*.6);
      c.lineTo(-L*.26+i*L*.13,-Hh*.4); c.closePath(); c.fill(); } }
  // top highlight sheen
  const sheen=c.createLinearGradient(0,-Hh*.65,0,0);
  sheen.addColorStop(0,'rgba(255,255,255,.42)'); sheen.addColorStop(1,'rgba(255,255,255,0)');
  c.fillStyle=sheen; c.fillRect(-L*.5,-Hh*.68,L*1.1,Hh*.68);
  c.restore();
  // dorsal + anal + pectoral fins (translucent, ray lines)
  c.fillStyle=rgba(sp.fin,.78); c.beginPath();
  c.moveTo(-L*.12,-Hh*.44); c.quadraticCurveTo(L*.02,-Hh*1.02,L*.22,-Hh*.36);
  c.quadraticCurveTo(L*.02,-Hh*.3,-L*.12,-Hh*.44); c.fill();
  c.beginPath(); c.moveTo(-L*.16,Hh*.44); c.quadraticCurveTo(-L*.02,Hh*.86,L*.12,Hh*.4);
  c.quadraticCurveTo(-L*.04,Hh*.34,-L*.16,Hh*.44); c.fill();
  c.fillStyle=rgba(sp.fin,.68); c.beginPath();
  c.moveTo(L*.06,Hh*.16); c.quadraticCurveTo(L*.16,Hh*.68+wag*.35,L*.3,Hh*.34);
  c.quadraticCurveTo(L*.16,Hh*.3,L*.06,Hh*.16); c.fill();
  if (sp.pattern==='whiskers'){ c.strokeStyle=sp.fin; c.lineWidth=2*scale; c.lineCap='round';
    [-1,1].forEach(s=>{ c.beginPath(); c.moveTo(L*.44,s*Hh*.12);
      c.quadraticCurveTo(L*.64,s*Hh*.34,L*.76,s*Hh*.02); c.stroke();
      c.beginPath(); c.moveTo(L*.42,s*Hh*.2);
      c.quadraticCurveTo(L*.58,s*Hh*.46,L*.68,s*Hh*.3); c.stroke(); }); }
  // gill curve, lateral line, eye with highlight, mouth
  c.strokeStyle='rgba(15,35,45,.4)'; c.lineWidth=2*scale;
  c.beginPath(); c.arc(L*.22,0,Hh*.36,-1.15,1.15); c.stroke();
  c.strokeStyle='rgba(15,35,45,.22)'; c.lineWidth=1.3*scale;
  c.beginPath(); c.moveTo(-L*.4,0); c.quadraticCurveTo(0,Hh*.05,L*.3,-Hh*.02); c.stroke();
  c.fillStyle='#f6f2df'; c.beginPath(); c.arc(L*.36,-Hh*.15,5.6*scale,0,7); c.fill();
  c.fillStyle='#14242e'; c.beginPath(); c.arc(L*.375,-Hh*.15,3.1*scale,0,7); c.fill();
  c.fillStyle='rgba(255,255,255,.95)'; c.beginPath(); c.arc(L*.39,-Hh*.2,1.3*scale,0,7); c.fill();
  c.strokeStyle='rgba(15,35,45,.55)'; c.lineWidth=1.8*scale;
  c.beginPath(); c.arc(L*.475,Hh*.07,5.4*scale,.35,2.25); c.stroke();
  c.restore();
}

// ---------- Angler (realistic proportions/clothing) ----------
function rodGeometry(){
  const ax=238, ay=WATER_Y+5;
  const breathe=Math.sin(time*1.5)*1.6;
  let lean=0, flick=0;
  if (state==='charging') lean=-power*.06;
  if (castAnim>0) flick=Math.sin((1-castAnim)*Math.PI);
  if (state==='reel'&&hooked) lean=4+hooked.tension*.045+Math.sin(time*7)*1.4;
  const bend=state==='charging'?power*.42:state==='reel'&&hooked?14+hooked.tension*.62:10;
  const handX=ax+30+lean, handY=ay-88+breathe*.4;
  const tipX=state==='charging'?handX+96-power*1.05:handX+150+flick*36;
  const tipY=handY-118-bend*.42+flick*26;
  return {ax,ay,breathe,lean,handX,handY,tipX,tipY,bend};
}
function drawAngler(c,reflection=false){
  const {ax,ay,breathe,lean,handX,handY,tipX,tipY,bend}=rodGeometry();
  c.save();
  if (!reflection){ // soft contact shadow on dock
    c.fillStyle='rgba(30,20,10,.32)'; c.beginPath();
    c.ellipse(ax+8,ay+3,44,8,0,0,7); c.fill(); }
  const hipY=ay-58+breathe*.5, shoulderY=ay-104+breathe, headY=ay-128+breathe;
  // waders legs with shading + boots
  const leg=(x0,x1)=>{ const g=c.createLinearGradient(x0-9,0,x0+9,0);
    g.addColorStop(0,'#33463c'); g.addColorStop(.5,'#4d6656'); g.addColorStop(1,'#2a3a32');
    c.fillStyle=g; c.beginPath();
    c.moveTo(x0-9,hipY); c.lineTo(x0+9,hipY); c.lineTo(x1+7,ay-8); c.lineTo(x1-8,ay-8);
    c.closePath(); c.fill();
    c.fillStyle='#2b241d'; c.beginPath(); c.roundRect(x1-9,ay-10,26,10,4); c.fill(); };
  leg(ax-8,ax-16); leg(ax+11,ax+20);
  // jacket torso, leaning, shaded, zipper + pocket + collar
  c.save(); c.translate(ax,hipY); c.rotate(lean*.006);
  const jg=c.createLinearGradient(-24,0,26,0);
  jg.addColorStop(0,'#b84a2e'); jg.addColorStop(.45,'#e0683f'); jg.addColorStop(1,'#9c3d24');
  c.fillStyle=jg; c.beginPath();
  c.moveTo(-20,4); c.quadraticCurveTo(-25,-34,-15,-50);
  c.quadraticCurveTo(0,-58,17,-50); c.quadraticCurveTo(26,-30,21,4);
  c.quadraticCurveTo(0,10,-20,4); c.fill();
  c.strokeStyle='rgba(90,35,18,.65)'; c.lineWidth=2.4;
  c.beginPath(); c.moveTo(4,-52); c.lineTo(3,5); c.stroke();
  c.fillStyle='rgba(120,45,24,.8)'; c.fillRect(-16,-20,15,13); c.fillRect(8,-20,13,13);
  c.strokeStyle='rgba(255,220,190,.35)'; c.lineWidth=1.4;
  c.strokeRect(-16,-20,15,13); c.strokeRect(8,-20,13,13);
  c.fillStyle='#8c3a22'; c.beginPath(); c.roundRect(-13,-58,30,11,5); c.fill(); // collar
  c.restore();
  // arms: far arm to reel, near arm to grip; sleeves + hands
  const arm=(sx,sy,ex,ey,col)=>{ c.strokeStyle=col; c.lineWidth=13; c.lineCap='round';
    c.beginPath(); c.moveTo(sx,sy);
    c.quadraticCurveTo((sx+ex)/2+4,(sy+ey)/2+12,ex,ey); c.stroke();
    c.fillStyle='#e8b48c'; c.beginPath(); c.arc(ex,ey,6.4,0,7); c.fill(); };
  arm(ax+10,shoulderY+8,handX-16,handY+14,'#a8442a');
  arm(ax+15,shoulderY+4,handX,handY,'#d95f38');
  // head: skin shading, ear, nose hint, beard shadow, cap with brim
  const hg=c.createRadialGradient(ax+8,headY-6,3,ax+4,headY,19);
  hg.addColorStop(0,'#f6cfa8'); hg.addColorStop(1,'#d99e72');
  c.fillStyle=hg; c.beginPath(); c.ellipse(ax+4,headY,15,17.5,0,0,7); c.fill();
  c.fillStyle='rgba(120,80,55,.35)'; c.beginPath();
  c.ellipse(ax+9,headY+10,10,7,.3,0,Math.PI); c.fill(); // jaw shade
  c.fillStyle='#e0aa80'; c.beginPath(); c.arc(ax-9,headY+1,4.4,0,7); c.fill(); // ear
  c.fillStyle='#26333c'; c.beginPath(); c.arc(ax+12,headY-2,2.1,0,7); c.fill(); // eye
  c.strokeStyle='rgba(120,70,45,.7)'; c.lineWidth=1.6;
  c.beginPath(); c.moveTo(ax+17,headY+1); c.lineTo(ax+19,headY+5); c.stroke(); // nose
  const capG=c.createLinearGradient(ax-14,headY-24,ax+22,headY-8);
  capG.addColorStop(0,'#2a7d8c'); capG.addColorStop(1,'#175263');
  c.fillStyle=capG; c.beginPath();
  c.ellipse(ax+3,headY-13,17,11,0,Math.PI,0); c.fill();
  c.beginPath(); c.ellipse(ax+22,headY-12,15,4.6,.08,0,7); c.fill(); // brim
  c.fillStyle='rgba(255,255,255,.25)'; c.beginPath();
  c.ellipse(ax-2,headY-19,9,4,-.3,0,7); c.fill();
  // rod: tapered, guides, reel
  const vib=state==='reel'&&hooked&&hooked.surge>.25?Math.sin(time*46)*hooked.surge*2.2:0;
  c.strokeStyle='#3c2c1c'; c.lineCap='round';
  for (let i=0;i<3;i++){ c.lineWidth=5-i*1.3; c.beginPath();
    const t0=i/3,t1=(i+1)/3;
    const q=t=>{ const mx=handX+74,my=handY-64-bend*.3;
      return [ (1-t)*(1-t)*(handX-30)+2*(1-t)*t*mx+t*t*tipX,
               (1-t)*(1-t)*(handY+24)+2*(1-t)*t*my+t*t*(tipY+vib) ]; };
    const [x0,y0]=q(t0),[x1,y1]=q(t1); c.moveTo(x0,y0); c.lineTo(x1,y1); c.stroke(); }
  c.strokeStyle='rgba(220,225,230,.85)'; c.lineWidth=1.5;
  [.45,.68,.88].forEach(t=>{ const mx=handX+74,my=handY-64-bend*.3;
    const x=(1-t)*(1-t)*(handX-30)+2*(1-t)*t*mx+t*t*tipX;
    const y=(1-t)*(1-t)*(handY+24)+2*(1-t)*t*my+t*t*(tipY+vib);
    c.beginPath(); c.arc(x,y+3.4,3.1,0,7); c.stroke(); });
  // reel body + spool + handle (spins while reeling)
  c.fillStyle='#2e3438'; c.beginPath(); c.roundRect(handX-4,handY+4,17,15,4); c.fill();
  c.fillStyle='#c9a227'; c.beginPath(); c.arc(handX+4,handY+11,7.4,0,7); c.fill();
  c.fillStyle='#8a6d14'; c.beginPath(); c.arc(handX+4,handY+11,3.4,0,7); c.fill();
  const ra=state==='reel'&&holding?time*17:1.1;
  c.strokeStyle='#2e3438'; c.lineWidth=2.6; c.beginPath();
  c.moveTo(handX+4,handY+11); c.lineTo(handX+4+Math.cos(ra)*11,handY+11+Math.sin(ra)*11); c.stroke();
  c.fillStyle='#57452c'; c.beginPath();
  c.arc(handX+4+Math.cos(ra)*12,handY+11+Math.sin(ra)*12,3.6,0,7); c.fill();
  c.restore();
  return {tipX,tipY:tipyFix(tipY)};
  function tipyFix(v){return v;}
}

// ---------- Particles / ripples / popups ----------
function spawn(p){ if (particles.length<MAX_PARTICLES) particles.push(p); }
function splash(x,y,n,power=1,color='235,250,255'){
  for (let i=0;i<n;i++) spawn({kind:'drop',x,y,vx:(Math.random()-.5)*230*power,
    vy:-(70+Math.random()*230)*power,life:.5+Math.random()*.45,maxLife:.95,
    r:1.4+Math.random()*2.8,color});
}
function spray(x,y,n){ for (let i=0;i<n;i++) spawn({kind:'drop',x:x+(Math.random()-.5)*36,y,
  vx:(Math.random()-.5)*150,vy:-(40+Math.random()*130),life:.35+Math.random()*.3,maxLife:.65,
  r:1.1+Math.random()*2,color:'225,245,250'}); }
function sparkleBurst(x,y,n,color){ for (let i=0;i<n;i++){ const a=Math.random()*Math.PI*2,
  sp=40+Math.random()*190; spawn({kind:'spark',x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-70,
  life:.6+Math.random()*.7,maxLife:1.3,r:1.6+Math.random()*2.6,color}); } }
function addRipple(x,y,maxR,a=.5){ ripples.push({x,y,r:5,maxR,a}); if (ripples.length>60) ripples.shift(); }

// ---------- Scene drawing ----------
function drawCloud(c,cl,p){
  const dark=weather.id==='rain';
  const base=dark?'105,124,138':(p.hour>17?'250,205,180':'255,255,255');
  const shade=dark?'72,90,104':(p.hour>17?'205,150,150':'196,218,232');
  const puffs=[[0,0,54],[48,8,42],[-52,10,40],[16,-20,42],[-24,-14,36],[74,16,30],[-80,18,28]];
  // shaded underside
  c.fillStyle=`rgba(${shade},.88)`; c.beginPath();
  puffs.forEach(q=>c.ellipse(cl.x+q[0]*cl.s,cl.y+(q[1]+9)*cl.s,q[2]*cl.s,q[2]*.5*cl.s,0,0,7)); c.fill();
  c.fillStyle=`rgba(${base},.94)`; c.beginPath();
  puffs.forEach(q=>c.ellipse(cl.x+q[0]*cl.s,cl.y+q[1]*cl.s,q[2]*cl.s,q[2]*.52*cl.s,0,0,7)); c.fill();
  // lit top edges
  c.fillStyle='rgba(255,252,240,.75)'; c.beginPath();
  puffs.slice(0,5).forEach(q=>c.ellipse(cl.x+q[0]*cl.s-6*cl.s,cl.y+(q[1]-13)*cl.s,q[2]*.62*cl.s,q[2]*.3*cl.s,-.15,0,7)); c.fill();
}
function drawWater(dt,p){
  const s=sunPos();
  const wg=ctx.createLinearGradient(0,WATER_Y,0,H);
  wg.addColorStop(0,p.waterTop); wg.addColorStop(.28,mixHex('#2a6d84',p.waterTop,.45));
  wg.addColorStop(.65,p.waterDeep); wg.addColorStop(1,'#081c2c');
  ctx.fillStyle=wg; ctx.fillRect(0,WATER_Y,W,H-WATER_Y);
  // sky reflection tint near surface
  const rg=ctx.createLinearGradient(0,WATER_Y,0,WATER_Y+110);
  rg.addColorStop(0,hexA(p.horizon,.2)); rg.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=rg; ctx.fillRect(0,WATER_Y,W,110);
  // mountain/forest reflection smear (wavy vertical streaks)
  ctx.save(); ctx.beginPath(); ctx.rect(0,WATER_Y,W,120); ctx.clip();
  for (let x=330;x<W;x+=13){ const wob=Math.sin(time*1.7+x*.045)*5;
    ctx.fillStyle=`rgba(38,74,62,${.05+((x*7)%5)*.01})`;
    ctx.fillRect(x+wob,WATER_Y+2,8,54+((x*13)%47)); }
  ctx.restore();
  // underwater light rays
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for (let i=0;i<6;i++){ const x=s.x-260+i*105+Math.sin(time*.4+i)*18;
    const grd=ctx.createLinearGradient(x,WATER_Y,x+70,H);
    grd.addColorStop(0,'rgba(255,240,190,.10)'); grd.addColorStop(1,'rgba(255,240,190,0)');
    ctx.fillStyle=grd; ctx.beginPath();
    ctx.moveTo(x,WATER_Y); ctx.lineTo(x+34,WATER_Y); ctx.lineTo(x+130,H); ctx.lineTo(x+30,H);
    ctx.closePath(); ctx.fill(); }
  ctx.restore();
  // sun glitter path: hundreds of sparkles in a widening column
  const R=rng(777);
  for (let i=0;i<340;i++){ const yy=WATER_Y+6+Math.pow(R(),1.35)*(H-WATER_Y-16);
    const spread=26+(yy-WATER_Y)*.42;
    const xx=s.x+(R()-.5)*2*spread+Math.sin(time*2.2+i*1.7)*7;
    const tw=.25+.75*Math.abs(Math.sin(time*3.1+i*2.39));
    const len=3+R()*13*(0.4+(yy-WATER_Y)/240);
    ctx.strokeStyle=`rgba(255,232,170,${.5*tw*(weather.id==='rain'?.25:1)})`;
    ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(xx-len/2,yy); ctx.lineTo(xx+len/2,yy); ctx.stroke(); }
  // wave normal shimmer: many short strokes
  ctx.lineCap='round';
  for (let i=0;i<190;i++){ const yy=WATER_Y+10+((i*53)%(H-WATER_Y-24));
    const xx=((i*197+Math.sin(time*1.3+i)*34)%(W+120))-60;
    const a=.05+.17*Math.abs(Math.sin(time*1.8+i*1.31));
    ctx.strokeStyle=`rgba(230,248,252,${a})`; ctx.lineWidth=1.7;
    const len=16+(i%5)*9; ctx.beginPath(); ctx.moveTo(xx,yy); ctx.lineTo(xx+len,yy); ctx.stroke(); }
  // animated surface line
  ctx.strokeStyle='rgba(255,255,255,.5)'; ctx.lineWidth=2; ctx.beginPath();
  for (let x=0;x<=W;x+=16){ const y=WATER_Y+2+Math.sin(x*.022+time*2.1)*2.1+Math.sin(x*.008-time*1.2)*1.6;
    x===0?ctx.moveTo(x,y):ctx.lineTo(x,y); }
  ctx.stroke();
  // underwater plants swaying + bubbles
  for (let i=0;i<22;i++){ const x=400+i*41+Math.sin(i*7)*15, sway=Math.sin(time*1.15+i*1.3)*10;
    ctx.strokeStyle=i%3?'rgba(38,112,80,.72)':'rgba(64,140,92,.66)'; ctx.lineWidth=4.6;
    ctx.beginPath(); ctx.moveTo(x,H);
    ctx.bezierCurveTo(x+sway*.4,H-52,x-sway*.5,H-92,x+sway*1.5,H-118-(i%5)*20); ctx.stroke();
    ctx.strokeStyle='rgba(120,190,140,.4)'; ctx.lineWidth=1.8;
    ctx.beginPath(); ctx.moveTo(x+3,H); ctx.quadraticCurveTo(x+sway,H-70,x+sway*1.4,H-104-(i%4)*18); ctx.stroke(); }
  for (let i=0;i<26;i++){ const bx=430+((i*167)%800), by=H-((time*22+i*61)%230);
    ctx.strokeStyle='rgba(220,245,252,.4)'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.arc(bx+Math.sin(time*2+i)*5,by,1.6+(i%3),0,7); ctx.stroke(); }
  // foam at posts/shore
  [42,168,298].forEach((x,i)=>{ ctx.strokeStyle='rgba(255,255,255,.4)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.ellipse(x+8,WATER_Y+40+Math.sin(time*2+i)*1.6,26,5,0,.1,Math.PI-.1); ctx.stroke(); });
}
function drawShadows(dt){
  shadows.forEach(sh=>{
    if (approachShadow===sh && bobber && state==='diving'){
      const tx=bobber.x-44, ty=WATER_Y+52;
      sh.x=lerp(sh.x,tx,dt*.55); sh.y=lerp(sh.y,ty,dt*.55); sh.v=sh.x<tx?18:-18;
    } else {
      sh.x+=sh.v*dt; sh.y+=Math.sin(time*1.5+sh.ph)*9*dt;
      if (sh.x>1245)sh.v=-Math.abs(sh.v); if (sh.x<435)sh.v=Math.abs(sh.v);
      sh.y=clamp(sh.y,WATER_Y+44,H-46);
    }
    const sp=SPECIES[Math.floor(sh.ph)%SPECIES.length];
    drawFish(ctx,{...sp,body:'#0e3045',belly:'#0e3045',fin:'#0e3045',pattern:'plain'},
      sh.x,sh.y,sh.s,sh.v>0?1:-1,time+sh.ph,.20);
  });
}
function drawReflection(p){
  // dock + angler reflection: soft vertical streaks under the deck
  ctx.save();
  for(let i=0;i<46;i++){
    const x=6+i*8.6+Math.sin(time*2.1+i*1.35)*4;
    const len=26+((i*37)%54);
    ctx.fillStyle=i%5?'rgba(96,66,38,.16)':'rgba(210,120,80,.13)';
    ctx.fillRect(x,WATER_Y+58,4.6,len);
  }
  ctx.fillStyle='rgba(232,97,60,.10)';
  ctx.beginPath(); ctx.ellipse(238,WATER_Y+84,30,42,0,0,7); ctx.fill();
  const fg=ctx.createLinearGradient(0,WATER_Y+52,0,WATER_Y+180);
  fg.addColorStop(0,'rgba(10,35,52,0)'); fg.addColorStop(1,'rgba(10,35,52,.5)');
  ctx.fillStyle=fg; ctx.fillRect(0,WATER_Y+52,410,128);
  ctx.restore();
}

// ---------- Progression / HUD ----------
const xpForLevel=lv=>80+(lv-1)*70;
function gainXp(n){ save.xp+=n;
  while (save.xp>=xpForLevel(save.level)){ save.xp-=xpForLevel(save.level); save.level++;
    save.energy=Math.min(100,save.energy+30); sfx.level();
    banner(`⭐ LEVEL ${save.level}!`, levelUnlockText(save.level));
    sparkleBurst(W/2,220,46,'255,217,77'); } }
const coolerValue=()=>save.cooler.reduce((a,f)=>a+f.coins,0);
function refreshHud(){
  $('hud-coins').textContent='🪙 '+Math.round(dispCoins);
  $('hud-level').textContent='Lv '+save.level;
  $('xp-bar').style.width=clamp(save.xp/xpForLevel(save.level)*100,0,100)+'%';
  $('xp-text').textContent=save.xp+' XP';
  const hh=String(Math.floor(clockMin/60)).padStart(2,'0'),
        mm=String(Math.floor(clockMin%60)).padStart(2,'0');
  $('hud-clock').textContent=`${weather.label} · Day ${save.day} · ${hh}:${mm}`;
  $('hud-energy').textContent='⚡ '+Math.round(save.energy);
  $('hud-score').textContent='Score '+Math.round(dispScore);
  const st=$('hud-streak');
  st.classList.toggle('hidden',save.streak<1);
  st.textContent=`🔥 COMBO ×${comboMult()} (${save.streak})`;
  document.querySelector('.logo').textContent=save.location==='falls'?'🌊 Misty Falls':'🎣 Ember Lake';
  $('btn-music').textContent=save.musicOn?'🎵':'🔕';
  renderTracker(); updateObjective();
  const cb=$('btn-cooler');
  cb.textContent=`🧺 ${save.cooler.length}/${COOLER_CAP[save.gear.cooler-1]} · 🪙${coolerValue()}`;
  cb.classList.toggle('full',save.cooler.length>=COOLER_CAP[save.gear.cooler-1]);
  $('btn-sound').textContent=save.muted?'🔇':'🔊';
}
function setAction(label,urgent=false){ const b=$('action-btn');
  b.textContent=label; b.classList.toggle('urgent',urgent);
  b.classList.toggle('hidden',!label); }
function showPower(on){ $('meters').classList.toggle('hidden',!on);
  $('power-wrap').classList.toggle('hidden',!on); }

// ---------- Fish population (underwater) ----------
const PX_M = 17; // vertical pixels per metre
function speciesForDepth(depth){
  const z=zoneOf(depth);
  let pool=SPECIES.filter(sp=>sp.zone===z);
  // neighbours bleed in near zone borders
  if (depth-ZONES[z].min<4 && z>0) pool=pool.concat(SPECIES.filter(sp=>sp.zone===z-1&&!sp.junk));
  const dusk = clockMin>17*60 || clockMin<7*60;
  const weights=pool.map(sp=>{
    let w={common:10,uncommon:6,rare:3,epic:1.4,legendary:.55,junk:1.6}[sp.rarity];
    w*=1+(save.gear.lure-1)*0.22*(sp.rarity==='common'?0.2:1);      // lure draws rarity
    if (sp.id==='moonfish'&&dusk) w*=3;
    if (save.location==='falls'&&['trout','koi','bass','sunfish','tetra'].includes(sp.id)) w*=2.6;
    if (save.daily&&!save.daily.done&&sp.id===save.daily.speciesId) w*=2.2;
    if (sp.treasure) w*=0.35;
    return w; });
  let r=Math.random()*weights.reduce((a,b)=>a+b,0);
  for (let i=0;i<pool.length;i++){ r-=weights[i]; if (r<=0) return pool[i]; }
  return pool[0];
}
function spawnFish(depth){
  const sp=speciesForDepth(depth);
  const dir=Math.random()<.5?-1:1;
  return { sp, x:60+Math.random()*(W-120), depth,
    vx:dir*(14+Math.random()*30), dir, ph:Math.random()*9,
    scale:(sp.junk?0.5:0.36)+Math.random()*0.3+(sp.w[1]>10?0.22:0),
    layer:0.55+Math.random()*0.45,
    curious:0, biteT:0, wob:Math.random()*9 };
}
function ensureFish(){
  const maxD=LINE_DEPTH[save.gear.line-1]+12;
  fishes=fishes.filter(f=>Math.abs(f.depth-camDepth)<46);
  let guard=0;
  while (fishes.length<18 && guard++<90){
    const d=clamp(camDepth+(Math.random()-.42)*72,1.5,maxD);
    const cand=spawnFish(d);
    // keep schools readable: reject spawns crowding an existing fish
    if (fishes.some(f=>Math.abs(f.x-cand.x)<130&&Math.abs(f.depth-cand.depth)<3.2)) continue;
    fishes.push(cand);
  }
}
const rollWeight=sp=>sp.junk?sp.w[0]:+(sp.w[0]+(sp.w[1]-sp.w[0])*Math.pow(Math.random(),1.6)).toFixed(2);

// ---------- Cast → dive ----------
function startCharge(){
  if (save.cooler.length>=COOLER_CAP[save.gear.cooler-1]){
    toast('🧺 Cooler is full — sell your catch first!'); sfx.junk(); return; }
  if (save.energy<8){ toast('😮‍💨 Too tired. Sleep to start a new day.'); return; }
  state='charging'; power=0; powerDir=1; castAnim=0;
  showPower(true); setAction('Release in the green!');
  prompt('Release in the green sweet spot — farther = faster dive.');
  sfx.charge();
}
function releaseCast(){
  if (state!=='charging') return;
  state='casting'; showPower(false); castAnim=1; coachAdvance(1);
  perfectCast=power>=68&&power<=84;
  castDist=power/100;
  const tx=560+castDist*600;
  bobber={ x:372, y:WATER_Y-150, vx:(tx-372)/1.05, vy:-330-power*1.15, landed:false };
  save.energy=Math.max(0,save.energy-8);
  setAction(''); prompt('');
  sfx.cast(); persist(); refreshHud();
}
function landBobber(){
  bobber.landed=true; bobber.y=WATER_Y+14;
  splash(bobber.x,WATER_Y+10,perfectCast?26:16,perfectCast?1.4:1);
  addRipple(bobber.x,WATER_Y+15,64,.6); sfx.plop();
  if (perfectCast){ popup(bobber.x,WATER_Y-70,'🎯 Perfect cast!','#ffd94d',27);
    sparkleBurst(bobber.x,WATER_Y-16,14,'255,217,77'); }
  // begin the dive
  state='diving'; currentZone=-1;
  lure={ x:bobber.x, depth:0.6, vx:0, sink:5+castDist*5+(perfectCast?2.5:0), hookCd:0 };
  fishes=[]; camDepth=4; ensureFish();
  setAction('🎣 Hook / Reel up'); coachAdvance(2);
  prompt(save.tutorial<1?'Steer with mouse or A/D — go deeper for rarer fish!'
        :'Steer the lure. Deeper = rarer. Dodge fish you don\'t want!');
  if (save.tutorial<1){ save.tutorial=1; persist(); }
}
function hookAttempt(){
  if (state!=='diving'||!lure) return;
  let best=null,bd=1e9;
  for (const f of fishes){
    const dx=f.x-lure.x, dy=(f.depth-lure.depth)*PX_M, d=Math.hypot(dx,dy);
    if (d<bd){ bd=d; best=f; }
  }
  if (best && bd<195) startReel(best);
  else if (time-(hookAttempt.warnAt||-9)<2.5) reelUpEmpty();
  else { hookAttempt.warnAt=time; sfx.tick();
    prompt('No fish close enough — steer the lure nearer, or press Hook again to reel up.'); }
}
function reelUpEmpty(){
  state='idle'; lure=null; bobber=null; camT=0;
  setAction('Hold to cast'); prompt('Nothing hooked. Hold to cast again.');
  sfx.tick();
}
function startReel(fish){
  fishes=fishes.filter(f=>f!==fish);
  const sp=fish.sp, weight=rollWeight(sp);
  hooked={ species:sp, weight, golden:!!fish.golden, depth:lure.depth, startDepth:lure.depth,
    fishPos:0.45, fishVel:0, fishTarget:0.45, targetTimer:0,
    barPos:0.45, barVel:0,
    barSize:Math.max(rodBarSize(save.gear.rod), save.totalCaught===0?0.42:0),
    easy:save.totalCaught===0?0.55:1,
    progress:sp.junk?1:(save.totalCaught===0?0.58:0.5), perfect:true, grace:1.4, phase:0,
    tension:30, surge:0, x:fish.x };
  state='reel'; slowmo=0.085; addShake(3);
  splash(lure.x, WATER_Y+12, 10, .8);
  sfx.hook(); if (!sp.junk) sfx.bite();
  setAction('Hold to raise the green bar');
  prompt(sp.junk?`Hooked a ${sp.name}!`:
    save.tutorial<2?'Hold to raise the green bar — keep the fish inside it!':
    `Hooked: ${sp.name}! Keep it in the green.`);
  if (save.tutorial<2){ save.tutorial=2; persist(); }
  coachAdvance(3); if (sp.junk) landFish();
}
function loseFish(msg){
  toast(msg); sfx.snap(); addShake(5); flashRed=1;
  if (save.streak>=2) popup(W/2,200,'💔 Combo lost!','#ff9a8a',26); save.streak=0; hooked=null; lure=null; bobber=null; state='idle'; camT=0;
  setAction('Hold to cast'); prompt('Hold to cast again.');
  persist(); refreshHud();
}
function landFish(){
  const h=hooked;
  const quality = h.species.junk ? 'Normal'
    : (h.perfect && h.startDepth>=40) ? 'Gold'
    : (h.perfect || h.startDepth>=60) ? 'Silver' : 'Normal';
  const qMult={Normal:1,Silver:1.5,Gold:2.5}[quality];
  const combo=comboMult(), goldenMult=h.golden?5:1, ghMult=isGoldenHour()?1.5:1;
  const coins=h.species.treasure?Math.round((260+Math.random()*220)*combo)
    :Math.max(2,Math.round((6+h.weight*9)*RARITY[h.species.rarity].mult*qMult*combo*goldenMult*ghMult));
  const points=Math.round((10+h.weight*14)*RARITY[h.species.rarity].mult*qMult*combo*goldenMult);
  lastCatch={ species:h.species, weight:h.weight, quality, coins, points, combo, golden:!!h.golden, goldenHour:ghMult>1,
              depth:h.startDepth, perfect:h.perfect };
  landing={ species:h.species, weight:h.weight, t:0, x:bobber?bobber.x:760 };
  state='landing'; slowmo=(h.species.rarity==='epic'||h.species.rarity==='legendary'||h.golden)?0.55:0.18;
  splash(landing.x,WATER_Y+10,30,1.5); sfx.splashBig();
  setAction(''); prompt('');
}
function finishCatch(){
  const c=lastCatch, sp=c.species;
  save.cooler.push({ id:sp.id, name:sp.name, weight:c.weight, quality:c.quality, coins:c.coins });
  save.score+=c.points; save.totalCaught++; tripFish++; tripCoins+=c.coins;
  const rec=save.collection[sp.id]||{count:0,best:0};
  const isNew=rec.count===0, prevBest=rec.best, isRecord=!isNew&&c.weight>prevBest;
  rec.count++; rec.best=Math.max(rec.best,c.weight); save.collection[sp.id]=rec;
  if (!sp.junk){ save.streak++; save.bestStreak=Math.max(save.bestStreak,save.streak); }
  gainXp(Math.round(8+c.weight*3+RARITY[sp.rarity].mult*2));
  if (save.streak>=2&&!sp.junk) popup(W/2,196,`🔥 COMBO ×${comboMult()} — next catch pays more!`,'#ffb35e',24);
  if (c.golden) banner('✨ GOLDEN FISH!','×5 value — the lake provides.');
  if (isRecord) banner('🏆 NEW RECORD!',`${sp.name} ${c.weight.toFixed(2)} kg beats ${prevBest.toFixed(2)} kg`);
  if (sp.junk&&!sp.treasure) popup(W/2,240,['🗑️ The lake has a sense of humour.','♻️ One angler\'s trash…','😅 Not every catch is a trophy.'][Math.floor(Math.random()*3)],'#e8dcc0',20);
  questEvent('catch',sp.junk?0:1); questEvent('species',1,{id:sp.id});
  questEvent('depth',c.depth); if (c.perfect&&!sp.junk) questEvent('perfect',1);
  questEvent('streak',save.streak);
  checkDailyBounty(sp); checkMilestones(); coinFountain(c.coins); coachAdvance(4);
  popup(W/2,150,(c.perfect&&!sp.junk?'✨ PERFECT! ':'🎣 ')+sp.name+' +🪙'+c.coins,'#ffd94d',27);
  sparkleBurst(W/2,190,c.quality==='Gold'?42:22,'255,217,77');
  sfx.catch_(sp.rarity); if (c.quality==='Gold') sparkleBurst(W/2,240,30,'255,217,77');
  // catch card
  const card=$('catch-card'); card.className='overlay rarity-'+sp.rarity;
  $('catch-rarity').textContent=RARITY[sp.rarity].label+
    (c.quality!=='Normal'?' · '+c.quality.toUpperCase()+' ★':'')+
    (c.perfect&&!sp.junk?' · PERFECT':'');
  $('catch-rarity').style.color=RARITY[sp.rarity].color;
  $('catch-name').textContent=sp.name;
  $('catch-desc').textContent=sp.desc;
  $('catch-weight').textContent=c.weight.toFixed(2)+' kg';
  $('catch-points').textContent=c.points;
  $('catch-coins').textContent='🪙 '+c.coins+' (in cooler)';
  $('catch-cooler').textContent=
    `🧺 Cooler ${save.cooler.length}/${COOLER_CAP[save.gear.cooler-1]} · worth 🪙${coolerValue()} — sell at the dock.`+
    (c.depth>=15?` Caught at ${Math.round(c.depth)} m in ${ZONES[zoneOf(c.depth)].name}.`:'');
  $('catch-new').classList.toggle('hidden',!isNew);
  const rb=$('catch-record');
  rb.classList.toggle('hidden',!(isRecord||c.combo>1||c.golden||c.goldenHour));
  rb.textContent=[isRecord?`🏆 NEW RECORD — was ${prevBest.toFixed(2)} kg`:'',
    c.golden?'✨ GOLDEN ×5':'', c.combo>1?`🔥 Combo ×${c.combo}`:'',
    c.goldenHour?'🌇 Golden hour ×1.5':''].filter(Boolean).join(' · ');
  const fc=$('catch-fish'), fx2=fc.getContext('2d');
  fx2.clearRect(0,0,fc.width,fc.height);
  drawFish(fx2,sp,fc.width/2,fc.height/2,1.7,1,1.2);
  openOverlay('catch-card');
  state='caught'; hooked=null; lure=null; bobber=null; camT=0; landing=null;
  setAction('Hold to cast'); prompt('Hold to cast — deeper water, rarer fish.');
  persist(); refreshHud();
}
function sellCooler(){
  if (!save.cooler.length){ toast('🧺 Cooler is empty — catch something first!'); return; }
  if (state!=='idle'&&state!=='caught'){ toast('Finish this cast first!'); return; }
  const n=save.cooler.length, v=coolerValue();
  save.coins+=v; save.totalSold+=n; save.cooler=[]; questEvent('coins',v); questEvent('sell',n); coachAdvance(5);
  sfx.sell(); popup(300,WATER_Y-120,`🧺 Sold ${n} fish · +🪙${v}`,'#ffd94d',28);
  toast(`🧺 Trip sold: ${n} fish for 🪙${v}. ${save.coins>=50?'Check the shop — upgrades await!':''}`);
  tripFish=0; tripCoins=0;
  persist(); refreshHud();
}
function nextDay(){
  save.day++; save.energy=100; clockMin=8*60;
  weather=WEATHERS[Math.floor(Math.random()*WEATHERS.length)];
  rollDailyBounty(); goldenHourAnnouncedDay=0;
  state='idle'; bobber=null; lure=null; hooked=null; landing=null; camT=0; bgKey='';
  setAction('Hold to cast');
  prompt(`Day ${save.day} — ${weather.label}. The lake is waiting.`);
  toast(`🌅 Day ${save.day} · ${weather.label} · energy restored`);
  persist(); refreshHud();
}

// ---------- Update ----------
function updateFish(dt){
  const attract=lureRadius(save.gear.lure);
  for (const f of fishes){
    f.ph+=dt*3; f.wob+=dt;
    let tx=f.vx, ty=Math.sin(f.wob*1.3)*1.1; // depth drift m/s
    if (state==='diving'&&lure&&!f.sp.junk){
      const dx=lure.x-f.x, dy=(lure.depth-f.depth)*PX_M, d=Math.hypot(dx,dy);
      if (d<attract){ f.curious=Math.min(1,f.curious+dt*1.6);
        const sp=46+f.curious*85;
        tx=dx/Math.max(1,d)*sp; ty=dy/Math.max(1,d)*sp/PX_M;
        f.dir=dx>=0?1:-1;
        if (d<82){ f.biteT+=dt*baitSpeed(save.gear.bait)*weather.bite;
          if (f.biteT>0.38){ startReel(f); return; } }
        else f.biteT=Math.max(0,f.biteT-dt*2);
      } else { f.curious=Math.max(0,f.curious-dt); f.biteT=0; }
    }
    f.x+=tx*dt; f.depth=clamp(f.depth+ty*dt,0.8,150);
    if (Math.abs(tx)>4) f.dir=tx>=0?1:-1;
    if (f.x<30){ f.x=30; f.vx=Math.abs(f.vx); }
    if (f.x>W-30){ f.x=W-30; f.vx=-Math.abs(f.vx); }
    if (Math.random()<dt*0.25) bubbles.push({x:f.x+f.dir*26*f.scale,
      depth:f.depth-0.4,r:1.4+Math.random()*2.4,vy:2.2+Math.random()*2});
  }
  bubbles=bubbles.filter(b=>b.depth>0.2);
  bubbles.forEach(b=>{ b.depth-=b.vy*dt; });
  if (bubbles.length>140) bubbles.splice(0,bubbles.length-140);
}
function updateDive(dt){
  const maxD=LINE_DEPTH[save.gear.line-1];
  // steering: pointer target wins, else A/D / arrows
  let steer=0;
  if (keys['a']||keys['arrowleft']) steer-=1;
  if (keys['d']||keys['arrowright']) steer+=1;
  if (pointerX!==null&&pointerActive){
    const dx=pointerX-lure.x;
    const target=clamp(dx*4.6,-330,330);
    lure.vx=lerp(lure.vx,target,Math.min(1,dt*9)); // responsive but not twitchy
  } else {
    lure.vx+=steer*1150*dt; lure.vx*=Math.pow(0.035,dt);
    lure.vx=clamp(lure.vx,-315,315);
  }
  lure.x=clamp(lure.x+lure.vx*dt,46,W-46);
  // sink control: hold = fast, S/Down = fast, W/Up = slow hover
  let sink=4.6;
  if (holding||keys['s']||keys['arrowdown']) sink=11.5;
  if (keys['w']||keys['arrowup']) sink=1.6;
  lure.sink=lerp(lure.sink,sink,Math.min(1,dt*3.2));
  lure.depth+=lure.sink*dt;
  if (lure.depth>=maxD){ lure.depth=maxD;
    if (currentZone!==-2){ prompt(`🧵 Line's end at ${maxD} m — hook something or reel up. Upgrade Line to go deeper!`);
      currentZone=-2; } }
  const z=zoneOf(lure.depth);
  if (z!==currentZone&&lure.depth<maxD){
    if (currentZone>=0){ depthBanner=2.4; sfx.zone();
      popup(W/2,120,`— ${ZONES[z].name} · ${Math.round(lure.depth)} m —`,'#bfeaff',26); }
    currentZone=z;
  }
  sonarTimer-=dt;
  if (lure.depth>55&&sonarTimer<=0){ sfx.sonar(); sonarTimer=2.6; }
  if (Math.random()<dt*7) bubbles.push({x:lure.x+(Math.random()-.5)*10,
    depth:lure.depth,r:1+Math.random()*2,vy:3});
  questEvent('depth',lure.depth);
  camDepth=lerp(camDepth,clamp(lure.depth,4,maxD),Math.min(1,dt*3.4));
  camT=Math.min(1,camT+dt*1.5);
  ensureFish(); updateFish(dt);
}
function updateReel(dt){
  const h=hooked, sp=h.species;
  h.phase+=dt; h.grace-=dt;
  // fish movement patterns on the track (0 bottom .. 1 top)
  h.targetTimer-=dt;
  const fight=(0.34+sp.fight*0.092)*(h.easy||1);
  if (h.targetTimer<=0){
    h.targetTimer={smooth:2.1,dart:1.15,erratic:.8,sinker:1.6,floater:1.7}[sp.move]*(0.75+Math.random()*.6);
    h.fishTarget=clamp(0.12+Math.random()*0.76+
      (sp.move==='sinker'?-0.22:sp.move==='floater'?0.22:0),0.05,0.95);
  }
  const speed={smooth:.27,dart:.58,erratic:.52,sinker:.33,floater:.29}[sp.move]*fight;
  const accel=clamp((h.fishTarget-h.fishPos)*4,-1,1)*speed*2.4;
  h.fishVel+=accel*dt; h.fishVel*=Math.pow(0.08,dt);
  if (sp.move==='erratic'&&Math.random()<dt*1.1) h.fishVel+=(Math.random()-.5)*0.65;
  h.fishPos=clamp(h.fishPos+h.fishVel*dt,0.03,0.97);
  if (h.fishPos<=0.031||h.fishPos>=0.969) h.fishVel*=-0.4;
  // green bar physics: hold = thrust up, release = gravity
  h.barVel+=(holding?2.25:-1.55)*dt;
  h.barVel*=Math.pow(0.018,dt); // strong damping: responsive, controllable, low overshoot
  h.barPos+=h.barVel*dt;
  const half=h.barSize/2;
  if (h.barPos<half){ h.barPos=half; h.barVel=Math.abs(h.barVel)*0.12; }
  if (h.barPos>1-half){ h.barPos=1-half; h.barVel=-Math.abs(h.barVel)*0.12; }
  const inside=Math.abs(h.fishPos-h.barPos)<=half;
  if (inside){ h.progress+=dt*(0.24-sp.fight*0.011);
    reelTick-=dt; if (reelTick<=0){ sfx.reel(40+h.progress*50); reelTick=.11; } }
  else { if (h.grace<=0) h.progress-=dt*(0.02+sp.fight*0.006);
    if (h.grace<=0) h.perfect=false; }
  h.progress=clamp(h.progress,0,1);
  h.tension=inside?38+h.progress*30:72+Math.sin(h.phase*9)*10;
  h.surge=inside?0.15:0.75;
  h.depth=Math.max(0.6,h.startDepth*(1-h.progress*0.94));
  if (lure){ lure.depth=h.depth; lure.x=lerp(lure.x,h.x,Math.min(1,dt*2)); }
  camDepth=lerp(camDepth,clamp(h.depth,4,140),Math.min(1,dt*2.6));
  camT=h.depth<3?Math.max(0,camT-dt*1.6):Math.min(1,camT+dt*1.5);
  creakTick-=dt;
  if (!inside&&creakTick<=0){ sfx.creak(70); creakTick=.4; addShake(.7); }
  ensureFish(); updateFish(dt);
  if (h.progress>=1) landFish();
  else if (h.progress<=0) loseFish(`💨 The ${sp.name} slipped away. Keep it in the green!`);
}
function update(dt){
  time+=dt; clockMin+=dt*1.15; // ~1 game-min per real second-ish
  castAnim=Math.max(0,castAnim-dt*2.2);
  shake=Math.max(0,shake-dt*26); flashRed=Math.max(0,flashRed-dt*2.4);
  depthBanner=Math.max(0,depthBanner-dt);
  dispCoins=lerp(dispCoins,save.coins,Math.min(1,dt*7));
  dispScore=lerp(dispScore,save.score,Math.min(1,dt*7));
  birdTimer-=dt;
  if (birdTimer<=0){ birdTimer=7+Math.random()*13;
    if (weather.id!=='rain'&&clockMin>6.5*60&&clockMin<18*60&&camT<0.4) sfx.bird(); }
  if (clockMin>=21*60&&(state==='idle'||state==='caught')){
    toast('🌙 Night falls — time to sleep.'); nextDay(); return; }
  if (state==='charging'){
    power+=powerDir*dt*105;
    if (power>=100){power=100;powerDir=-1;} if (power<=0){power=0;powerDir=1;}
    $('power-fill').style.width=power+'%';
    $('power-wrap').classList.toggle('sweet-active',power>=68&&power<=84);
  } else if (state==='casting'&&bobber){
    bobber.x+=bobber.vx*dt; bobber.y+=bobber.vy*dt; bobber.vy+=560*dt;
    if (bobber.y>=WATER_Y+14&&bobber.vy>0) landBobber();
  } else if (state==='diving'&&lure){
    updateDive(dt);
  } else if (state==='reel'&&hooked){
    updateReel(dt);
  } else if (state==='landing'&&landing){
    landing.t+=dt*1.15;
    if (Math.random()<.6) spray(lerp(landing.x,300,smooth(clamp(landing.t,0,1))),WATER_Y+12,2);
    if (landing.t>=1) finishCatch();
  }
  updateExperience(dt);
  refreshHud();
}

// ---------- Underwater rendering ----------
const depthY = d => H/2 + (d-camDepth)*PX_M;
function waterColorAt(depth){
  const z=zoneOf(depth), zn=ZONES[z];
  const t=clamp((depth-zn.min)/Math.max(1,(z<3?zn.max-zn.min:60)),0,1);
  return mixHex(zn.top,zn.deep,t);
}
function drawUnderwater(dt){
  // depth-graded water column
  const topD=camDepth-(H/2)/PX_M, botD=camDepth+(H/2)/PX_M;
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,waterColorAt(Math.max(0,topD)));
  g.addColorStop(.5,waterColorAt(camDepth));
  g.addColorStop(1,waterColorAt(botD));
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  // god rays near surface
  if (camDepth<42){
    const a=clamp(1-camDepth/42,0,1)*0.085;
    ctx.save(); ctx.globalCompositeOperation='lighter';
    for (let i=0;i<7;i++){
      const rx=140+i*165+Math.sin(time*.24+i*1.7)*36;
      const rg=ctx.createLinearGradient(rx,0,rx+120,H);
      rg.addColorStop(0,`rgba(255,246,200,${a})`); rg.addColorStop(1,'rgba(255,246,200,0)');
      ctx.fillStyle=rg; ctx.beginPath();
      ctx.moveTo(rx,-10); ctx.lineTo(rx+52,-10); ctx.lineTo(rx+190,H); ctx.lineTo(rx+40,H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // surface shimmer seen from below
  if (topD<3){
    const sy=depthY(0);
    ctx.fillStyle='rgba(230,250,255,.20)'; ctx.fillRect(0,Math.max(0,sy-26),W,26);
    ctx.strokeStyle='rgba(255,255,255,.55)'; ctx.lineWidth=2; ctx.beginPath();
    for (let x=0;x<=W;x+=26) ctx.lineTo(x,sy+Math.sin(x*.03+time*2.6)*3.4);
    ctx.stroke();
  }
  // parallax silhouettes: plants / rocks / coral by depth band
  const bandH=9, startBand=Math.floor(topD/bandH)-1, endBand=Math.ceil(botD/bandH)+1;
  for (let layer=0;layer<2;layer++){
    const par=layer===0?0.55:1, alpha=layer===0?0.22:0.46;
    for (let b=startBand;b<=endBand;b++){
      if (b<0) continue;
      const R=rng(b*131+layer*977+7);
      const baseDepth=b*bandH;
      const y=H/2+(baseDepth-camDepth*par-(1-par)*camDepth)*PX_M + (1-par)*0;
      const yy=depthY(baseDepth)+(1-par)*(camDepth*PX_M*0.0);
      const depthHere=baseDepth;
      const dark=clamp(depthHere/95,0,1);
      for (let i=0;i<4;i++){
        const x=R()*W, kind=R();
        ctx.save(); ctx.translate(x,yy+bandH*PX_M*0.5);
        if (kind<0.55){ // kelp / weed strands
          const hgt=(46+R()*86)*(layer?1:.75), sway=Math.sin(time*1.1+x*.02)*7;
          ctx.strokeStyle=layer?`rgba(${18+dark*10},${74-dark*44},${52-dark*30},${alpha})`
                               :`rgba(14,58,64,${alpha})`;
          ctx.lineWidth=layer?3.4:4.6; ctx.lineCap='round';
          for (let sLine=-1;sLine<=1;sLine++){
            ctx.beginPath(); ctx.moveTo(sLine*7,0);
            ctx.quadraticCurveTo(sLine*7+sway*.5,-hgt*.55,sLine*7+sway,-hgt);
            ctx.stroke(); }
          // kelp leaves
          ctx.fillStyle=`rgba(30,110,70,${alpha*.8})`;
          for (let lf=0;lf<4;lf++){ const ly=-hgt*(.3+lf*.18);
            ctx.beginPath(); ctx.ellipse(sway*(lf*.22)+ (lf%2?10:-10),ly,11,4.4,lf%2?.6:-.6,0,7); ctx.fill(); }
        } else if (kind<0.82){ // rock
          const rw=34+R()*62, rh=13+R()*22;
          ctx.fillStyle=`rgba(${34-dark*22},${46-dark*30},${52-dark*34},${alpha})`;
          ctx.beginPath(); ctx.ellipse(0,0,rw,rh,0,Math.PI,0); ctx.fill();
          ctx.fillStyle=`rgba(255,255,255,${alpha*.10})`;
          ctx.beginPath(); ctx.ellipse(-rw*.3,-rh*.55,rw*.42,rh*.34,-.3,Math.PI,0); ctx.fill();
        } else { // coral fan (deep zones glow slightly)
          const ch=30+R()*44;
          ctx.strokeStyle=depthHere>40?`rgba(255,130,170,${alpha*.75})`:`rgba(232,140,90,${alpha*.8})`;
          ctx.lineWidth=3; ctx.lineCap='round';
          for (let br=-2;br<=2;br++){ ctx.beginPath(); ctx.moveTo(0,0);
            ctx.quadraticCurveTo(br*9,-ch*.6,br*15,-ch); ctx.stroke(); }
        }
        ctx.restore();
      }
    }
  }
  // plankton
  plankton.forEach(p=>{ p.x+=Math.sin(time*.6+p.ph)*6*dt; p.y+=Math.cos(time*.5+p.ph)*4*dt;
    if (p.x<0)p.x=W; if (p.x>W)p.x=0; if (p.y<0)p.y=H; if (p.y>H)p.y=0;
    ctx.fillStyle=`rgba(220,245,255,${.08+.12*Math.abs(Math.sin(time+p.ph))})`;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.s,0,7); ctx.fill(); });
  // bubbles
  bubbles.forEach(b=>{ const y=depthY(b.depth); if (y<-10||y>H+10) return;
    ctx.strokeStyle='rgba(230,250,255,.65)'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.arc(b.x,y,b.r,0,7); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.arc(b.x-b.r*.35,y-b.r*.35,b.r*.3,0,7); ctx.fill(); });
  // fish schools (far layer first: smaller + fainter)
  for (const f of [...fishes].sort((a,b)=>a.layer-b.layer)){
    const y=depthY(f.depth); if (y<-70||y>H+70) continue;
    const dark=clamp(f.depth/110,0,.55);
    const sc=f.scale*f.layer;
    ctx.save();
    if (f.sp.glow){ ctx.shadowColor=f.sp.glow; ctx.shadowBlur=22; }
    drawFish(ctx,f.sp,f.x,y+Math.sin(f.ph)*3,sc,f.dir,time*1.6+f.ph,(1-dark*.55)*(.45+.55*f.layer));
    ctx.restore();
    if (f.curious>0.25&&state==='diving'){ // interest marker + bite telegraph ring
      if (f.biteT>0.05){
        const rr=34+Math.sin(time*14)*5;
        ctx.strokeStyle=`rgba(255,217,77,${.45+f.biteT})`; ctx.lineWidth=2.6;
        ctx.beginPath(); ctx.arc(f.x,y,rr,0,7); ctx.stroke();
      }
      ctx.fillStyle=`rgba(255,240,190,${f.curious})`;
      ctx.font=`900 ${f.biteT>0.18?22:16}px system-ui`; ctx.textAlign='center';
      ctx.fillText(f.biteT>0.18?'!':'?',f.x,y-30*sc-10-Math.abs(Math.sin(time*6))*4);
    }
  }
  // golden event fish: pulsing halo + sparkles
  for (const f of fishes){ if (!f.golden) continue; const y=depthY(f.depth);
    ctx.save(); const gr=ctx.createRadialGradient(f.x,y,4,f.x,y,86);
    gr.addColorStop(0,'rgba(255,217,77,.5)'); gr.addColorStop(1,'rgba(255,217,77,0)');
    ctx.fillStyle=gr; ctx.beginPath(); ctx.arc(f.x,y,86,0,7); ctx.fill();
    ctx.strokeStyle=`rgba(255,217,77,${.7+.3*Math.sin(time*7)})`; ctx.lineWidth=3;
    ctx.beginPath(); ctx.arc(f.x,y,52+Math.sin(time*7)*6,0,7); ctx.stroke();
    ctx.font='900 17px system-ui'; ctx.textAlign='center'; ctx.fillStyle='#ffd94d';
    ctx.fillText('✨ GOLDEN ×5',f.x,y-66); ctx.restore();
    if (Math.random()<dt*10) sparkleBurst(f.x+(Math.random()-.5)*70,y+(Math.random()-.5)*40,1,'255,217,77'); }
  // rare deep silhouette passing by
  if (shadowEnt){ const y=depthY(shadowEnt.depth);
    ctx.save(); ctx.globalAlpha=.34;
    drawFish(ctx,SPECIES.find(s=>s.id==='leviathan'),shadowEnt.x,y,2.6,shadowEnt.dir,time*1.1,.5);
    ctx.restore(); }
  // hooked fish struggling on the line
  if (state==='reel'&&hooked&&lure){
    const y=depthY(hooked.depth), x=lure.x+Math.sin(hooked.phase*7)*16;
    ctx.save();
    if (hooked.species.glow){ ctx.shadowColor=hooked.species.glow; ctx.shadowBlur=26; }
    ctx.strokeStyle='rgba(255,217,77,.55)'; ctx.lineWidth=2.4;
    ctx.beginPath(); ctx.arc(x,y,52+Math.sin(time*8)*5,0,7); ctx.stroke();
    ctx.translate(x,y); ctx.rotate(Math.sin(hooked.phase*6)*.35);
    drawFish(ctx,hooked.species,0,0,.68+hooked.weight/30,-1,time*2.4);
    ctx.restore();
    if (Math.random()<dt*9) bubbles.push({x:x+20,depth:hooked.depth,r:1.6,vy:3.4});
  }
  // line from surface to lure
  if (lure&&(state==='diving'||state==='reel')){
    const ly=depthY(lure.depth), sx=bobber?bobber.x:lure.x;
    ctx.strokeStyle='rgba(255,255,255,.75)'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(sx,depthY(0));
    ctx.quadraticCurveTo((sx+lure.x)/2+Math.sin(time*2)*8,(depthY(0)+ly)/2,lure.x,ly);
    ctx.stroke();
    // lamp glow in the deep
    if (lure.depth>34){
      const la=clamp((lure.depth-34)/50,0,1)*.5;
      const lg=ctx.createRadialGradient(lure.x,ly,4,lure.x,ly,190);
      lg.addColorStop(0,`rgba(255,240,190,${la})`); lg.addColorStop(1,'rgba(255,240,190,0)');
      ctx.fillStyle=lg; ctx.beginPath(); ctx.arc(lure.x,ly,190,0,7); ctx.fill();
    }
    // lure: spoon + skirt + hook
    ctx.save(); ctx.translate(lure.x,ly); ctx.rotate(clamp(lure.vx*.0012,-.5,.5)+Math.sin(time*5)*.14);
    const lg2=ctx.createLinearGradient(-6,-12,6,12);
    lg2.addColorStop(0,'#ffe98a'); lg2.addColorStop(.5,'#e8a33c'); lg2.addColorStop(1,'#9a6214');
    ctx.fillStyle=lg2; ctx.beginPath(); ctx.ellipse(0,0,6.5,13,.25,0,7); ctx.fill();
    ctx.fillStyle='#e8613c'; ctx.beginPath(); ctx.arc(0,-13,3.6,0,7); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.9)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(0,12); ctx.quadraticCurveTo(9,20,3,27);
    ctx.quadraticCurveTo(-2,31,-5,25); ctx.stroke();
    ctx.restore();
  }
  // depth ruler + zone label
  ctx.save();
  ctx.fillStyle='rgba(4,26,40,.45)'; ctx.fillRect(14,86,86,H-170);
  ctx.strokeStyle='rgba(255,255,255,.25)'; ctx.strokeRect(14,86,86,H-170);
  ctx.font='700 13px system-ui'; ctx.textAlign='left';
  for (let d=0;d<=140;d+=10){
    const y=depthY(d); if (y<92||y>H-92) continue;
    ctx.strokeStyle='rgba(255,255,255,.4)'; ctx.beginPath();
    ctx.moveTo(14,y); ctx.lineTo(30,y); ctx.stroke();
    ctx.fillStyle='rgba(230,248,255,.85)'; ctx.fillText(d+' m',36,y+4);
  }
  const maxD=LINE_DEPTH[save.gear.line-1], my=depthY(maxD);
  if (my>86&&my<H-84){ ctx.strokeStyle='#ffb35e'; ctx.setLineDash([6,5]);
    ctx.beginPath(); ctx.moveTo(14,my); ctx.lineTo(100,my); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle='#ffb35e'; ctx.fillText('line end',36,my-6); }
  if (lure){ const ly=clamp(depthY(lure.depth),92,H-92);
    ctx.fillStyle='#ffd94d'; ctx.beginPath();
    ctx.moveTo(100,ly); ctx.lineTo(112,ly-7); ctx.lineTo(112,ly+7); ctx.closePath(); ctx.fill();
    ctx.font='900 17px system-ui'; ctx.fillText(Math.round(lure.depth)+' m',20,76); }
  ctx.restore();
  if (depthBanner>0&&currentZone>=0){
    ctx.save(); ctx.globalAlpha=clamp(depthBanner,0,1);
    ctx.font='900 34px system-ui'; ctx.textAlign='center';
    ctx.lineWidth=7; ctx.strokeStyle='rgba(4,26,40,.8)'; ctx.fillStyle='#dff4ff';
    ctx.strokeText(ZONES[currentZone].name,W/2,110);
    ctx.fillText(ZONES[currentZone].name,W/2,110);
    ctx.font='600 16px system-ui'; ctx.fillStyle='rgba(220,242,255,.92)';
    ctx.fillText(ZONES[currentZone].hint,W/2,138); ctx.restore();
  }
  // vignette deepens with depth
  const vg=ctx.createRadialGradient(W/2,H/2,H*.36,W/2,H/2,H*.95);
  vg.addColorStop(0,'rgba(0,0,0,0)');
  vg.addColorStop(1,`rgba(0,4,12,${.3+clamp(camDepth/140,0,1)*.42})`);
  ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);
}
// Stardew-style vertical catch bar
function drawReelTrack(){
  if (state!=='reel'||!hooked) return;
  const h=hooked, tx=W-96, ty=104, th=H-208, tw=34;
  const yOf=v=>ty+th*(1-v);
  ctx.save();
  ctx.fillStyle='rgba(4,26,40,.62)';
  ctx.beginPath(); ctx.roundRect(tx-16,ty-44,tw+66,th+86,16); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.28)'; ctx.stroke();
  ctx.font='900 13px system-ui'; ctx.textAlign='center'; ctx.fillStyle='#dff4ff';
  ctx.fillText('CATCH',tx+tw/2+9,ty-24);
  // track
  const tg=ctx.createLinearGradient(0,ty,0,ty+th);
  tg.addColorStop(0,'#2b7fa8'); tg.addColorStop(1,'#0d3d5c');
  ctx.fillStyle=tg; ctx.beginPath(); ctx.roundRect(tx,ty,tw,th,10); ctx.fill();
  // green bar
  const bh=h.barSize*th, by=yOf(h.barPos)-bh/2;
  const inside=Math.abs(h.fishPos-h.barPos)<=h.barSize/2;
  const bg=ctx.createLinearGradient(0,by,0,by+bh);
  bg.addColorStop(0,inside?'#7dff9a':'#3fae5f'); bg.addColorStop(1,inside?'#2ecc71':'#237a42');
  ctx.fillStyle=bg; ctx.beginPath(); ctx.roundRect(tx+2,by,tw-4,bh,8); ctx.fill();
  if (inside){ ctx.strokeStyle='rgba(190,255,205,.9)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.roundRect(tx+2,by,tw-4,bh,8); ctx.stroke(); }
  // fish icon
  const fy=yOf(h.fishPos);
  ctx.save(); ctx.translate(tx+tw/2,fy);
  if (hooked.species.glow){ ctx.shadowColor=hooked.species.glow; ctx.shadowBlur=14; }
  drawFish(ctx,hooked.species,0,0,.52,1,time*2.2);
  ctx.restore();
  // progress meter
  const px=tx+tw+14;
  ctx.fillStyle='rgba(255,255,255,.16)';
  ctx.beginPath(); ctx.roundRect(px,ty,13,th,7); ctx.fill();
  const ph=h.progress*th;
  const pg=ctx.createLinearGradient(0,ty+th-ph,0,ty+th);
  pg.addColorStop(0,h.progress>.66?'#ffd94d':'#ffb35e'); pg.addColorStop(1,'#e8613c');
  ctx.fillStyle=pg; ctx.beginPath(); ctx.roundRect(px,ty+th-ph,13,ph,7); ctx.fill();
  ctx.fillStyle='#dff4ff'; ctx.font='900 12px system-ui';
  ctx.fillText(Math.round(h.progress*100)+'%',px+7,ty+th+22);
  if (h.perfect&&h.grace<=0){ ctx.fillStyle='#ffd94d';
    ctx.fillText('PERFECT',tx+tw/2+9,ty+th+38); }
  ctx.restore();
}

// ---------- Surface scene + composite ----------
function drawLineAndBobber(){
  if(!bobber) return;
  const tip=rodGeometry();
  ctx.strokeStyle='rgba(240,248,255,.85)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.moveTo(tip.tipX,tip.tipY);
  const mx=(tip.tipX+bobber.x)/2, my=Math.min(tip.tipY,bobber.y)-30;
  ctx.quadraticCurveTo(mx,my,bobber.x,bobber.y); ctx.stroke();
  ctx.save(); ctx.translate(bobber.x,bobber.y);
  ctx.fillStyle='#e8452c'; ctx.beginPath(); ctx.arc(0,0,9,Math.PI,0); ctx.fill();
  ctx.fillStyle='#f6f2e8'; ctx.beginPath(); ctx.arc(0,0,9,0,Math.PI); ctx.fill();
  ctx.strokeStyle='rgba(60,40,30,.6)'; ctx.lineWidth=1.4;
  ctx.beginPath(); ctx.arc(0,0,9,0,7); ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(-3,-4,2.6,0,7); ctx.fill();
  ctx.restore();
}
function drawSurface(dt){
  const p=palette();
  if (Math.round(clockMin/12)!==Number((bgKey.split('|')[1]||-1)) || !bgCanvas) buildStaticLayers();
  if (bgCanvas) ctx.drawImage(bgCanvas,0,0);
  clouds.forEach(cl=>{ cl.x+=cl.v*dt; if (cl.x>W+220)cl.x=-220; drawCloud(ctx,cl,p); });
  drawWater(dt,p);
  drawShadows(dt);
  drawReflection(p);
  if (save.location==='falls'){ // waterfall + mist
    ctx.save();
    const wg2=ctx.createLinearGradient(1010,120,1010,WATER_Y+16);
    wg2.addColorStop(0,'rgba(235,250,255,.9)'); wg2.addColorStop(1,'rgba(190,235,245,.55)');
    ctx.fillStyle=wg2; ctx.beginPath();
    ctx.moveTo(1018,132); ctx.lineTo(1078,132); ctx.lineTo(1096,WATER_Y+16); ctx.lineTo(1000,WATER_Y+16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.65)'; ctx.lineWidth=2.4;
    for (let i=0;i<6;i++){ const fx=1014+i*13+Math.sin(time*3+i)*2;
      ctx.beginPath(); ctx.moveTo(fx,140);
      ctx.quadraticCurveTo(fx+4,290,fx-3,WATER_Y+12); ctx.stroke(); }
    for (let i=0;i<5;i++){ const mx=1048+Math.sin(time*.8+i*2.1)*44, my=WATER_Y-6-i*13;
      const mg=ctx.createRadialGradient(mx,my,2,mx,my,66);
      mg.addColorStop(0,'rgba(255,255,255,.4)'); mg.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=mg; ctx.beginPath(); ctx.ellipse(mx,my,74,20,0,0,7); ctx.fill(); }
    if (Math.random()<dt*8) addRipple(1048+(Math.random()-.5)*90,WATER_Y+16,34,.4);
    ctx.restore(); }
  drawDock(ctx);
  if (state==='landing'&&landing){
    const t=landing.t, x=lerp(landing.x,332,smooth(t)),
          y=WATER_Y+16-Math.sin(t*Math.PI)*150+t*8;
    if (['epic','legendary'].includes(landing.species.rarity)||lastCatch?.golden){
      ctx.save(); ctx.translate(x,y); ctx.rotate(time*.7);
      for (let i=0;i<12;i++){ ctx.rotate(Math.PI/6);
        const rg=ctx.createLinearGradient(0,0,190,0);
        rg.addColorStop(0,'rgba(255,217,77,.4)'); rg.addColorStop(1,'rgba(255,217,77,0)');
        ctx.fillStyle=rg; ctx.beginPath(); ctx.moveTo(0,0);
        ctx.lineTo(190,-13); ctx.lineTo(190,13); ctx.closePath(); ctx.fill(); }
      ctx.restore(); }
    ctx.save(); ctx.translate(x,y); ctx.rotate(lerp(-.7,.55,t));
    if (landing.species.glow){ ctx.shadowColor=landing.species.glow; ctx.shadowBlur=24; }
    drawFish(ctx,landing.species,0,0,.95+landing.weight/24,-1,time*2.2); ctx.restore();
  }
  drawAngler(ctx);
  if (state==='charging'){ // dotted cast preview + power arc at rod tip
    const tip=rodGeometry(), tx=560+(power/100)*600;
    ctx.save();
    for(let i=1;i<=16;i++){ const t=i*0.085;
      const x=372+((tx-372)/1.05)*t, y=(WATER_Y-150)+(-330-power*1.15)*t+280*t*t;
      if (y>WATER_Y+12) break;
      ctx.fillStyle=`rgba(255,170,60,${.95-t*.4})`;
      ctx.beginPath(); ctx.arc(x,y,4.6-t*2,0,7); ctx.fill();
      ctx.strokeStyle='rgba(120,60,10,.55)'; ctx.lineWidth=1; ctx.stroke(); }
    ctx.strokeStyle=power>=68&&power<=84?'rgba(110,255,170,.95)':'rgba(255,220,150,.8)';
    ctx.lineWidth=4; ctx.lineCap='round'; ctx.beginPath();
    ctx.arc(tip.tipX,tip.tipY,21,-Math.PI*.8,-Math.PI*.8+(power/100)*Math.PI*1.45); ctx.stroke();
    ctx.restore();
  }
  if (bobber&&(state==='casting'||state==='diving')) drawLineAndBobber();
  ripples=ripples.filter(r=>r.r<r.maxR);
  ripples.forEach(r=>{ r.r+=46*dt;
    ctx.strokeStyle=`rgba(255,255,255,${r.a*(1-r.r/r.maxR)})`; ctx.lineWidth=2;
    ctx.beginPath(); ctx.ellipse(r.x,r.y,r.r,r.r*.24,0,0,7); ctx.stroke(); });
  if (weather.id==='rain'){
    ctx.strokeStyle='rgba(220,240,250,.5)'; ctx.lineWidth=1.5; ctx.beginPath();
    rainDrops.forEach(d=>{ d.y+=d.v*dt; d.x-=95*dt;
      if (d.y>WATER_Y+30){ if (Math.random()<.06) addRipple(d.x,WATER_Y+16,20,.3);
        d.y=-20; d.x=Math.random()*(W+220); }
      ctx.moveTo(d.x,d.y); ctx.lineTo(d.x-5,d.y+16); });
    ctx.stroke();
  }
  const dusk=p.hour>17.2||p.hour<6.8;
  ambientMotes.forEach(m=>{ m.x+=Math.sin(time*.7+m.ph)*9*dt+4*dt; m.y+=Math.cos(time*.9+m.ph)*7*dt;
    if (m.x>W+10)m.x=-10; m.y=clamp(m.y,120,WATER_Y+30);
    const tw=.35+.65*Math.abs(Math.sin(time*2.2+m.ph*3));
    ctx.fillStyle=dusk?`rgba(255,236,160,${.75*tw})`:`rgba(255,250,225,${.34*tw})`;
    ctx.beginPath(); ctx.arc(m.x,m.y,m.s*(dusk?1.15:.8),0,7); ctx.fill(); });
  ctx.fillStyle=p.grade; ctx.fillRect(0,0,W,H);
  const vg=ctx.createRadialGradient(W/2,H/2,H*.42,W/2,H/2,H*.95);
  vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(8,20,30,.34)');
  ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);
}
function drawParticlesPopups(dt){
  particles=particles.filter(pt=>pt.life>0);
  particles.forEach(pt=>{ pt.life-=dt; pt.x+=pt.vx*dt; pt.y+=pt.vy*dt;
    pt.vy+=(pt.kind==='drop'?640:pt.kind==='coin'?-60:190)*dt;
    if (pt.kind==='coin'){ pt.x+=(150-pt.x)*dt*2.6; pt.y+=(34-pt.y)*dt*2.6; } pt.vx*=(1-dt*.7);
    const a=clamp(pt.life/pt.maxLife,0,1);
    if (pt.kind==='spark'){ ctx.fillStyle=`rgba(${pt.color},${a})`;
      ctx.save(); ctx.translate(pt.x,pt.y); ctx.rotate(time*6+pt.x);
      ctx.fillRect(-pt.r,-pt.r*.32,pt.r*2,pt.r*.64); ctx.fillRect(-pt.r*.32,-pt.r,pt.r*.64,pt.r*2);
      ctx.restore(); }
    else if (pt.kind==='coin'){ ctx.fillStyle=`rgba(255,205,60,${a})`;
      ctx.beginPath(); ctx.arc(pt.x,pt.y,pt.r,0,7); ctx.fill();
      ctx.strokeStyle=`rgba(160,105,10,${a})`; ctx.lineWidth=1.4; ctx.stroke(); }
    else { ctx.fillStyle=`rgba(${pt.color},${.92*a})`;
      ctx.beginPath(); ctx.ellipse(pt.x,pt.y,pt.r*.75,pt.r*1.25,pt.vx*.001,0,7); ctx.fill(); } });
  popups=popups.filter(pp=>pp.life>0);
  popups.forEach(pp=>{ pp.life-=dt; pp.y+=pp.vy*dt; pp.vy*=(1-dt*1.6);
    const a=clamp(pp.life/.7,0,1), sc=REDUCED_MOTION?1:Math.max(.01,easeOutBack(clamp((1.5-pp.life)/.28,0,1)));
    ctx.save(); ctx.translate(pp.x,pp.y); ctx.scale(sc,sc);
    ctx.font=`900 ${pp.size}px system-ui`; ctx.textAlign='center';
    ctx.lineWidth=5; ctx.strokeStyle=`rgba(10,35,48,${.75*a})`;
    ctx.fillStyle=pp.color; ctx.globalAlpha=a;
    ctx.strokeText(pp.text,0,0); ctx.fillText(pp.text,0,0); ctx.restore(); });
}
function drawScene(dt){
  ctx.save();
  if (shake>.15&&!REDUCED_MOTION){ const tr=shake/14, amp=tr*tr*14; ctx.translate((Math.random()-.5)*amp,(Math.random()-.5)*amp*.7); }
  if (camT<1){ ctx.save(); ctx.translate(0,-smooth(camT)*H*0.92);
    drawSurface(dt); ctx.restore(); }
  if (camT>0){ ctx.save(); ctx.translate(0,(1-smooth(camT))*H*0.92);
    drawUnderwater(dt); ctx.restore(); }
  drawParticlesPopups(dt);
  drawReelTrack();
  ctx.restore();
  if (flashRed>.01){ const fg=ctx.createRadialGradient(W/2,H/2,H*.3,W/2,H/2,H*.9);
    fg.addColorStop(0,'rgba(220,40,30,0)'); fg.addColorStop(1,`rgba(220,40,30,${.42*flashRed})`);
    ctx.fillStyle=fg; ctx.fillRect(0,0,W,H); }
  if (dt>0&&!REDUCED_MOTION){ ctx.fillStyle='rgba(255,255,255,.022)';
    for (let i=0;i<60;i++) ctx.fillRect(Math.random()*W,Math.random()*H,1.4,1.4); }
}
let lastTs=0;
function frame(ts){
  let dt=Math.min(.05,(ts-lastTs)/1000||.016); lastTs=ts;
  if (slowmo>0){ slowmo-=dt; dt*=.22; }
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle='#0b2531'; ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(viewScale,0,0,viewScale,viewOX,viewOY);
  if (!paused&&!overlayOpen&&!document.hidden) update(dt);
  drawScene(paused||overlayOpen?0:dt);
  requestAnimationFrame(frame);
}

// ---------- Overlays ----------
function openOverlay(id){ $(id).classList.remove('hidden'); overlayOpen=true; }
function closeOverlay(id){ $(id).classList.add('hidden');
  overlayOpen=['catch-card','shop','collection','help','pause','quests'].some(o=>!$(o).classList.contains('hidden')); }
document.querySelectorAll('[data-close]').forEach(b=>
  b.addEventListener('click',()=>{ ensureAudio(); sfx.click(); closeOverlay(b.dataset.close); }));
$('catch-ok').addEventListener('click',()=>{ sfx.click(); closeOverlay('catch-card');
  if (state==='caught') state='idle'; });
function priceOf(item){ return item.id==='snack'?item.base:
  Math.round(item.base*Math.pow(1.8,save.gear[item.id]-1)); }
function renderShop(){
  $('shop-coins').textContent=save.coins;
  $('shop-items').innerHTML=SHOP.map(item=>{
    const lv=item.id==='snack'?0:save.gear[item.id];
    const maxed=item.id!=='snack'&&lv>=item.max, price=priceOf(item);
    const pips=item.id==='snack'?'':`<div class="pips">${'●'.repeat(lv)}${'○'.repeat(item.max-lv)}</div>`;
    const now=item.id==='snack'?'':`<div class="desc now">Now: ${item.desc(lv).replace(/^Lv \d+: /,'')}</div>`;
    return `<div class="shop-item"><div class="ic">${item.icon}</div>
      <div class="info"><div class="name">${item.name}${item.id==='snack'?'':` · Lv ${lv}`}</div>
      ${now}<div class="desc">${maxed?'Fully upgraded.':item.desc(Math.min(item.max,lv+1))}</div>${pips}</div>
      <button class="buy-btn" data-buy="${item.id}" ${maxed||save.coins<price?'disabled':''}>
      ${maxed?'MAX':`🪙 ${price}`}</button></div>`; }).join('');
  document.querySelectorAll('[data-buy]').forEach(b=>b.addEventListener('click',()=>{
    const item=SHOP.find(s=>s.id===b.dataset.buy), price=priceOf(item);
    if (save.coins<price) return;
    save.coins-=price; sfx.coin();
    if (item.id==='snack'){ save.energy=Math.min(100,save.energy+40); toast('🍙 +40 energy. Back to it!'); }
    else { save.gear[item.id]++;
      toast(`${item.icon} ${item.name} Lv ${save.gear[item.id]} — ${item.desc(save.gear[item.id]).replace(/^Lv \d+: /,'')}`); }
    coachAdvance(6); renderShop(); refreshHud(); persist(); }));
}
function renderCollection(){
  const found=SPECIES.filter(sp=>save.collection[sp.id]?.count>0).length;
  $('collection-sub').textContent=`${found} / ${SPECIES.length} species · ${save.totalCaught} caught · ${save.totalSold} sold · score ${save.score} · best streak ×${save.bestStreak||0}`;
  $('collection-grid').innerHTML=SPECIES.map(sp=>{
    const rec=save.collection[sp.id];
    if (!rec||!rec.count) return `<div class="species locked">
      <div class="rar" style="color:${RARITY[sp.rarity].color}">${RARITY[sp.rarity].label}</div>
      <div class="name">？？？</div><div class="meta">${ZONES[sp.zone].name} · ${ZONES[sp.zone].min}${sp.zone<3?'–'+ZONES[sp.zone].max:'+'} m<br>${sp.junk?'Hook it on purpose.':'Dive there and look.'}</div></div>`;
    return `<div class="species" style="--rarity:${RARITY[sp.rarity].color}">
      <div class="rar" style="color:${RARITY[sp.rarity].color}">${RARITY[sp.rarity].label} · ${ZONES[sp.zone].name}</div>
      <div class="name">${sp.name}</div>
      <div class="meta">Caught ×${rec.count}<br>Best ${rec.best.toFixed(2)} kg</div></div>`; }).join('');
}

// ---------- Input ----------
function pressDown(){
  ensureAudio();
  if (paused||overlayOpen) return;
  holding=true; bufferPressAt=time;
  if (state==='idle'||state==='caught') startCharge();
}
function pressUp(){ holding=false; if (state==='charging') releaseCast(); }
const actionBtn=$('action-btn');
actionBtn.addEventListener('pointerdown',e=>{ e.preventDefault();
  ensureAudio();
  if (state==='diving'){ hookAttempt(); return; }
  pressDown(); });
canvas.addEventListener('pointerdown',e=>{ e.preventDefault();
  pointerActive=true; setPointer(e); pressDown(); });
canvas.addEventListener('pointermove',e=>{ setPointer(e);
  if (e.pointerType==='mouse') pointerActive=true; });
window.addEventListener('pointerup',()=>{ pressUp(); });
window.addEventListener('pointercancel',()=>{ pressUp(); pointerActive=false; });
function setPointer(e){
  const r=canvas.getBoundingClientRect();
  pointerX=clamp((e.clientX-r.left)/r.width*W,0,W);
}
document.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
window.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase(); keys[k]=true;
  if (e.code==='Space'){ e.preventDefault(); if(!e.repeat)pressDown(); }
  else if (k==='e'||k==='enter'){ if (state==='diving') hookAttempt(); }
  else if (k==='s'&&state!=='diving'){ renderShop(); openOverlay('shop'); }
  else if (k==='c'){ renderCollection(); openOverlay('collection'); }
  else if (k==='p') togglePause();
  else if (k==='m') toggleMute();
  else if (k==='escape') ['shop','collection','help','quests'].forEach(closeOverlay);
  if (['arrowleft','arrowright','arrowup','arrowdown'].includes(k)) e.preventDefault();
});
window.addEventListener('keyup',e=>{ keys[e.key.toLowerCase()]=false;
  if(e.code==='Space')pressUp(); });
function togglePause(){ paused=!paused;
  $('pause').classList.toggle('hidden',!paused); overlayOpen=paused;
  $('btn-pause').textContent=paused?'▶':'⏸'; }
function toggleMute(){ save.muted=!save.muted;
  if (masterGain) masterGain.gain.value=save.muted?0:0.9;
  refreshHud(); persist(); }
$('btn-pause').addEventListener('click',()=>{ensureAudio();sfx.click();togglePause();});
$('btn-resume').addEventListener('click',togglePause);
$('btn-restart-day').addEventListener('click',()=>{togglePause();nextDay();});
$('btn-sound').addEventListener('click',()=>{ensureAudio();toggleMute();});
$('btn-quests').addEventListener('click',()=>{ensureAudio();sfx.click();renderQuests();openOverlay('quests');});
$('btn-travel').addEventListener('click',()=>{ensureAudio();travel();});
$('btn-music').addEventListener('click',()=>{ensureAudio();save.musicOn=!save.musicOn;refreshHud();persist();
  toast(save.musicOn?'🎵 Music on':'🔕 Music off');});
$('btn-shop').addEventListener('click',()=>{ensureAudio();sfx.click();renderShop();openOverlay('shop');});
$('btn-collection').addEventListener('click',()=>{ensureAudio();sfx.click();renderCollection();openOverlay('collection');});
$('btn-help').addEventListener('click',()=>{ensureAudio();sfx.click();openOverlay('help');});
$('btn-cooler').addEventListener('click',()=>{ensureAudio();sellCooler();});
$('btn-reset').addEventListener('click',()=>{ save=freshSave(); clockMin=8*60;
  weather=WEATHERS[0]; state='idle'; bobber=null; lure=null; hooked=null; landing=null;
  camT=0; camDepth=0; bgKey=''; dispCoins=save.coins; dispScore=save.score;
  initExperience(true); closeOverlay('help'); setAction('Hold to cast'); refreshHud(); persist();
  toast('Save reset. A fresh lake awaits.'); });


// ---------- Experience layer: quests, events, combo, coach ----------
let bannerTimer=0, goldenTimer=38+Math.random()*40, shadowEnt=null, shadowTimer=26,
    weatherTimer=95, goldenHourAnnouncedDay=0, musicTimer=0, noteIdx=0, cricketTimer=3,
    trackerSig='', objectiveSig='';
const comboMult=()=>Math.min(5,1+save.streak);
const isGoldenHour=()=>clockMin>=17*60&&clockMin<19*60;
function banner(title,sub=''){ const b=$('banner');
  $('banner-title').textContent=title; $('banner-sub').textContent=sub;
  b.classList.remove('hidden'); b.style.animation='none'; void b.offsetWidth; b.style.animation='';
  clearTimeout(bannerTimer); bannerTimer=setTimeout(()=>b.classList.add('hidden'),3300); }
function levelUnlockText(lv){
  if (lv===3) return '🗺️ Misty Falls unlocked — tap the map to travel!';
  if (lv===2) return 'Deeper quests on the board. Line Lv2 reaches Kelp Forest.';
  if (lv===5) return 'The Deep is calling — upgrade your Line.';
  return '+30 energy. New quests await 📜'; }
const QUEST_TYPES=['catch','species','depth','coins','perfect','sell','streak'];
function makeQuest(exclude=[]){
  const avail=QUEST_TYPES.filter(t=>!exclude.includes(t));
  const type=avail[Math.floor(Math.random()*avail.length)];
  const lv=save.level; let q={id:++save.questSeq,type,prog:0,done:false};
  if (type==='catch'){ q.target=[3,5,8][Math.min(2,lv-1)]||5; q.label=`Catch ${q.target} fish`; q.reward=45+q.target*12; }
  else if (type==='species'){ const pool=SPECIES.filter(s=>!s.junk&&s.zone<=Math.min(3,save.gear.line));
    const sp=pool[Math.floor(Math.random()*pool.length)];
    q.target=1; q.speciesId=sp.id; q.label=`Catch a ${sp.name} (${ZONES[sp.zone].name})`;
    q.reward=60+RARITY[sp.rarity].mult*35; }
  else if (type==='depth'){ const opts=[15,25,40,60,80].filter(d=>d<=LINE_DEPTH[save.gear.line-1]);
    q.target=opts[Math.floor(Math.random()*opts.length)]||15;
    q.label=`Dive to ${q.target} m`; q.reward=40+q.target; }
  else if (type==='coins'){ q.target=[80,150,300][Math.min(2,lv-1)]||150;
    q.label=`Earn 🪙${q.target} selling fish`; q.reward=Math.round(q.target*.45); }
  else if (type==='perfect'){ q.target=lv>=3?2:1;
    q.label=`Land ${q.target} PERFECT catch${q.target>1?'es':''}`; q.reward=90*q.target; }
  else if (type==='sell'){ q.target=3+Math.min(4,lv); q.label=`Sell ${q.target} fish at the dock`; q.reward=35+q.target*9; }
  else { q.target=3; q.label='Reach a ×3 combo streak'; q.reward=110; }
  q.xp=Math.round(q.reward*.5); return q; }
function ensureQuests(){ if (!Array.isArray(save.quests)) save.quests=[];
  while (save.quests.length<3)
    save.quests.push(makeQuest(save.quests.map(q=>q.type))); }
function questEvent(type,amt=1,ctx={}){ if (!amt&&type!=='depth') return;
  let changed=false;
  for (const q of save.quests){ if (q.done) continue;
    let hit=false;
    if (q.type===type){ if (type==='species'){ hit=ctx.id===q.speciesId; if (hit) q.prog=q.target; }
      else if (type==='depth'||type==='streak'){ if (amt>q.prog){ q.prog=Math.min(q.target,Math.floor(amt)); hit=true; } }
      else { q.prog=Math.min(q.target,q.prog+amt); hit=true; } }
    if (hit){ changed=true;
      if (q.prog>=q.target&&!q.done){ q.done=true; sfx.level();
        banner('📜 QUEST COMPLETE!',`${q.label} — claim 🪙${q.reward} on the board`); } } }
  if (changed){ persist(); trackerSig=''; } }
function claimQuest(id){ const i=save.quests.findIndex(q=>q.id===id);
  if (i<0||!save.quests[i].done) return false;
  const q=save.quests[i]; save.coins+=q.reward; gainXp(q.xp); sfx.sell();
  popup(W/2,180,`📜 +🪙${q.reward} quest reward!`,'#ffd94d',27);
  save.quests.splice(i,1); ensureQuests(); persist(); trackerSig='';
  renderQuests(); refreshHud(); return true; }
function rollDailyBounty(){ const R=rng(save.day*7919+13);
  const pool=SPECIES.filter(s=>!s.junk&&s.zone<=Math.min(2,save.gear.line));
  const sp=pool[Math.floor(R()*pool.length)];
  save.daily={day:save.day,speciesId:sp.id,done:false,
    reward:110+RARITY[sp.rarity].mult*45}; trackerSig=''; }
function checkDailyBounty(sp){ const d=save.daily;
  if (d&&!d.done&&d.day===save.day&&sp.id===d.speciesId){ d.done=true;
    save.coins+=d.reward; sfx.level();
    banner('🎯 DAILY BOUNTY!',`${sp.name} caught — +🪙${d.reward}`); persist(); trackerSig=''; } }
function checkMilestones(){ const found=SPECIES.filter(s=>save.collection[s.id]?.count>0).length;
  for (const m of [5,10,15,20,25]) if (found>=m&&!save.milestones[m]){
    save.milestones[m]=true; const reward=m*22; save.coins+=reward; gainXp(m*4);
    banner(`📖 ${m} SPECIES!`,`Collection milestone — +🪙${reward}`); } }
function coinFountain(n){ const count=clamp(Math.round(n/14),4,22);
  for (let i=0;i<count;i++) spawn({kind:'coin',x:W/2+(Math.random()-.5)*130,y:250,
    vx:(Math.random()-.5)*260,vy:-160-Math.random()*160,r:5+Math.random()*4,
    life:1.15+Math.random()*.5,maxLife:1.5,color:'255,205,60'}); }
function coachAdvance(step){ if (save.coach<step){ save.coach=step; objectiveSig=''; persist(); } }
const COACH=['🎯 Hold the button to cast — release in the green!',
  '🎯 Steer the lure with mouse / A·D — deeper = rarer fish',
  '🎯 A fish is close? Press Hook — or let it bite!',
  '🎯 Hold to raise the green bar — keep the fish inside!',
  '🎯 Sell your cooler (🧺) to earn coins',
  '🎯 Buy an upgrade in the shop 🛒 — Line lets you dive deeper',
  ''];
function updateObjective(){ let text=COACH[Math.min(save.coach,6)];
  if (!text){ const d=save.daily, sp=d&&SPECIES.find(s=>s.id===d.speciesId);
    const open=save.quests.find(q=>!q.done);
    text=d&&!d.done&&sp?`🎯 Daily bounty: catch a ${sp.name} (+🪙${d.reward})`
      :open?`📜 ${open.label} (${open.prog}/${open.target})`
      :'🎣 Free fishing — chase the combo!'; }
  if (text!==objectiveSig){ objectiveSig=text; $('objective').textContent=text; } }
function questItemHtml(q,board){ const pct=clamp(q.prog/q.target*100,0,100);
  return `<div class="${board?'quest-item':'qt-item'}${q.done?' done':''}">
    <div class="${board?'q-label':''}">${q.done?'✅':'📜'} ${q.label}</div>
    <div class="${board?'q-meta':''}">${q.prog}/${q.target} · reward 🪙${q.reward} + ${q.xp} XP</div>
    <div class="qt-bar"><i style="width:${pct}%"></i></div>
    ${q.done?`<button class="qt-claim" data-claim="${q.id}">CLAIM 🪙${q.reward}</button>`:''}</div>`; }
function bindClaimButtons(scope){ scope.querySelectorAll('[data-claim]').forEach(b=>
  b.addEventListener('click',()=>{ ensureAudio(); claimQuest(+b.dataset.claim); })); }
function renderTracker(){ const d=save.daily, sp=d&&SPECIES.find(s=>s.id===d.speciesId);
  const sig=JSON.stringify([save.quests,d,save.location]);
  if (sig===trackerSig) return; trackerSig=sig;
  $('quest-tracker').innerHTML='<h3>📜 QUESTS</h3>'+
    (sp?`<div class="qt-item qt-daily">${d.done?'✅':'🎯'} Daily: ${sp.name} (+🪙${d.reward})</div>`:'')+
    save.quests.map(q=>questItemHtml(q,false)).join('');
  bindClaimButtons($('quest-tracker')); }
function renderQuests(){ const d=save.daily, sp=d&&SPECIES.find(s=>s.id===d.speciesId);
  $('quests-sub').textContent=sp?`🎯 Daily bounty: catch a ${sp.name} for +🪙${d.reward}${d.done?' — done! ✅':''}`:'';
  $('quest-list').innerHTML=save.quests.map(q=>questItemHtml(q,true)).join('');
  bindClaimButtons($('quest-list')); }
function travel(){ if (save.level<3){ toast('🗺️ Misty Falls unlocks at Level 3 — keep fishing!'); sfx.junk(); return; }
  if (state!=='idle'&&state!=='caught'){ toast('Finish this cast first!'); return; }
  save.location=save.location==='falls'?'ember':'falls'; bgKey=''; fishes=[];
  banner(save.location==='falls'?'🌊 MISTY FALLS':'🎣 EMBER LAKE',
    save.location==='falls'?'Trout, koi and bass run thick under the falls.':'Home water. The abyss remembers you.');
  sfx.zone(); persist(); trackerSig=''; refreshHud(); }
function spawnGoldenFish(){ if (state!=='diving'||!lure) return null;
  if (fishes.some(f=>f.golden)) return null;
  const f=spawnFish(clamp(lure.depth+(Math.random()-.5)*8,2,LINE_DEPTH[save.gear.line-1]));
  f.golden=true; f.scale*=1.25; f.layer=1; f.expiresAt=time+22;
  f.x=clamp(lure.x+(Math.random()<.5?-1:1)*(220+Math.random()*160),70,W-70);
  fishes.push(f);
  banner('✨ A GOLDEN FISH!','Catch it in 22 seconds — worth ×5!');
  sfx.level(); return f; }
function updateExperience(dt){
  // golden fish event
  goldenTimer-=dt;
  if (goldenTimer<=0){ goldenTimer=55+Math.random()*55;
    if (state==='diving') spawnGoldenFish(); }
  const gf=fishes.find(f=>f.golden);
  if (gf&&time>gf.expiresAt){ fishes=fishes.filter(f=>f!==gf);
    toast('✨ The golden fish slipped away…'); }
  // rare silhouette
  shadowTimer-=dt;
  if (shadowTimer<=0){ shadowTimer=40+Math.random()*45;
    if (state==='diving'&&lure&&lure.depth>26&&!shadowEnt){
      shadowEnt={x:Math.random()<.5?-160:W+160,depth:lure.depth+9+Math.random()*8,
        dir:0}; shadowEnt.dir=shadowEnt.x<0?1:-1;
      toast('👁️ Something huge is passing in the deep…'); } }
  if (shadowEnt){ shadowEnt.x+=shadowEnt.dir*62*dt;
    if (shadowEnt.x<-220||shadowEnt.x>W+220) shadowEnt=null; }
  // weather shifts mid-day
  weatherTimer-=dt;
  if (weatherTimer<=0){ weatherTimer=100+Math.random()*70;
    const next=WEATHERS[Math.floor(Math.random()*3)];
    if (next.id!==weather.id){ weather=next; bgKey='';
      toast(`${weather.label} rolls in — bite rate ${weather.bite>1?'up':'normal'}.`); } }
  // golden hour window
  if (isGoldenHour()&&goldenHourAnnouncedDay!==save.day){
    goldenHourAnnouncedDay=save.day;
    banner('🌇 GOLDEN HOUR','All catches worth ×1.5 until 19:00!'); }
  // procedural music: gentle pentatonic plucks
  musicTimer-=dt;
  if (musicTimer<=0){ musicTimer=.46;
    if (audioCtx&&save.musicOn&&!save.muted&&Math.random()<.78){
      const scale=[261.6,293.7,329.6,392,440,523.3,587.3,659.3];
      noteIdx=clamp(noteIdx+[-2,-1,-1,0,1,1,2][Math.floor(Math.random()*7)],0,scale.length-1);
      tone(scale[noteIdx],.85,'triangle',.028);
      if (Math.random()<.16) tone(scale[noteIdx]/2,1.6,'sine',.03); } }
  // crickets at dusk
  cricketTimer-=dt;
  if (cricketTimer<=0){ cricketTimer=2.5+Math.random()*4;
    if (audioCtx&&!save.muted&&(clockMin>17.5*60||clockMin<6.5*60)&&camT<0.4)
      for (let i=0;i<3;i++) tone(4200,.05,'sine',.012,i*.09); }
}
function initExperience(fresh=false){
  save.quests=Array.isArray(save.quests)?save.quests:[];
  save.milestones=save.milestones||{}; save.location=save.location||'ember';
  save.coach=save.coach||0; if (save.musicOn===undefined) save.musicOn=true;
  ensureQuests();
  if (!save.daily||save.daily.day!==save.day||fresh) rollDailyBounty();
  trackerSig=''; objectiveSig='';
}

// ---------- Boot ----------
weather=WEATHERS[Math.floor(Math.random()*WEATHERS.length)];
initExperience();
resize(); refreshHud();
setAction('Hold to cast');
prompt('Hold to cast — then steer the lure down. Deeper = rarer!');
requestAnimationFrame(frame);

// Test hooks (headless validation; harmless in browser)
globalThis.__emberTest={ get state(){return state;}, get save(){return save;},
  get lure(){return lure;}, get hooked(){return hooked;}, get fishes(){return fishes;},
  set holding(v){holding=v;}, get holding(){return holding;},
  set power(v){power=v;}, SPECIES, ZONES, SHOP, LINE_DEPTH, COOLER_CAP,
  rodBarSize, lureRadius, baitSpeed, speciesForDepth, zoneOf, priceOf,
  startCharge, releaseCast, hookAttempt, startReel, sellCooler, update,
  questEvent, claimQuest, spawnGoldenFish, comboMult, travel, banner,
  get goldenFish(){return fishes.find(f=>f.golden)||null;},
  setClock(m){clockMin=m;} };

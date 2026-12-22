'use strict';
const $=id=>document.getElementById(id), A=Astronomy, M=SkyMath, V=SkyVisual, P=SkyIllumination, D=Math.PI/180;
const canvas=$('sky'),ctx=canvas.getContext('2d',{alpha:true});
const galaxyRenderer=SkyGalaxy.create(()=>{invalidateSky();});
const moonMap=new Image(),sunMap=new Image(),jupiterMap=new Image(),saturnMap=new Image();
let moonSprite=null,moonSpritePhase=-1,sunSprite=null,jupiterSprite=null,saturnSprite=null;
const skyTextures={Moon:moonMap,Sun:sunMap,Jupiter:jupiterMap,Saturn:saturnMap};
const failedSkyTextures=new Set();
function loadSkyTexture(id){
 const image=skyTextures[id];if(!image||chartPaused||image.hasAttribute('src')||failedSkyTextures.has(id))return;
 image.onload=()=>{if(skyTextures[id]===image&&!chartPaused)invalidateSky();};
 image.onerror=()=>{failedSkyTextures.add(id);image.onload=image.onerror=null;image.removeAttribute('src');};
 image.src='textures/'+id.toLowerCase()+'.jpg';
}
function releaseSkyTextures(){
 for(const image of Object.values(skyTextures)){image.onload=image.onerror=null;image.removeAttribute('src');SkyMoonSurface.release(image);}
 for(const sprite of [moonSprite,sunSprite,jupiterSprite,saturnSprite])if(sprite)sprite.width=sprite.height=0;
 moonSprite=sunSprite=jupiterSprite=saturnSprite=null;moonSpritePhase=-1;
}
const planetSurfaces={
 Mercury:{name:'水星',title:'水星地表',file:'textures/mercury.jpg',caption:'水星地表纹理 · 静态浏览示意'},
 Venus:{name:'金星',title:'金星云层',file:'textures/venus.jpg',caption:'金星云层纹理 · 并非云层下的地表'},
 Mars:{name:'火星',title:'火星地表',file:'textures/mars.jpg',caption:'火星地表纹理 · 静态浏览示意'},
 Uranus:{name:'天王星',title:'天王星大气',file:'textures/uranus.jpg',caption:'天王星大气纹理 · 静态浏览示意'},
 Neptune:{name:'海王星',title:'海王星大气',file:'textures/neptune.jpg',caption:'海王星大气纹理 · 静态浏览示意'}
};
const planetSprites=new Map();let pendingPlanetImage=null,chartPaused=false;
function planetSprite(s,physicalPixels=64){
 if(typeof s==='string')s={id:s,phaseAngle:0};
 const info=planetSurfaces[s.id];if(!info)return null;
 let entry=planetSprites.get(s.id);if(!entry){entry={canvas:null,raw:null,key:null,failed:false,size:0};planetSprites.set(s.id,entry);}
 const size=P.resolution(physicalPixels);
 if(!entry.failed&&!pendingPlanetImage&&!chartPaused&&(!entry.raw||entry.size<size)){
  const image=new Image();pendingPlanetImage=image;
  function finish(){SkyMoonSurface.release(image);image.onload=image.onerror=null;image.src='';if(pendingPlanetImage===image)pendingPlanetImage=null;invalidateSky();}
  image.onload=()=>{if(pendingPlanetImage!==image||chartPaused)return;try{const sprite=document.createElement('canvas');sprite.width=sprite.height=size;SkyMoonSurface.draw(sprite,image,180,{inspect:true});entry.raw=sprite.getContext('2d').getImageData(0,0,size,size);entry.canvas=sprite;entry.size=size;entry.key=null;}catch(e){entry.failed=true;}finish();};
  image.onerror=()=>{if(pendingPlanetImage!==image)return;entry.failed=true;finish();};image.src=info.file;
 }
 if(entry.raw){
  const angle=Math.max(0,Math.min(180,Math.round(s.phaseAngle||0)));
  if(entry.key!==angle){const pixels=P.shade(entry.raw,angle);if(pixels){const c=entry.canvas.getContext('2d'),image=c.createImageData(entry.size,entry.size);image.data.set(pixels);c.putImageData(image,0,0);entry.key=angle;}}
 }
 return entry.canvas;
}
function releasePlanetSprites(){
 if(pendingPlanetImage){const image=pendingPlanetImage;pendingPlanetImage=null;image.onload=image.onerror=null;image.src='';SkyMoonSurface.release(image);}
 for(const entry of planetSprites.values())if(entry.canvas){entry.canvas.width=entry.canvas.height=0;entry.canvas=null;entry.raw=null;entry.size=0;entry.key=null;}
}
let issSnapshot=null,issStatus=null,issLoading=false;
// Five reusable halos: only bright stars draw a sprite; dim stars keep cheap crisp arcs.
const starHalos=V.colors.map(color=>{const layer=document.createElement('canvas');layer.width=layer.height=72;const c=layer.getContext('2d'),g=c.createRadialGradient(36,36,1,36,36,35);g.addColorStop(0,color+'7a');g.addColorStop(.14,color+'42');g.addColorStop(.48,color+'13');g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(0,0,72,72);return layer;});
// Faint diffraction glints are cached once and reserved for the brightest stars.
const starFlares=V.colors.map(color=>{const layer=document.createElement('canvas');layer.width=layer.height=72;const c=layer.getContext('2d');
 for(let i=0;i<4;i++){c.save();c.translate(36,36);c.rotate([0,Math.PI/2,Math.PI/4,-Math.PI/4][i]);c.globalAlpha=i<2?.82:.36;
  const ray=c.createLinearGradient(-34,0,34,0);
  ray.addColorStop(0,color+'00');ray.addColorStop(.43,color+'36');ray.addColorStop(.5,'#ffffffaf');ray.addColorStop(.57,color+'36');ray.addColorStop(1,color+'00');
  c.fillStyle=ray;c.beginPath();c.moveTo(-34,0);c.lineTo(0,-1.3);c.lineTo(34,0);c.lineTo(0,1.3);c.closePath();c.fill();c.restore();
 }return layer;});
const dustHalo=document.createElement('canvas');dustHalo.width=dustHalo.height=96;
{const c=dustHalo.getContext('2d'),g=c.createRadialGradient(48,48,2,48,48,46);g.addColorStop(0,'#d6c6bb27');g.addColorStop(.55,'#b9a9ae13');g.addColorStop(1,'#a3a6c000');c.fillStyle=g;c.fillRect(0,0,96,96);}
const warmDust=document.createElement('canvas');warmDust.width=warmDust.height=96;
{const c=warmDust.getContext('2d'),g=c.createRadialGradient(48,48,2,48,48,46);g.addColorStop(0,'#f2c7a02f');g.addColorStop(.52,'#d3a4a014');g.addColorStop(1,'#a393c000');c.fillStyle=g;c.fillRect(0,0,96,96);}
let cfg={lat:39.9042,lon:116.4074,place:'北京 · 示例位置',night:false,atmosphere:false,art:true,artStrength:.3,galaxy:true,horizon:true},notes={};
try{cfg={...cfg,...JSON.parse(localStorage.getItem('config')||'{}')};notes=JSON.parse(localStorage.getItem('notes')||'{}');}catch(e){}
cfg.artStrength=Number.isFinite(cfg.artStrength)?Math.max(0,Math.min(.6,cfg.artStrength)):.3;
let ar=false,arPending=false,cameraFov=45,cameraFovSource=2,preArFov=85,preArTracking=false;
let calibration={az:0,alt:0,scale:1,space:'tangent'};
try{const saved=JSON.parse(localStorage.getItem('calibration')||'null');if(saved&&typeof saved==='object')calibration={...calibration,...saved,space:saved.space==='tangent'?'tangent':'angle'};}catch(e){}
calibration.scale=SkyCameraView.scale(calibration.scale);
let deviceView=null;const poseFilter=SkyPose.create();
let az=180,alt=40,roll=0,fov=85,offset=0,tracking=false,sensorAccuracy=3,accuracyWarned=false,showLines=true,showGrid=false,selected=null,width=0,height=0,lastCalc=0,dirty=true,hit=M.hitGrid(),toastTimer;
let skyRuntime=null,lastIssRequest=0;
function invalidateSky(){dirty=true;if(skyRuntime)skyRuntime.request();}
function rescheduleSky(){if(skyRuntime)skyRuntime.reschedule();}
let focusMode=false,hudDirty=true,hudBoxes=[],hudMeasuredAt=0;
const hudNodes=[...document.querySelectorAll('header,#context,#heading,#target,.tools,#hint,footer')];
function invalidateHud(){hudDirty=true;invalidateSky();}
const hudObserver=typeof ResizeObserver==='function'?new ResizeObserver(invalidateHud):null;
if(hudObserver)for(const node of hudNodes)hudObserver.observe(node);
function labelObstacles(){
 if(hudDirty||(!hudObserver&&Date.now()-hudMeasuredAt>500)){
  hudBoxes=[];
  for(const node of hudNodes){const b=node.getBoundingClientRect();if(b.width>0&&b.height>0)hudBoxes.push({left:b.left-5,top:b.top-5,right:b.right+5,bottom:b.bottom+5});}
  hudDirty=false;hudMeasuredAt=Date.now();
 }
 return hudBoxes;
}
$('focusMode').onclick=()=>{
 focusMode=!focusMode;document.body.classList.toggle('sky-focus',focusMode);
 $('focusMode').textContent=focusMode?'返回':'净空';
 $('focusMode').setAttribute('aria-pressed',String(focusMode));
 $('focusMode').setAttribute('aria-label',focusMode?'退出净空观星，展开控件':'开启净空观星');
 $('focusMode').title=focusMode?'展开观星控件':'收起控件，净空观星';invalidateHud();
};
const chinese={Sirius:'天狼星',Canopus:'老人星',Arcturus:'大角星',Vega:'织女星',Capella:'五车二',Rigel:'参宿七',Procyon:'南河三',Betelgeuse:'参宿四',Altair:'牛郎星',Aldebaran:'毕宿五',Spica:'角宿一',Antares:'心宿二',Pollux:'北河三',Fomalhaut:'北落师门',Deneb:'天津四',Regulus:'轩辕十四',Polaris:'北极星',Castor:'北河二',Dubhe:'天枢',Merak:'天璇',Phecda:'天玑',Megrez:'天权',Alioth:'玉衡',Mizar:'开阳',Alkaid:'摇光',Alnitak:'参宿一',Alnilam:'参宿二',Mintaka:'参宿三',Bellatrix:'参宿五',Saiph:'参宿六',Schedar:'王良四',Caph:'王良一',Ruchbah:'阁道三',Segin:'阁道二',Acrux:'十字架二',Mimosa:'十字架三'};
const stars=STAR_DATA.map(r=>{let ra=r[2]*15*D,d=r[3]*D;return {id:'s'+r[0],name:chinese[r[1]]||r[1],en:r[1],ra:r[2],dec:r[3],mag:r[4],con:r[5],ci:r[6],dist:r[7],hip:r[8],eq:[Math.cos(d)*Math.cos(ra),Math.cos(d)*Math.sin(ra),Math.sin(d)],v:[0,0,0],az:0,alt:0,type:'恒星'};});
const starsByMagnitude=stars.slice().sort((a,b)=>a.mag-b.mag);
let starCells=null;
const bodies=[['Sun','太阳','#ffd07d'],['Moon','月亮','#ecedf1'],['Mercury','水星','#bea99b'],['Venus','金星','#ffe3b0'],['Mars','火星','#f1a285'],['Jupiter','木星','#edd6b6'],['Saturn','土星','#cfc099'],['Uranus','天王星','#a5dfdf'],['Neptune','海王星','#859eee'],['Pluto','冥王星','#c6b6a6']].map(([en,name,color])=>({id:en,en,name,color,type:en==='Moon'?'地球卫星':en==='Sun'?'恒星':en==='Pluto'?'矮行星':'行星',v:[0,0,0]}));
const deepSky=MESSIER_DATA.map(([num,cn,ra,dec,mag,type,con,ngc,en])=>{const a=ra*15*D,d=dec*D;return {id:'M'+num,name:cn||'M'+num,en:en||'Messier '+num,designation:'M'+num,ngc,ra,dec,mag,type,con,eq:[Math.cos(d)*Math.cos(a),Math.cos(d)*Math.sin(a),Math.sin(d)],v:[0,0,0],az:0,alt:0,deepSky:true};});
const byHip=new Map(stars.map(x=>[x.hip,x]));
const artwork=ART_DATA.map(data=>({data,mesh:SkyArt.mesh(data,hip=>byHip.get(hip)?.eq),image:null})).filter(a=>a.mesh);
function discardArtwork(a){if(a.image){a.image.onload=a.image.onerror=null;a.image.src='';a.image=null;}}
function releaseArtwork(){for(const a of artwork)discardArtwork(a);SkyArt.release();}
const constellationMap=new Map();
for(const [abbr,name,en,hips,ra,dec] of CONSTELLATION_DATA){
 let s=constellationMap.get(abbr);
 if(!s){const a=ra*15*D,d=dec*D;s={id:'con'+abbr,abbr,name,en,type:'星座',constellation:true,paths:[],ra,dec,eq:[Math.cos(d)*Math.cos(a),Math.cos(d)*Math.sin(a),Math.sin(d)],v:[0,0,0],az:0,alt:0};constellationMap.set(abbr,s);}
 s.paths.push(...hips.map(path=>path.map(id=>byHip.get(id)||null)));
}
const constellations=[...constellationMap.values()];
// Center on the visible figure's J2000 vectors, including both halves of Serpens.
for(const s of constellations){const unique=new Set(s.paths.flat().filter(Boolean));if(unique.size){const sum=[0,0,0];for(const star of unique)for(let i=0;i<3;i++)sum[i]+=star.eq[i];const n=Math.hypot(...sum);if(n>.001)s.eq=sum.map(v=>v/n);}}
const catalog=[...bodies,...stars,...deepSky,...constellations],byId=new Map(catalog.map(x=>[x.id,x]));
const deepPhotoSources={
 M31:{file:'deepsky/m31.jpg',band:'GALEX 紫外合成图',source:'NASA/JPL-Caltech · PIA15416',url:'https://science.nasa.gov/photojournal/andromeda/'},
 M42:{file:'deepsky/m42.jpg',band:'Spitzer 红外合成图',source:'NASA/JPL-Caltech · PIA13005',url:'https://science.nasa.gov/photojournal/orions-dreamy-stars/'},
 M8:{file:'deepsky/m8.jpg',band:'Spitzer 红外合成图',source:'NASA/JPL-Caltech · PIA14728',url:'https://science.nasa.gov/photojournal/into-the-depths-of-the-lagoon-nebula/'},
 M33:{file:'deepsky/m33.jpg',band:'GALEX 紫外观测图',source:'NASA/JPL-Caltech · PIA03033',url:'https://science.nasa.gov/photojournal/anatomy-of-a-triangulum/'}
};
const deepPhotoImages=new Map();
function releaseDeepPhotos(){
 for(const image of deepPhotoImages.values()){
  if(!image)continue;
  SkyDeepPhoto.release(image);
  if(image instanceof Image){image.onload=image.onerror=null;image.removeAttribute('src');}
 }
 deepPhotoImages.clear();
}
function deepPhoto(id,displayWidth){
 const entry=deepPhotoSources[id];if(!entry)return null;
 if(!deepPhotoImages.has(id)){const img=new Image();img.onload=()=>{if(deepPhotoImages.get(id)===img&&!chartPaused)invalidateSky();};img.onerror=()=>{if(deepPhotoImages.get(id)===img)deepPhotoImages.set(id,null);};deepPhotoImages.set(id,img);img.src=entry.file;}
 const img=deepPhotoImages.get(id);
 if(!img||!img.complete||!img.naturalWidth)return null;
 const physicalPixels=displayWidth?Math.max(displayWidth,displayWidth*img.naturalHeight/img.naturalWidth)*canvas.width/Math.max(1,width):320;
 return SkyDeepPhoto.sprite(img,physicalPixels);
}
const patterns=[{name:'北斗七星',paths:[[54061,53910,58001,59774,54061],[59774,62956,65378,67301]].map(path=>path.map(id=>byHip.get(id)||null))},...constellations.filter(s=>s.paths.length)];
const fixedPoint=(x,y,z)=>({eq:[x,y,z],v:[0,0,0]});
const galacticAxes=A.Rotation_GAL_EQJ().rot.map(row=>fixedPoint(...row));
const coordinateGrid=SkyGrid.create();let equatorialRotation=null;
const galacticDust=[];
{let seed=8191979;const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};const r=A.Rotation_GAL_EQJ().rot;
 for(let i=0;i<3200;i++){const l=rand()*2*Math.PI,b=(rand()+rand()+rand()+rand()-2)*.27,glow=V.galacticGlow(l/D,b/D);
  if(rand()>.18+.82*glow)continue;
  const x=Math.cos(b)*Math.cos(l),y=Math.cos(b)*Math.sin(l),z=Math.sin(b);
  const p=fixedPoint(r[0][0]*x+r[1][0]*y+r[2][0]*z,r[0][1]*x+r[1][1]*y+r[2][1]*z,r[0][2]*x+r[1][2]*y+r[2][2]*z);
  p.haze=i<1450;p.texture=p.haze&&i%7!==0;p.variant=i%4;p.warm=Math.cos(l)>.65;p.size=p.haze?75+rand()*95:.45+rand()*.95;
  p.opacity=p.haze?(.10+rand()*.28)*glow:(.07+rand()*.28)*Math.sqrt(glow);
  galacticDust.push(p);}}
const descriptions={Sun:'太阳是距离地球最近的恒星。切勿用肉眼、望远镜或相机直接观察太阳；星图定位不代表可以安全直视。',Moon:'月球是地球的天然卫星。明暗交界线附近的地形在望远镜中更容易辨认。',Mercury:'水星运行在太阳附近，通常在日出前或日落后的低空短暂出现。',Venus:'金星常被称为启明星或长庚星，是夜空中非常明亮的行星。',Mars:'火星呈现偏橙红的色调。它与地球的距离不断变化，亮度也随之改变。',Jupiter:'木星是太阳系最大的行星。用合适的双筒镜或望远镜可尝试寻找伽利略卫星。',Saturn:'土星拥有显著的环系统，辨认光环需要望远镜。',Uranus:'天王星是冰巨星，观测通常需要双筒镜或望远镜。',Neptune:'海王星距离遥远，需要望远镜观测。',Pluto:'冥王星是柯伊伯带中的矮行星，极难通过小型望远镜目视辨认。'};
const compassNames=['北','东北','东','东南','南','西南','西','西北'];
function bearingText(azimuth,altitude,precision=1){
 if(altitude>=89.95)return '天顶附近';
 if(altitude<=-89.95)return '天底附近';
 const scale=10**precision,angle=((azimuth%360)+360)%360;
 const degrees=(Math.round(angle*scale)%(360*scale))/scale;
 return compassNames[Math.floor((angle+22.5)/45)%8]+' · '+degrees.toFixed(precision)+'°';
}
function now(){return new Date(Date.now()+offset);}function observer(){return new A.Observer(cfg.lat,cfg.lon,0);}function save(){localStorage.setItem('config',JSON.stringify(cfg));}function toast(s){$('toast').textContent=s;$('toast').style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.opacity=0,3500);}function fmt(d){return d.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});}
function updateClock(){const text=fmt(now());$('clock').textContent=text;$('time').textContent=offset===0?'◷ 现在':'◷ '+text;}
function sync(){document.body.classList.toggle('red',cfg.night);$('night').classList.toggle('active',cfg.night);$('place').textContent=cfg.place;$('mode').textContent=ar?'实景 AR · 实验功能':tracking?(!deviceView?'正在获取自动方向':sensorAccuracy<2?'手机指向识星 · 方向待校准':'手机指向识星'):'自由探索';$('ar').classList.toggle('active',ar||arPending);$('ar').disabled=arPending;$('calibrate').hidden=!tracking;document.body.classList.toggle('ar',ar);$('track').classList.toggle('active',tracking);updateClock();if(window.NativeSky)NativeSky.setCoordinates(cfg.lat,cfg.lon);invalidateHud();}
function calculate(){
 if(offset!==0&&selected&&selected.id==='ISS'){selected=null;$('selection').hidden=true;$('target').textContent='';}
 const t=now(),obs=observer(),rot=A.Rotation_EQJ_HOR(t,obs).rot;equatorialRotation=rot;
 for(const s of stars){const [x,y,z]=s.eq,n=rot[0][0]*x+rot[1][0]*y+rot[2][0]*z,w=rot[0][1]*x+rot[1][1]*y+rot[2][1]*z,u=rot[0][2]*x+rot[1][2]*y+rot[2][2]*z;s.v[0]=-w;s.v[1]=n;s.v[2]=u;s.alt=Math.asin(Math.max(-1,Math.min(1,u)))/D;s.az=(Math.atan2(-w,n)/D+360)%360;}
 starCells=M.starIndex(starsByMagnitude);
 for(const s of [...deepSky,...constellations]){const [x,y,z]=s.eq,n=rot[0][0]*x+rot[1][0]*y+rot[2][0]*z,w=rot[0][1]*x+rot[1][1]*y+rot[2][1]*z,u=rot[0][2]*x+rot[1][2]*y+rot[2][2]*z;s.v[0]=-w;s.v[1]=n;s.v[2]=u;s.alt=Math.asin(Math.max(-1,Math.min(1,u)))/D;s.az=(Math.atan2(-w,n)/D+360)%360;}
 // Static art and coordinate paths follow exactly the same J2000-to-horizon rotation.
 for(const s of [...galacticDust,...galacticAxes,...artwork.flatMap(a=>[a.mesh.center,...a.mesh.points])]){const [x,y,z]=s.eq;s.v[0]=-(rot[0][1]*x+rot[1][1]*y+rot[2][1]*z);s.v[1]=rot[0][0]*x+rot[1][0]*y+rot[2][0]*z;s.v[2]=rot[0][2]*x+rot[1][2]*y+rot[2][2]*z;}
 for(const b of bodies){const eq=A.Equator(b.en,t,obs,true,true),h=A.Horizon(t,obs,eq.ra,eq.dec,'normal'),ill=A.Illumination(b.en,t);Object.assign(b,{ra:eq.ra,dec:eq.dec,dist:eq.dist,az:h.azimuth,alt:h.altitude,mag:ill.mag,v:M.vec(h.azimuth,h.altitude),phase:ill.phase_fraction,phaseAngle:ill.phase_angle});if(b.id==='Moon')b.phaseAngle=A.MoonPhase(t);}
 lastCalc=Date.now();invalidateSky();sync();if(selected)selection(selected,selectionReturn);rescheduleSky();
}
function resize(){width=innerWidth;height=innerHeight;const d=Math.min(devicePixelRatio||1,3,Math.sqrt(6000000/(width*height)));canvas.width=width*d;canvas.height=height*d;ctx.setTransform(d,0,0,d,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';invalidateHud();}window.addEventListener('resize',resize);
function render(){
 if(chartPaused||($('sheet').open&&$('sheet').classList.contains('surface-sheet')))return;
 if(!dirty)return;dirty=false;hit.clear();ctx.clearRect(0,0,width,height);
 const actualSunAlt=bodies[0].alt,sunAlt=(cfg.atmosphere||ar)?actualSunAlt:-20,bright=sunAlt>-6,sky=V.palette(sunAlt,cfg.night);
 const skyLabels=[],symbolBoxes=[];
 function label(id,name,q,radius,size,color,priority,alpha=1,extra={}){
  if(!q||q[0]<0||q[0]>width||q[1]<0||q[1]>height)return;
  ctx.font='500 '+size+'px system-ui';skyLabels.push({id,name,x:q[0],y:q[1],radius,size,color,priority,alpha,width:ctx.measureText(name).width,...extra});
 }
 function symbol(q,radius){symbolBoxes.push({left:q[0]-radius-2,right:q[0]+radius+2,top:q[1]-radius-2,bottom:q[1]+radius+2});}

 const viewAz=az,viewAlt=alt;
 const basis=tracking&&deviceView?deviceView:M.basis(viewAz,viewAlt),p=M.projector(basis,width,height,fov,tracking?0:roll);
 const horizonPlane=SkyHorizon.plane(basis,width,height,fov,tracking?0:roll);
 if(!ar)SkyHorizon.background(ctx,horizonPlane,sunAlt,cfg.night);else{ctx.fillStyle='#04091526';ctx.fillRect(0,0,width,height);}
 if(!ar&&!cfg.night&&sunAlt>-18){const sun=p(bodies[0].v);if(sun&&sun[0]>-180&&sun[0]<width+180&&sun[1]>-180&&sun[1]<height+180){const glow=ctx.createRadialGradient(sun[0],sun[1],4,sun[0],sun[1],180);glow.addColorStop(0,'#ffcf9670');glow.addColorStop(.35,'#ffb37724');glow.addColorStop(1,'#ffb37700');ctx.fillStyle=glow;ctx.fillRect(sun[0]-180,sun[1]-180,360,360);}}
 let photographicGalaxy=false;
 if(cfg.galaxy&&!ar&&!cfg.night&&sunAlt<-9){photographicGalaxy=galaxyRenderer.draw(ctx,basis,galacticAxes.map(a=>a.v),width,height,fov,canvas.width/width,tracking?0:roll,.82*Math.min(1,(-sunAlt-9)/9));}
 else galaxyRenderer.release();
 if($('galaxyCredit').hidden===photographicGalaxy){$('galaxyCredit').hidden=!photographicGalaxy;hudDirty=true;}
 if(!photographicGalaxy&&!ar&&sunAlt<-9){const scale=Math.min(2.4,Math.max(.8,85/fov));for(const s of galacticDust){if(s.v[2]<0)continue;const q=p(s.v),size=s.haze?s.size*scale:s.size;if(!q||q[0]<-size||q[0]>width+size||q[1]<-size||q[1]>height+size)continue;ctx.globalAlpha=s.opacity*Math.min(1,(-sunAlt-9)/9);if(s.haze)ctx.drawImage(s.texture?SkyMilky.sprite(s.variant,s.warm):s.warm?warmDust:dustHalo,q[0]-size/2,q[1]-size/2,size,size);else{ctx.fillStyle=s.warm?'#e0c9ba':'#c5d4e5';ctx.fillRect(q[0],q[1],size,size);}}ctx.globalAlpha=1;}
 if(cfg.art&&cfg.artStrength>0&&!ar&&sunAlt<-9){
  const focused=selected?(selected.constellation?selected.abbr:!selected.color&&!selected.deepSky?selected.con:null):null;
  const active=artwork.filter(a=>SkyArt.visible(a.mesh,basis,width,height,fov)).sort((a,b)=>Number(b.data.id===focused)-Number(a.data.id===focused)||b.mesh.center.v.reduce((n,x,i)=>n+x*basis.f[i],0)-a.mesh.center.v.reduce((n,x,i)=>n+x*basis.f[i],0)).slice(0,12);
  const plans=active.map(a=>({a,view:SkyArt.presentation(a.mesh,p,width,height,{density:canvas.width/width,strength:cfg.artStrength,selected:a.data.id===focused,dimmed:!!focused&&a.data.id!==focused,night:cfg.night})})).filter(({view})=>view.alpha>=.008),keep=new Set(plans.map(({a})=>a));
  for(const a of artwork)if(!keep.has(a))discardArtwork(a);
  ctx.globalCompositeOperation='screen';
  for(const {a,view} of plans){
   if(!a.image&&!a.failed){const image=new Image();a.image=image;image.onload=()=>{if(a.image===image)invalidateSky();};image.onerror=()=>{if(a.image===image){a.failed=true;discardArtwork(a);invalidateSky();}};image.src='art/'+a.data.file.split('/').pop();}
   if(a.image&&a.image.complete&&a.image.naturalWidth){ctx.globalAlpha=view.alpha;SkyArt.draw(ctx,a.image,a.mesh,p,width,height,canvas.width/width,view);}
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
 }else releaseArtwork();
 if(showGrid){
  const grid=SkyGrid.project(coordinateGrid.get(fov,basis,equatorialRotation),p,width,height);
  for(const line of grid){const reference=line.reference,color=reference==='ecliptic'?'#efcb72':reference==='equator'?'#ec7e88':reference==='meridian'?'#96dfb3':bright?'#edfaff':'#b5c5db';ctx.strokeStyle=reference?color+(bright?'d9':'b0'):bright?'#e8f5ff4a':'#a9bdd94a';ctx.lineWidth=reference?1.1:.65;ctx.setLineDash(reference?[8,5]:[]);ctx.beginPath();
   for(const [x,y,endX,endY] of line.segments){ctx.moveTo(x,y);ctx.lineTo(endX,endY);}ctx.stroke();
   if(line.alternatives.length){const anchor=line.alternatives[0];label('grid'+line.id,line.name,[anchor.x,anchor.y],0,10,color,reference?12:5,reference?.88:.62,{inline:true,alternatives:line.alternatives});}
  }
  ctx.setLineDash([]);
  ctx.strokeStyle=bright?'#d4fffa90':'#8ee4d48c';ctx.fillStyle=bright?'#effff8':'#b5eee7';for(const angle of [10,20,30]){if(angle>fov*.75)continue;ctx.beginPath();for(let i=0;i<=96;i++){const t=i*2*Math.PI/96,a=angle*D,v=[Math.cos(a)*basis.f[0]+Math.sin(a)*(Math.cos(t)*basis.r[0]+Math.sin(t)*basis.u[0]),Math.cos(a)*basis.f[1]+Math.sin(a)*(Math.cos(t)*basis.r[1]+Math.sin(t)*basis.u[1]),Math.cos(a)*basis.f[2]+Math.sin(a)*(Math.cos(t)*basis.r[2]+Math.sin(t)*basis.u[2])],q=p(v);if(q){if(i===0)ctx.moveTo(...q);else ctx.lineTo(...q);}}ctx.stroke();const up=p([Math.cos(angle*D)*basis.f[0]+Math.sin(angle*D)*basis.u[0],Math.cos(angle*D)*basis.f[1]+Math.sin(angle*D)*basis.u[1],Math.cos(angle*D)*basis.f[2]+Math.sin(angle*D)*basis.u[2]]);label('ring'+angle,angle+'°',up,2,9,bright?'#effff8cc':'#b5eee7b8',5,.72);}}
 // Horizon and altitude circles are actual horizontal coordinates.
 for(let h=0;h<=(showGrid?60:0);h+=30){ctx.strokeStyle=h===0?(bright?'#effcff75':'#a9d5c055'):(bright?'#eefaff28':'#9abbe410');ctx.lineWidth=1;ctx.beginPath();let prev=null;for(let a=0;a<=360;a+=2){let q=p(M.vec(a,h));if(q&&prev&&Math.hypot(q[0]-prev[0],q[1]-prev[1])<width/3)ctx.lineTo(...q);else if(q)ctx.moveTo(...q);prev=q;}ctx.stroke();}
 ctx.font='500 10px system-ui';ctx.textAlign='center';ctx.fillStyle=bright?'#e8f4ff':'#93b7ac';['北 N','东 E','南 S','西 W'].forEach((n,i)=>label('cardinal'+i,n,p(M.vec(i*90,0)),4,10,bright?'#e8f4ffd0':'#b7cfc4c4',40,.9));
 if(showLines){ctx.strokeStyle=bright?'#e8edff2e':'#99b0ff2c';ctx.lineWidth=.8;
  for(const group of patterns){let points=0;
   for(const path of group.paths){let prev=null;for(const s of path){const q=s&&s.alt>=0?p(s.v):null;
    if(q&&prev&&Math.hypot(q[0]-prev[0],q[1]-prev[1])<width*.8){ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(...q);ctx.stroke();}
    if(q&&q[0]>0&&q[0]<width&&q[1]>0&&q[1]<height)points++;prev=q;
   }}
   if(SkyLabels.showConstellationName(points,fov)&&group!==selected){const anchor=group.constellation?group:byHip.get(62956);
    label(group.id||'big-dipper',group.name,anchor.alt>=0?p(anchor.v):null,10,11,bright?'#e7f2ffb8':'#c5d0ea9c',28+Math.min(points,8),.78);
   }
  }
 }
 if(selected&&selected.constellation&&showLines){for(const path of selected.paths){ctx.beginPath();let prev=null;for(const s of path){const q=s&&s.alt>=0?p(s.v):null;if(q&&prev&&Math.hypot(q[0]-prev[0],q[1]-prev[1])<width*.8)ctx.lineTo(...q);else if(q)ctx.moveTo(...q);prev=q;}ctx.lineWidth=9;ctx.strokeStyle='#78b9ff18';ctx.stroke();ctx.lineWidth=1.7;ctx.strokeStyle='#b2deffd0';ctx.stroke();}}
 const limit=Math.min(7,6.4+Math.log2(85/fov));
 function drawPoint(s){if((cfg.horizon||ar)&&s.alt<0)return;const isBody=!!s.color,r=isBody?P.radius(s.en==='Sun'?8:s.en==='Moon'?10:s.en==='Jupiter'||s.en==='Saturn'?6:4,ar?85:fov):Math.max(.48,2.65*Math.pow(10,-.12*(s.mag+1)));
  const visible=s.en==='Sun'||s.en==='Moon'?1:V.visibility(s.mag,sunAlt),alpha=(s.alt<0?.28:1)*Math.max(s===selected ? .55 : 0,visible);
  if(alpha<.025)return;
  const q=p(s.v),extent=isBody?Math.max(15,r*(s.id==='Saturn'?3:1.25)+10):15;if(!q||q[0]<-extent||q[0]>width+extent||q[1]<-extent||q[1]>height+extent)return;
  if(isBody)loadSkyTexture(s.id);
  const colorIndex=isBody?2:V.colorIndex(s.ci);
  ctx.globalAlpha=alpha;ctx.fillStyle=s.color||V.colors[colorIndex];
  if(!isBody&&s.mag<4){const glow=starHalos[colorIndex],size=Math.max(9,36-s.mag*5);ctx.drawImage(glow,q[0]-size/2,q[1]-size/2,size,size);}
  if(!isBody&&s.mag<1.2&&!cfg.night&&!ar){const flare=starFlares[colorIndex],size=Math.min(60,25+Math.max(0,1.2-s.mag)*10);ctx.drawImage(flare,q[0]-size/2,q[1]-size/2,size,size);}
  if(s.en==='Sun'&&sunMap.complete&&sunMap.naturalWidth){
   if(!sunSprite){try{sunSprite=document.createElement('canvas');sunSprite.width=sunSprite.height=96;SkyMoonSurface.draw(sunSprite,sunMap,180,{emissive:true});}catch(e){sunSprite=null;}}
   if(sunSprite)ctx.drawImage(sunSprite,q[0]-r*1.25,q[1]-r*1.25,r*2.5,r*2.5);
   else{ctx.beginPath();ctx.arc(q[0],q[1],r,0,Math.PI*2);ctx.fill();}
  }else if(s.en==='Jupiter'&&jupiterMap.complete&&jupiterMap.naturalWidth){
   if(!jupiterSprite){try{jupiterSprite=document.createElement('canvas');jupiterSprite.width=jupiterSprite.height=96;SkyMoonSurface.draw(jupiterSprite,jupiterMap,180,{inspect:true});}catch(e){jupiterSprite=null;}}
   if(jupiterSprite)ctx.drawImage(jupiterSprite,q[0]-r,q[1]-r,r*2,r*2);
   else{ctx.beginPath();ctx.arc(q[0],q[1],r,0,Math.PI*2);ctx.fill();}
  }else if(s.en==='Saturn'&&saturnMap.complete&&saturnMap.naturalWidth){
   if(!saturnSprite){try{saturnSprite=document.createElement('canvas');saturnSprite.width=saturnSprite.height=128;SkySaturn.draw(saturnSprite,saturnMap);}catch(e){saturnSprite=null;}}
   if(saturnSprite)ctx.drawImage(saturnSprite,q[0]-r*3,q[1]-r*3,r*6,r*6);
   else{ctx.beginPath();ctx.arc(q[0],q[1],r,0,Math.PI*2);ctx.fill();}
  }else if(s.en==='Moon'){
   const sun=bodies[0].v,dot=sun[0]*s.v[0]+sun[1]*s.v[1]+sun[2]*s.v[2],toward=sun.map((v,i)=>v-dot*s.v[i]),norm=Math.hypot(...toward);
   const sunward=norm>1e-8?p(s.v.map((v,i)=>v+.03*toward[i]/norm)):null;
   const angle=sunward?Math.atan2(sunward[1]-q[1],sunward[0]-q[0]):0,illum=Math.max(0,Math.min(1,s.phase));
   if(moonMap.complete&&moonMap.naturalWidth&&Number.isFinite(s.phaseAngle)){
    const key=Math.round(s.phaseAngle/2)*2;
    // One filtered disc per phase. Pinch zoom only scales it, so the gesture frame does not rebuild the sphere.
    if(!moonSprite||key!==moonSpritePhase){
     try{moonSprite=document.createElement('canvas');moonSprite.width=moonSprite.height=384;SkyMoonSurface.draw(moonSprite,moonMap,key);moonSpritePhase=key;}
     catch(e){moonSprite=null;moonSpritePhase=-1;}
    }
   }
   if(moonSprite){ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(SkyMoonSurface.rotation(angle,s.phaseAngle));ctx.drawImage(moonSprite,-r,-r,2*r,2*r);ctx.restore();}
   else{
    ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(angle);
    ctx.fillStyle='#637080';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f5f1dd';ctx.beginPath();
    for(let j=0;j<=32;j++){const y=-1+2*j/32,x=Math.sqrt(Math.max(0,1-y*y));if(j===0)ctx.moveTo(r*x,r*y);else ctx.lineTo(r*x,r*y);}
    for(let j=32;j>=0;j--){const y=-1+2*j/32,x=(1-2*illum)*Math.sqrt(Math.max(0,1-y*y));ctx.lineTo(r*x,r*y);}
    ctx.closePath();ctx.fill();ctx.restore();
   }
  }else if(planetSurfaces[s.id]){const sprite=planetSprite(s,2*r*canvas.width/width);if(sprite){ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(P.sunward(s.v,bodies[0].v,p));ctx.drawImage(sprite,-r,-r,r*2,r*2);ctx.restore();}else{ctx.beginPath();ctx.arc(q[0],q[1],r,0,Math.PI*2);ctx.fill();}
  }else{ctx.beginPath();ctx.arc(q[0],q[1],r,0,Math.PI*2);ctx.fill();}
  if(!isBody&&s.mag<2){ctx.fillStyle='#f5faff';ctx.beginPath();ctx.arc(q[0],q[1],Math.max(.45,r*.48),0,Math.PI*2);ctx.fill();}
  if(s===selected){ctx.strokeStyle='#d3deff';ctx.lineWidth=1;ctx.beginPath();ctx.arc(q[0],q[1],r+10,0,Math.PI*2);ctx.stroke();}
  if(isBody||SkyLabels.showStarName(s.mag,ar?85:fov,s===selected)){
   symbol(q,r);
   label(s.id,s.name,q,r+2,s===selected?12:isBody?11:10,bright?'#f4f8ffcc':isBody?'#e7ebf4d8':'#c5d0e6c4',s===selected?100:isBody?80:60-s.mag,alpha);
  }
  hit.add(s,q[0],q[1]);ctx.globalAlpha=1;
 }
 // Small, soft photo previews follow catalog centers; they never define target coordinates.
 if(!ar&&!cfg.night&&sunAlt<-12&&fov<=70){
  for(const id of Object.keys(deepPhotoSources)){
   const s=byId.get(id);if(!s||s.alt<0||(s.mag>6.5&&s!==selected))continue;
   const q=p(s.v);if(!q||q[0]<-180||q[0]>width+180||q[1]<-180||q[1]>height+180)continue;
   const w=SkyDeepPhoto.size(id,fov,s===selected),img=deepPhoto(id,w);if(!img)continue;
   const h=w*img.height/img.width;
   ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=s===selected ? .92 : .68;
   ctx.drawImage(img,q[0]-w/2,q[1]-h/2,w,h);ctx.restore();
  }
 }
 for(const s of starCells.query(basis,width,height,fov,limit))drawPoint(s);
 for(const s of bodies)drawPoint(s);
 if(selected&&!selected.color&&!selected.deepSky&&!selected.constellation&&selected.mag>limit)drawPoint(selected);
 if(selected&&selected.constellation){const q=p(selected.v);if(q){ctx.strokeStyle='#c9bcff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(q[0],q[1],12,0,Math.PI*2);ctx.stroke();symbol(q,12);label(selected.id,selected.name,q,12,12,'#e7dfff',100);}}
 // Catalog magnitudes of extended objects are integrated values; only draw a modest symbol.
 for(const s of deepSky){
  if((cfg.horizon||ar)&&s.alt<0)continue;
  if(s!==selected&&(s.mag>6.5||fov>90||sunAlt>-9))continue;
  const q=p(s.v);if(!q||q[0]<-12||q[0]>width+12||q[1]<-12||q[1]>height+12)continue;
  ctx.globalAlpha=s.alt<0?.27:1;ctx.strokeStyle='#70d9ca';ctx.lineWidth=s===selected?2:1;
  const size=s===selected?7:4;ctx.beginPath();ctx.moveTo(q[0],q[1]-size);ctx.lineTo(q[0]+size,q[1]);ctx.lineTo(q[0],q[1]+size);ctx.lineTo(q[0]-size,q[1]);ctx.closePath();ctx.stroke();
  symbol(q,size);if(SkyLabels.showDeepSkyName(fov,s===selected))label(s.id,s.designation,q,size,10,'#b7e4dc',s===selected?100:42-s.mag,(s.alt<0?.27:1)*.9);
  hit.add(s,q[0],q[1]);ctx.globalAlpha=1;
 }
 if(issSnapshot&&offset===0&&Date.now()-issSnapshot.timestamp<12000&&issSnapshot.alt>=0){
  const q=p(issSnapshot.v);if(q){ctx.strokeStyle='#95f1e7';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(q[0],q[1]-8);ctx.lineTo(q[0]+8,q[1]);ctx.lineTo(q[0],q[1]+8);ctx.lineTo(q[0]-8,q[1]);ctx.closePath();ctx.stroke();symbol(q,8);label('ISS','ISS 快照',q,10,11,'#c9fff6',selected?.id==='ISS'?100:85);hit.add(issSnapshot,q[0],q[1]);}
 }
 if(!ar&&cfg.horizon)SkyHorizon.ground(ctx,horizonPlane,sunAlt,cfg.night);
 ctx.strokeStyle='#ffffff25';ctx.beginPath();ctx.moveTo(width/2-7,height/2);ctx.lineTo(width/2+7,height/2);ctx.moveTo(width/2,height/2-7);ctx.lineTo(width/2,height/2+7);ctx.stroke();
 $('bearing').textContent=bearingText(viewAz,viewAlt,0);$('elevation').textContent='仰角 '+Math.round(viewAlt)+'° · 视场 '+Math.round(fov)+'° · '+(actualSunAlt>=0?'白天':actualSunAlt>=-18?'暮光':'夜间')+(!cfg.atmosphere&&!ar?' · 星图增强':'');
 const marker=$('guide');marker.hidden=true;
 if(selected&&tracking){
  if(!deviceView){$('target').textContent='正在读取方向…';}
  else if(selected.alt<0){$('target').textContent=selected.name+'在地平线下，现在无法观测';}
  else{
   const guide=M.targetGuide(selected.v,basis,width,height,fov);
   $('target').textContent=selected.name+(guide.behind?' · 请转身寻找':guide.aligned?' · ◎ 已对准':' · 向屏幕'+guide.direction+'移动手机 · 偏离 '+Math.round(guide.angle)+'°');
   if(!guide.behind&&!guide.aligned&&!guide.onScreen){marker.hidden=false;marker.style.left=guide.x+'px';marker.style.top=guide.y+'px';marker.style.transform='translate(-50%,-50%) rotate('+guide.rotation+'rad)';}
  }
 }else $('target').textContent='';
 // One priority-ordered pass shares occupied regions across every label type.
 const placed=SkyLabels.layout(skyLabels,width,height,labelObstacles(),symbolBoxes);
 ctx.save();ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.lineJoin='round';ctx.lineWidth=1.5;ctx.strokeStyle='#08101873';
 if('letterSpacing' in ctx)ctx.letterSpacing='0.35px';
 for(const l of placed){
  let fade=l.alpha;
  if((l.priority||0)<70){const dx=l.textX-width/2,dy=l.textY-height/2,t=Math.hypot(dx,dy)/(Math.hypot(width,height)*.5);fade*=Math.max(.45,1-Math.max(0,t-.7)*1.6);}
  ctx.font='500 '+l.size+'px system-ui';ctx.globalAlpha=fade;ctx.fillStyle=l.color;
  if(l.inline){ctx.save();ctx.translate(l.textX,l.textY);ctx.rotate(l.angle);ctx.textBaseline='middle';ctx.strokeText(l.name,0,0);ctx.fillText(l.name,0,0);ctx.restore();}
  else{ctx.strokeText(l.name,l.textX,l.textY);ctx.fillText(l.name,l.textX,l.textY);}
 }
 ctx.restore();
}
function canRefreshIss(){return !cfg.place.includes('示例')&&issSheetVisible()&&!!window.NativeSky&&typeof NativeSky.fetchIss==='function';}
function maintenance(){
 const time=Date.now();
 if(issSnapshot&&time-issSnapshot.timestamp>=12000){issSnapshot=null;if(selected&&selected.id==='ISS'){selected=null;$('selection').hidden=true;}$('target').textContent='';invalidateSky();}
 if(time-lastCalc>=30000||time<lastCalc)calculate();else updateClock();
 if(canRefreshIss()&&!issLoading&&time-lastIssRequest>=8000)requestIss();
}
function nextMaintenance(){
 const time=Date.now(),display=time+offset,minute=60000-((display%60000)+60000)%60000;
 return Math.min(lastCalc>time?time:lastCalc+30000,time+minute,issSnapshot?issSnapshot.timestamp+12000:Infinity,canRefreshIss()&&!issLoading?lastIssRequest+8000:Infinity);
}
let chartInteracting=false;
skyRuntime=SkyRuntime.create({draw:()=>{if(!document.hidden&&!chartPaused)render();},tick:maintenance,deadline:nextMaintenance,frameBudget(){return chartInteracting?16:32;}});
function stopTrack(){if(ar||arPending)exitAR();tracking=false;roll=0;if(window.NativeSky)NativeSky.track(false);sync();}
function nativeReady(){
 if(!window.NativeSky)return;
 if(!tracking){tracking=true;deviceView=null;sync();NativeSky.track(true);}
 maybeCheckUpdate();
 if(cfg.place.includes('示例')&&!localStorage.getItem('locationSetupSeen')){
  localStorage.setItem('locationSetupSeen','1');
  const b=openSheet('首次设置观测位置');
  b.append(el('p','星图会自动跟随手机方向。要让它与当地天空对应，还需要你的观测位置。星图计算在本机完成；只有你主动查看联网天气时，所设经纬度才会发给 Open-Meteo。','copy'),
   button('使用当前位置',()=>{NativeSky.locate();toast('正在获取位置；如未授权，请选择允许定位');},'primary'),
   button('手动设置经纬度',()=>{$('loc').click();},'secondary'),
   button('稍后再设置',()=>{$('sheet').close();toast('当前仍是北京示例天空，不能用于当地识星');},'secondary'));
 }
}
function nativeTrackingStarted(){poseFilter.reset();deviceView=null;sync();}
function nativePose(matrix,declination){
 if(!tracking)return;const raw=M.deviceBasis(matrix,declination);if(!raw)return;
 if(!deviceView)poseFilter.reset();const view=poseFilter.update(raw,performance.now());if(!view)return;
 const firstPose=!deviceView;deviceView=view;az=(Math.atan2(view.f[0],view.f[1])/D+360)%360;alt=Math.asin(Math.max(-1,Math.min(1,view.f[2])))/D;roll=0;invalidateSky();if(firstPose)sync();
}
function nativeSensorAccuracy(value){sensorAccuracy=Number(value);if(tracking&&sensorAccuracy<2&&!accuracyWarned){accuracyWarned=true;toast('方向精度较低：远离磁铁和金属，将手机缓慢画 8 字校准');}if(sensorAccuracy>=2)accuracyWarned=false;sync();}
function nativeUnavailable(){stopTrack();toast('此设备缺少方向传感器，可使用拖动模式');}
function nativeLocation(lat,lon){if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;setPlace(lat,lon,'当前位置');if($('sheet').open&&$('sheetTitle').textContent==='首次设置观测位置')$('sheet').close();toast('已使用当前位置，星图和方向已更新');}
function nativeLocationError(message){toast(message+'；也可点顶部位置手动填写经纬度');}
function setPlace(lat,lon,name){issSnapshot=null;if(selected&&selected.id==='ISS'){selected=null;$('selection').hidden=true;}cfg.lat=lat;cfg.lon=lon;cfg.place=name;save();calculate();}
$('track').onclick=()=>{if(ar||arPending){exitAR();return;}if(tracking){stopTrack();return;}if(!window.NativeSky){toast('手机指向模式需在安卓 App 中使用');return;}tracking=true;sync();NativeSky.track(true);toast('方向自动跟随手机背面；请先设置实际位置');};
$('lines').onclick=()=>{showLines=!showLines;$('lines').classList.toggle('active',showLines);invalidateSky();};$('grid').onclick=()=>{showGrid=!showGrid;$('grid').classList.toggle('active',showGrid);invalidateSky();};$('night').onclick=()=>{cfg.night=!cfg.night;save();sync();};$('zoomIn').onclick=()=>{if(ar)return;fov=M.zoomFov(fov,1.25);invalidateSky();};$('zoomOut').onclick=()=>{if(ar)return;fov=M.zoomFov(fov,1/1.25);invalidateSky();};
const pointers=new Map();let moved=false,multiTouch=false;
function skyPoint(e){const box=canvas.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top];}
function pinchFrame(){const ps=[...pointers.values()];return ps.length===2?{x:(ps[0].x+ps[1].x)/2,y:(ps[0].y+ps[1].y)/2,distance:Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y)}:null;}
function moveSky(from,to,scale=1){
 const b=tracking&&deviceView?deviceView:M.basis(az,alt),v=M.unproject(from.x,from.y,b,width,height,fov,tracking?0:roll);if(!v)return;
 if(tracking)stopTrack();roll=0;fov=M.zoomFov(fov,scale);
 const next=M.anchoredView(v,to.x,to.y,width,height,fov,az,alt);az=next.az;alt=next.alt;invalidateSky();
}
function clearSkyPointers(){pointers.clear();moved=false;multiTouch=false;chartInteracting=false;}
canvas.onpointerdown=e=>{
 if(e.button!==undefined&&e.button!==0)return;
 if(typeof e.preventDefault==='function')e.preventDefault();
 if(!pointers.size){moved=false;multiTouch=false;}else multiTouch=true;
 const [x,y]=skyPoint(e);pointers.set(e.pointerId,{x,y,startX:x,startY:y});chartInteracting=true;if(canvas.setPointerCapture)canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
 const old=pointers.get(e.pointerId);if(!old)return;
 if(typeof e.preventDefault==='function')e.preventDefault();
 const before=pinchFrame(),[x,y]=skyPoint(e);pointers.set(e.pointerId,{...old,x,y});
 if(Math.hypot(x-old.startX,y-old.startY)>7)moved=true;
 if(!moved||ar||pointers.size>2)return;
 if(pointers.size===2){const after=pinchFrame();if(before.distance>0&&after.distance>0)moveSky(before,after,after.distance/before.distance);}
 else moveSky(old,{x,y});
};
canvas.onpointerup=e=>{
 const p=pointers.get(e.pointerId);if(!p)return;const [x,y]=skyPoint(e);
 const tap=!moved&&!multiTouch&&pointers.size===1&&Math.hypot(x-p.startX,y-p.startY)<=7;pointers.delete(e.pointerId);chartInteracting=pointers.size>0;
 if(tap){const nearest=hit.nearest(x,y);if(nearest)selection(nearest,nearest===selected?selectionReturn:null);else{selectionReturn=null;selected=null;$('selection').hidden=true;$('hint').hidden=false;invalidateHud();}}
 if(!pointers.size)clearSkyPointers();
};
function cancelSkyPointer(e){if(!pointers.has(e.pointerId))return;moved=true;pointers.delete(e.pointerId);chartInteracting=pointers.size>0;if(!pointers.size)clearSkyPointers();}
canvas.onpointercancel=cancelSkyPointer;canvas.onlostpointercapture=cancelSkyPointer;
window.addEventListener('blur',clearSkyPointers);window.addEventListener('resize',clearSkyPointers);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearSkyPointers();});
canvas.onwheel=e=>{
 e.preventDefault();if(ar||!e.deltaY)return;const scale=e.deltaY>0?1/1.1:1.1;
 if(tracking){fov=M.zoomFov(fov,scale);invalidateSky();}else{const [x,y]=skyPoint(e);moveSky({x,y},{x,y},scale);}
};
function el(tag,text,cls){const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;}function button(text,fn,cls){const b=el('button',text,cls);b.onclick=fn;return b;}
let sheetCleanup=null,sheetPause=null,sheetResume=null;
function cleanupSheet(){sheetPause=sheetResume=null;if(sheetCleanup){const dispose=sheetCleanup;sheetCleanup=null;dispose();}}
function openSheet(title){cleanupSheet();$('sheetTitle').textContent=title;$('sheetBody').replaceChildren();if(!$('sheet').open)$('sheet').showModal();rescheduleSky();return $('sheetBody');}
$('close').onclick=()=>{cleanupSheet();$('sheet').close();};
// A delayed close event may belong to the content before this dialog reopened.
$('sheet').addEventListener('close',()=>{if(!$('sheet').open){cleanupSheet();invalidateSky();rescheduleSky();}});
let selectionReturn=null;
function selection(s,returnToTour=null){selectionReturn=returnToTour;selected=s;const box=$('selection');box.hidden=false;$('hint').hidden=true;box.replaceChildren();let d=el('div');d.append(el('b',s.name),el('small',s.type+' · '+(s.alt>=0?'地平线上方 ':'地平线下方 ')+Math.abs(s.alt).toFixed(1)+'°'));box.append(d,returnToTour?button('返回本站',returnToTour):button('探索 →',()=>details(s)));invalidateHud();}
function focus(s,returnToTour=null){selection(s,returnToTour);if(!tracking){az=s.az;alt=Math.max(-85,Math.min(85,s.alt));fov=Math.min(fov,65);roll=0;}if($('sheet').open)$('sheet').close();if(s.alt<0)toast(s.constellation?'星座参考中心在地平线下；部分星可能仍可见':'此天体现在位于地平线下，实际天空不可见');invalidateSky();}
function details(s,navigation){if(s.id==='ISS'){showIss();return;}const b=openSheet(s.name);if(navigation)b.append(button(navigation.label,navigation.back,'secondary'));b.append(el('div',s.en+' / '+s.type,'tag'));b.append(el('p',s.constellation?('星座缩写 '+s.abbr+'。指向的是连线参考中心，并非星座的官方边界或可观测性判断。'+(s.paths.length?'可在星图的星座连线开关中显示图案。':'此星座没有收录连线，可搜索和定位参考中心。')):s.deepSky?('梅西耶目录 '+s.designation+(s.ngc?' / NGC '+s.ngc:'')+'，'+s.type+'，位于 '+s.con+'。目录亮度是整个天体的总星等，不能直接用来判断肉眼可见性；部分目标需要双筒镜或望远镜。坐标为近似 J2000，不显示距离。'):descriptions[s.id]||('收录于 HYG 星表。所属星座：'+s.con+'。亮度以视星等表示，数值越小越明亮。星图已考虑岁差；恒星自行和大气折射未应用于恒星显示。'),'copy'));const m=el('div',undefined,'metrics');const values=s.constellation?[['参考中心方位角',bearingText(s.az,s.alt)],['参考中心高度角',s.alt.toFixed(1)+'°'],['连线段数',String(s.paths.reduce((n,path)=>n+Math.max(0,path.length-1),0))]]:[['方位角',bearingText(s.az,s.alt)],['高度角',s.alt.toFixed(1)+'°'],[s.deepSky?'目录总星等':'视星等',s.mag.toFixed(2)],['距离',s.deepSky?'未收录':s.color?(s.dist<.1?Math.round(s.dist*149597870.7).toLocaleString()+' km':s.dist.toFixed(2)+' AU'):(s.dist>=100000?'未知':(s.dist*3.26156).toFixed(1)+' 光年')]];for(const [name,val] of values){let d=el('div');d.append(el('small',name),el('b',val));m.append(d);}b.append(m);if(s.deepSky&&deepPhotoSources[s.id]){const info=deepPhotoSources[s.id],photo=el('img');photo.src=info.file;photo.alt=s.name+'的'+info.band;photo.loading='lazy';photo.className='deep-photo';b.append(photo,button('查看观测图细节',()=>showDeepPhoto(s,navigation),'secondary'),el('p',info.band+' · '+info.source+'。望远镜图像经波段着色，并在星图中放大显示；并非肉眼颜色、实际视直径或精确画面朝向。来源：'+info.url,'copy'));}if(s.id==='Moon')b.append(el('p','月面照明比例 '+(s.phase*100).toFixed(1)+'%','copy'),button('查看月面细节',showMoonSurface,'primary'),button('月相日历',()=>showMoonCalendar(),'secondary'));
 if(s.id==='Sun')b.append(button('查看太阳细节',showSunSurface,'primary'));
 if(s.id==='Jupiter')b.append(button('查看木星大气',showJupiterSurface,'primary'));
 if(s.id==='Saturn')b.append(button('查看土星和光环',showSaturnSurface,'primary'));
 if(planetSurfaces[s.id])b.append(button('查看'+planetSurfaces[s.id].title,()=>showSurface(s.id),'primary'));
 if(s.color){let text=[];for(const [label,dir] of [['下次升起',1],['下次落下',-1]]){try{let t=A.SearchRiseSet(s.en,observer(),dir,now(),2);text.push(label+'：'+(t?fmt(t.date):'48 小时内无此事件'));}catch(e){text.push(label+'：暂不可计算');}}b.append(el('p',text.join(' / '),'copy'));}
 if(window.NativeSky?.speakGuide&&NativeSky.stopGuide){
  const info=b.querySelector('p.copy').textContent;
  b.append(button('朗读天体导览',()=>{
   const direction=bearingText(s.az,s.alt).replace(' · ','，方位角 ').replace('°','度');
   const height=(s.alt<0?'地平线下':'地平线上方')+Math.abs(s.alt).toFixed(0)+'度';
   NativeSky.speakGuide(s.name+'。'+(s.constellation?'星座参考中心：':'')+direction+'，'+height+'。'+info);
  },'secondary'),button('停止朗读',()=>NativeSky.stopGuide(),'secondary'));
  sheetCleanup=()=>NativeSky.stopGuide();
 }
 b.append(button('查看 24 小时高度曲线',()=>showAltitudeTrack(s,navigation),'secondary'));
 b.append(button('分享观测信息',()=>showObservationShare(s,navigation),'secondary'));
 b.append(button('设置观测提醒',()=>showReminderEditor(s),'secondary'));
 b.append(button(tracking?'引导我找到它':'在星图中定位',()=>focus(s,navigation?.tour?navigation.back:null),'primary'));const note=el('textarea');note.placeholder='记录你的观测、想法或纪念…';note.value=notes[s.id]||'';note.maxLength=2000;b.append(el('label','观测笔记（保存在本机）'),note,button(Object.prototype.hasOwnProperty.call(notes,s.id)?'更新收藏与笔记':'收藏并保存笔记',()=>{notes[s.id]=note.value;localStorage.setItem('notes',JSON.stringify(notes));toast('已保存到观测收藏');},'secondary'));if(Object.prototype.hasOwnProperty.call(notes,s.id))b.append(button('取消收藏',()=>{delete notes[s.id];localStorage.setItem('notes',JSON.stringify(notes));details(s,navigation);},'secondary'));
}
function showAltitudeTrack(target,back,start=now(),index=0){
 const samples=SkyPlanner.altitudeTrack(A,cfg.lat,cfg.lon,start,target);
 const best=samples.reduce((a,b)=>a.alt>=b.alt?a:b),b=openSheet(target.name+' · 高度曲线');
 b.append(el('p',cfg.place+' · '+fmt(start)+' 起，每半小时一个采样点。'+(target.constellation?'曲线表示星座参考中心。':''),'copy'));
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 320 120');svg.setAttribute('width','100%');svg.setAttribute('role','img');
 svg.setAttribute('aria-label','未来 24 小时高度变化，虚线为地平线');
 const add=(tag,attrs)=>{const node=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);svg.append(node);return node;};
 add('line',{x1:0,y1:60,x2:320,y2:60,stroke:'currentColor','stroke-dasharray':'4 4',opacity:.45});
 add('polyline',{points:samples.map((s,i)=>(2+i*316/48)+','+(60-s.alt*56/90)).join(' '),fill:'none',stroke:'currentColor','stroke-width':2});
 const marker=add('circle',{r:3,fill:'currentColor'});
 b.append(svg,el('p','左端为所选时刻，右端为 24 小时后。虚线以上为地平线上方。','copy'),
  el('p','最高采样点：'+fmt(new Date(best.time))+' · 高度 '+best.alt.toFixed(1)+'°。高度不代表肉眼可见。','copy'));
 const slider=el('input'),readout=el('p',undefined,'copy');
 slider.type='range';slider.min=0;slider.max=48;slider.step=1;slider.value=index;slider.setAttribute('aria-label','选择曲线上的观测时刻');
 const eligible=time=>{
  const remaining=Math.floor(time/60000)*60000-Date.now();
  return remaining>=60000&&remaining<=365*86400000;
 };
 const remind=button('提醒我在此时观测',()=>{
  const i=Number(slider.value),time=samples[i].time;
  if(!eligible(time)){update();return;}
  showReminderEditor(target,time,target.name,()=>showAltitudeTrack(target,back,start,i));
 },'secondary');
 const update=()=>{const i=Number(slider.value),s=samples[i];remind.disabled=!eligible(s.time);remind.textContent=remind.disabled?'提醒仅支持一分钟后至一年内的时刻':'提醒我在此时观测';marker.setAttribute('cx',2+i*316/48);marker.setAttribute('cy',60-s.alt*56/90);readout.textContent=fmt(new Date(s.time))+' · 高度 '+s.alt.toFixed(1)+'° · 太阳高度 '+s.sun.toFixed(1)+'°';slider.setAttribute('aria-valuetext',readout.textContent);};
 slider.oninput=update;update();
 if(target.id!=='Sun'){
  const night=SkyPlanner.nightPeak(samples);
  b.append(el('p','夜间筛选：太阳高度 ≤ −6°，目标高度 ≥ 20°。'+(night?'符合条件时最高的采样点：'+fmt(new Date(night.time))+' · '+night.alt.toFixed(1)+'°。':'这 24 小时没有符合条件的采样点。'),'copy'));
  if(night)b.append(button('选中夜间观测时刻',()=>{slider.value=samples.indexOf(night);update();slider.focus();},'secondary'));
 }
 b.append(slider,readout,button('选中最高采样点',()=>{slider.value=samples.indexOf(best);update();slider.focus();},'secondary'),remind,button('查看所选时刻星图',()=>{stopTrack();offset=samples[Number(slider.value)].time-Date.now();calculate();focus(target,back?.tour?back.back:null);},'primary'),button('返回天体资料',()=>details(target,back),'secondary'));
}
function showObservationShare(target,navigation){
 calculate();
 const time=now(),scope=target.constellation?'星座参考中心':'观测方向';
 const summary=['星野 · '+target.name,'观测时间（UTC）：'+time.toISOString().slice(0,16).replace('T',' '),
  scope+'：方位角 '+bearingText(target.az,target.alt)+'，高度角 '+target.alt.toFixed(1)+'°',
  '方向基于观测者所在地点。'].join('\n');
 const b=openSheet('分享观测信息'),preview=el('textarea');
 preview.value=summary;preview.readOnly=true;preview.rows=5;preview.setAttribute('aria-label','待分享的观测信息');
 b.append(preview,el('p','只分享以上文字，不包含地点、坐标或私人笔记。','copy'));
 if(window.NativeSky&&NativeSky.shareObservation)b.append(button('选择分享应用',()=>NativeSky.shareObservation(summary),'primary'));
 else b.append(button('选中文字以复制',()=>{preview.focus();preview.select();},'secondary'));
 b.append(button('返回天体资料',()=>details(target,navigation),'secondary'));
}
function showDeepPhoto(s,navigation){
 const info=deepPhotoSources[s.id];if(!info)return;
 const b=openSheet(s.name+' · 观测图'),viewport=el('div',undefined,'deep-viewport'),photo=el('img'),status=el('p','正在加载观测图…','copy'),controls=el('div',undefined,'moon-controls'),touches=new Map();
 let view=null;
 viewport.tabIndex=0;viewport.setAttribute('role','group');viewport.setAttribute('aria-label',s.name+'观测图；拖动平移，双指或加减键缩放，0 键复位');
 photo.alt=s.name+'的'+info.band;photo.draggable=false;photo.hidden=true;viewport.append(photo);
 const bounds=()=>{const r=viewport.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width||Math.min(innerWidth-44,576),height:r.height||Math.max(180,Math.min(innerHeight*.52,500))};};
 function paint(){if(!view||!viewport.isConnected||!$('sheet').open)return;const box=bounds();view.resize(box.width,box.height);const r=view.layout();photo.style.width=r.width+'px';photo.style.height=r.height+'px';photo.style.transform='translate('+r.left+'px,'+r.top+'px)';status.textContent=view.zoom.toFixed(1)+'× · 双指放大，拖动查看 · 放大不会增加照片原有分辨率';}
 function zoom(scale,x,y){if(!view)return;view.zoomTo(view.zoom*scale,x,y);paint();}
 function reset(){if(!view)return;view.reset();touches.clear();paint();}
 controls.append(button('−',()=>zoom(1/1.25)),button('＋',()=>zoom(1.25)),button('复位',reset));
 controls.children[0].setAttribute('aria-label','缩小观测图');controls.children[1].setAttribute('aria-label','放大观测图');
 for(const control of controls.children)control.disabled=true;
 b.append(viewport,controls,status,el('p',info.band+' · '+info.source+'。这是望远镜波段观测图，不代表肉眼颜色、实际角直径或天空朝向。来源：'+info.url,'copy'),button('返回天体资料',()=>details(s,navigation),'secondary'));
 const pinch=()=>{const a=[...touches.values()],box=bounds();return a.length<2?null:{x:(a[0][0]+a[1][0])/2-box.left,y:(a[0][1]+a[1][1])/2-box.top,distance:Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])};};
 viewport.onpointerdown=e=>{if(!view)return;e.preventDefault();if(viewport.setPointerCapture)viewport.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);};
 viewport.onpointermove=e=>{if(!view||!touches.has(e.pointerId))return;e.preventDefault();const old=touches.get(e.pointerId),before=pinch();touches.set(e.pointerId,[e.clientX,e.clientY]);if(touches.size>=2)view.gesture(before,pinch());else view.pan(e.clientX-old[0],e.clientY-old[1]);paint();};
 const end=e=>touches.delete(e.pointerId);viewport.onpointerup=end;viewport.onpointercancel=end;viewport.onlostpointercapture=end;
 viewport.onwheel=e=>{e.preventDefault();const box=bounds();zoom(e.deltaY>0?1/1.1:1.1,e.clientX-box.left,e.clientY-box.top);};
 viewport.onkeydown=e=>{if(!view||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0'].includes(e.key))return;e.preventDefault();if(e.key==='0')reset();else if(e.key==='+'||e.key==='=')zoom(1.25);else if(e.key==='-')zoom(1/1.25);else{view.pan(e.key==='ArrowLeft'?32:e.key==='ArrowRight'?-32:0,e.key==='ArrowUp'?32:e.key==='ArrowDown'?-32:0);paint();}};
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(paint):null;if(observer)observer.observe(viewport);else window.addEventListener('resize',paint);
 sheetCleanup=()=>{touches.clear();if(observer)observer.disconnect();else window.removeEventListener('resize',paint);photo.onload=photo.onerror=null;};
 photo.onload=()=>{if(!photo.isConnected||!$('sheet').open)return;const box=bounds();view=SkyPhotoView.create(photo.naturalWidth,photo.naturalHeight,box.width,box.height);if(!view){status.textContent='图片无法显示，请返回后重试。';return;}photo.hidden=false;for(const control of controls.children)control.disabled=false;paint();};
 photo.onerror=()=>{if(status.isConnected)status.textContent='图片加载失败，请返回后重试。';};photo.src=info.file;
}
function showMoonSurface(){showSurface('Moon');}
function showSunSurface(){showSurface('Sun');}
function showJupiterSurface(){showSurface('Jupiter');}
function showSaturnSurface(){showSurface('Saturn');}
function showSurface(bodyId){
 // Resize clears the chart canvas; redraw dirty content before freezing it.
 render();
 const planet=planetSurfaces[bodyId];
 if(!['Sun','Moon','Jupiter','Saturn'].includes(bodyId)&&!planet)return;
 const illumination=planet||bodyId==='Jupiter'?P.state(A.Illumination(bodyId,now())):null;
 const solar=bodyId==='Sun',jovian=bodyId==='Jupiter',saturnian=bodyId==='Saturn',lunar=bodyId==='Moon',name=planet?planet.name:solar?'太阳':jovian?'木星':saturnian?'土星':'月球',time=now(),phase=illumination?illumination.phase:solar||saturnian?180:A.MoonPhase(time),b=openSheet(planet?planet.title:solar?'太阳细节':jovian?'木星大气':saturnian?'土星和光环':'月面细节'),disc=el('canvas'),status=el('p','正在加载纹理…','copy');
 const view={yaw:0,pitch:0,zoom:1,inspect:!solar,emissive:solar,glow:true,...(illumination?{light:illumination.light}:{})},touches=new Map();let loaded=false,pending=false,paintFrame=null,disposed=false,surfacePaused=false,failed=false,inViewport=true,immersive=true;
 $('sheet').classList.add('surface-sheet','surface-immersive');b.className='surface-body';const panel=el('div',undefined,'surface-panel'),stage=el('div',undefined,'surface-stage'),backdrop=el('canvas',undefined,'surface-backdrop'),dock=el('div',undefined,'surface-dock');panel.id='surfaceControls';
 backdrop.setAttribute('aria-hidden','true');backdrop.width=backdrop.height=0;
 if(!ar&&canvas.width>0&&canvas.height>0){const scale=Math.min(1,Math.sqrt(1000000/(canvas.width*canvas.height)));backdrop.width=Math.max(1,Math.floor(canvas.width*scale));backdrop.height=Math.max(1,Math.floor(canvas.height*scale));try{backdrop.getContext('2d').drawImage(canvas,0,0,backdrop.width,backdrop.height);}catch(e){backdrop.width=backdrop.height=0;}}
 galaxyRenderer.release();releaseArtwork();releasePlanetSprites();releaseDeepPhotos();
 const reducedMotion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;let paused=!!reducedMotion?.matches;
 let featureLabels=true,selectedFeature=null,moonMarkers=[],tapStart=null,usedGesture=false;
 disc.width=disc.height=512;disc.className='moon-surface interactive surface-globe';disc.tabIndex=0;disc.setAttribute('aria-label','拖动旋转'+name+'，双指缩放；方向键旋转，加减键缩放，0 键复位');
 const image=new Image(),controls=el('div',undefined,'moon-controls'),feedback=el('p','正在加载纹理…','surface-feedback'),solarRenderer=solar?SkySunSurface.create(image,SkyMoonSurface):null;feedback.setAttribute('role','status');
 const animation=solar?SkySunSurface.motion(seconds=>paint(seconds)):null;
 function paint(seconds=animation?animation.time:0){
  if(disposed||surfacePaused||document.hidden||!loaded||failed||!disc.isConnected||!$('sheet').open)return;
  try{const cssWidth=disc.getBoundingClientRect().width||320,size=touches.size?256:Math.min(1024,Math.max(512,Math.ceil(cssWidth*Math.min(devicePixelRatio||1,2))));
   if(disc.width!==size)disc.width=disc.height=size;
   if(solar)solarRenderer.draw(disc,view,seconds);else if(saturnian)SkySaturn.draw(disc,image,view);else SkyMoonSurface.draw(disc,image,phase,view);
   if(lunar){moonMarkers=featureLabels?SkyMoonFeatures.visible(MOON_FEATURE_DATA,view,cssWidth,cssWidth,phase):[];if(moonMarkers.length){const c=disc.getContext('2d'),density=size/cssWidth;c.save();c.scale(density,density);SkyMoonFeatures.draw(c,moonMarkers,cssWidth,cssWidth,selectedFeature?.id,SkyLabels,view.zoom);c.restore();}}
  }catch(e){failed=true;if(animation)animation.stop();status.textContent=feedback.textContent='表面绘制失败，请重新打开。';feedback.hidden=false;}
 }
 function refreshMotion(){if(!animation)return;if(!disposed&&!surfacePaused&&!document.hidden&&loaded&&!failed&&inViewport&&disc.isConnected&&$('sheet').open&&!paused&&view.glow&&view.zoom<1.8&&!touches.size)animation.start();else animation.stop();}
 function update(){
  if(disposed||failed)return;
  if(illumination)caption.textContent=fmt(time)+' · '+name+'照明 '+(illumination.fraction*100).toFixed(1)+'%'+(view.inspect?' · 浏览照明':' · 相位照明示意');
  if(lunar)caption.textContent=fmt(time)+(view.inspect?' · 地形浏览照明（非实际月相）':' · 月面照明 '+(bodies.find(x=>x.id==='Moon').phase*100).toFixed(1)+'%');
  status.textContent=(illumination?(view.inspect?'表面浏览照明 · 非实时图像':'所选时刻相位照明 · 日光侧为示意'):solar?'太阳纹理与日珥艺术示意 · 非实时'+(paused?' · 动态已暂停':''):jovian?'静态木星大气纹理 · 方向为示意':saturnian?'静态土星纹理 · 光环角度为示意':view.inspect?'地形照明（非实际月相）':'所选时间的月相照明')+' · '+view.zoom.toFixed(1)+'× · 拖动可查看另一侧';
  if(!pending&&!surfacePaused&&!document.hidden){pending=true;paintFrame=requestAnimationFrame(()=>{pending=false;paintFrame=null;paint();});}refreshMotion();
 }
 function zoom(scale){view.zoom=Math.max(1,Math.min(4,view.zoom*scale));update();}
 function reset(){view.yaw=0;view.pitch=0;view.zoom=1;touches.clear();tapStart=null;selectedFeature=null;if(featureMenu){featureMenu.value='';describeFeature();}update();}
 const light=button(solar?'隐藏光晕':illumination?'查看相位照明':view.inspect?'恢复月相照明':'切换地形照明',()=>{
  if(solar){view.glow=!view.glow;light.textContent=view.glow?'隐藏光晕':'显示光晕';light.setAttribute('aria-pressed',String(view.glow));}
  else{view.inspect=!view.inspect;light.textContent=illumination?(view.inspect?'查看相位照明':'切换浏览照明'):view.inspect?'恢复月相照明':'切换地形照明';light.setAttribute('aria-pressed',String(view.inspect));}update();
 },'secondary');light.setAttribute('aria-pressed',String(solar||view.inspect));
 controls.append(button('−',()=>zoom(1/1.25)),button('＋',()=>zoom(1.25)),button('复位',reset));
 controls.children[0].setAttribute('aria-label','缩小'+name);controls.children[1].setAttribute('aria-label','放大'+name);
 const caption=el('p',planet?planet.caption:solar?'太阳表面艺术示意 · 请勿直视真实太阳':jovian?'木星大气艺术示意 · 非实时图像':saturnian?'土星球面和光环 · 非实时示意':fmt(time)+' · 地形浏览照明（非实际月相）','copy surface-caption');stage.append(disc,backdrop,feedback);b.append(caption,stage,panel,dock);panel.append(controls,status);
 const browse=button('显示控件',()=>{if(disposed)return;immersive=!immersive;touches.clear();tapStart=null;usedGesture=true;$('sheet').classList.toggle('surface-immersive',immersive);$('sheet').scrollTop=0;browse.textContent=immersive?'显示控件':'沉浸浏览';browse.setAttribute('aria-pressed',String(immersive));if(immersive&&panel.contains(document.activeElement))browse.focus();update();},'surface-browse');browse.setAttribute('aria-controls',panel.id);browse.setAttribute('aria-pressed','true');const mapped=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'],index=mapped.indexOf(bodyId);
 const previous=button('‹',()=>showSurface(mapped[(index+mapped.length-1)%mapped.length]),'surface-step'),next=button('›',()=>showSurface(mapped[(index+1)%mapped.length]),'surface-step');previous.setAttribute('aria-label','上一个天体');next.setAttribute('aria-label','下一个天体');dock.append(previous,browse,next);
 panel.append(button('返回太阳系图鉴',showAtlas,'secondary'));
 stage.append(el('p',ar?'天体浏览示意 · 非实时相机叠加':'背景为打开时星图 · 天体浏览示意','surface-scene-note'));
 if(solar||lunar||illumination)panel.append(light);
 if(illumination)panel.append(el('p','照明比例和相位角按所选时间离线计算。相位明暗保持在画面同一侧，拖动可浏览纹理；经度、轴向和画面朝向是示意，不能作为真实观测图像。','copy'));
 const motionButton=solar?button(paused?'播放动态效果':'暂停动态效果',()=>{paused=!paused;motionButton.textContent=paused?'播放动态效果':'暂停动态效果';motionButton.setAttribute('aria-pressed',String(!paused));update();},'secondary'):null;
 if(motionButton){motionButton.setAttribute('aria-pressed',String(!paused));panel.append(motionButton);}
 const featureMenu=lunar?el('select'):null,featureInfo=lunar?el('p',undefined,'copy'):null;
 function describeFeature(){if(!featureInfo)return;const f=selectedFeature;featureInfo.textContent=f?f.name+' / '+f.en+' · 月面纬度 '+f.lat.toFixed(2)+'° · 经度 '+f.lon.toFixed(2)+'°（东经为正） · 目录直径 '+f.diameter.toFixed(2)+' km':'点击月面标记，或选择地形居中放大。圆点标注目录参考中心。';}
 if(featureMenu){
  featureMenu.id='moonFeature';featureMenu.setAttribute('aria-label','选择月面地形并居中放大');featureInfo.setAttribute('role','status');
  const placeholder=el('option','选择月面地形并居中放大…');placeholder.value='';featureMenu.append(placeholder);
  for(const f of MOON_FEATURE_DATA){const option=el('option',f.name+' / '+f.en);option.value=String(f.id);featureMenu.append(option);}
  featureMenu.onchange=()=>{selectedFeature=MOON_FEATURE_DATA.find(f=>String(f.id)===featureMenu.value)||null;if(selectedFeature){view.yaw=selectedFeature.lon;view.pitch=selectedFeature.lat;view.zoom=2;view.inspect=true;light.textContent='恢复月相照明';light.setAttribute('aria-pressed','true');}describeFeature();update();};
  const toggle=button('隐藏地形标注',()=>{featureLabels=!featureLabels;toggle.textContent=featureLabels?'隐藏地形标注':'显示地形标注';toggle.setAttribute('aria-pressed',String(featureLabels));update();},'secondary');toggle.setAttribute('aria-pressed','true');
  panel.append(toggle,featureMenu,featureInfo,el('p','40 处 USGS/IAU 月面目录地形。只显示可见且照亮的参考中心。旋转后的视角用于浏览，不代表地球上的观测朝向。','copy'));describeFeature();
 }
 const sourceNotes=el('details',undefined,'surface-notes');sourceNotes.append(el('summary','素材来源与说明'),el('p',planet?planet.name+'纹理：Solar System Scope / INOVE，CC BY 4.0。来源 https://www.solarsystemscope.com/textures/ ，许可 https://creativecommons.org/licenses/by/4.0/ 。原始 2048×1024 图像未修改；颜色经过来源作者调整，部分未测绘区域可能包含补绘。球面照明和旋转用于浏览，不是实时照片或当前观测朝向。金星展示大气云层，并非地表。':solar?'太阳纹理：Solar System Scope / INOVE，CC BY 4.0。来源 https://www.solarsystemscope.com/textures/ ，许可 https://creativecommons.org/licenses/by/4.0/ 。原图未修改。边缘日珥与分层光晕由本应用绘制为可暂停的艺术动画，隐藏光晕时同时隐藏日珥。不是实时太阳图像，也不代表当前日珥、耀斑、黑子或太阳活动。':jovian?'木星大气纹理：Solar System Scope / INOVE，CC BY 4.0。来源 https://www.solarsystemscope.com/textures/ ，许可 https://creativecommons.org/licenses/by/4.0/ 。原图未修改，应用进行球面投影和观察照明绘制。不是当前木星的大红斑经度或实时云层。':saturnian?'土星大气纹理：Solar System Scope / INOVE，CC BY 4.0。来源 https://www.solarsystemscope.com/textures/ ，许可 https://creativecommons.org/licenses/by/4.0/ 。原图未修改，光环由本应用程序绘制。光环开口、朝向、条纹和球体旋转均为浏览示意，不是当前观测视角或实时大气。':'纹理：NASA Scientific Visualization Studio / LRO。可旋转的球面纹理示意，未模拟天平动、月轴倾斜或地形投影阴影；旋转后不是地球上的观测朝向。地形照明用于浏览表面。地形目录：USGS/IAU，来源 https://planetarynames.wr.usgs.gov/Page/MOON/target 。只提供参考中心与目录直径，不显示科学测量边界。','copy'));panel.append(sourceNotes);
 const distance=()=>{const a=[...touches.values()];return a.length>=2?Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]):0;};
 disc.onpointerdown=e=>{e.preventDefault();if(!touches.size){tapStart=[e.clientX,e.clientY];usedGesture=false;}else usedGesture=true;if(disc.setPointerCapture)disc.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);refreshMotion();};
 disc.onpointermove=e=>{if(!touches.has(e.pointerId))return;const old=touches.get(e.pointerId),before=distance();touches.set(e.pointerId,[e.clientX,e.clientY]);
  if(tapStart&&Math.hypot(e.clientX-tapStart[0],e.clientY-tapStart[1])>7)usedGesture=true;
  if(touches.size===1&&!usedGesture)return;
  if(touches.size>=2){usedGesture=true;const after=distance();if(before>0&&after>0)view.zoom=Math.max(1,Math.min(4,view.zoom*after/before));}
  else{const w=disc.getBoundingClientRect().width||320;view.yaw=(view.yaw-(e.clientX-old[0])*180/w/view.zoom+360)%360;view.pitch=Math.max(-85,Math.min(85,view.pitch+(e.clientY-old[1])*180/w/view.zoom));}update();};
 const end=(e,cancelled=false)=>{if(lunar&&!cancelled&&!usedGesture&&touches.size===1&&touches.has(e.pointerId)&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)){const box=disc.getBoundingClientRect(),f=SkyMoonFeatures.pick(moonMarkers,e.clientX-box.left,e.clientY-box.top);if(f){selectedFeature=f;featureMenu.value=String(f.id);describeFeature();}}touches.delete(e.pointerId);if(!touches.size)tapStart=null;update();};disc.onpointerup=e=>end(e);disc.onpointercancel=e=>end(e,true);disc.onlostpointercapture=e=>end(e,true);
 disc.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?1/1.1:1.1);};
 disc.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0'].includes(e.key))return;e.preventDefault();if(e.key==='0'){reset();return;}if(e.key==='+'||e.key==='='){zoom(1.25);return;}if(e.key==='-'){zoom(1/1.25);return;}view.yaw=(view.yaw+(e.key==='ArrowLeft'?-10:e.key==='ArrowRight'?10:0)+360)%360;view.pitch=Math.max(-85,Math.min(85,view.pitch+(e.key==='ArrowUp'?10:e.key==='ArrowDown'?-10:0)));update();};
 function cancelPaint(){if(paintFrame!==null&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(paintFrame);paintFrame=null;pending=false;}
 sheetPause=()=>{surfacePaused=true;touches.clear();cancelPaint();if(animation)animation.stop();if(solarRenderer)solarRenderer.release();SkyMoonSurface.release(image);};
 sheetResume=()=>{if(disposed)return;surfacePaused=false;update();};
 const onResize=()=>{touches.clear();update();},onReducedMotion=()=>{if(reducedMotion.matches&&motionButton){paused=true;motionButton.textContent='播放动态效果';motionButton.setAttribute('aria-pressed','false');update();}};
 const observer=solar&&typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{if(disposed)return;inViewport=entries[0].isIntersecting;refreshMotion();}):null;if(observer)observer.observe(disc);
 if(solar&&reducedMotion?.addEventListener)reducedMotion.addEventListener('change',onReducedMotion);
 window.addEventListener('resize',onResize);
 sheetCleanup=()=>{disposed=true;loaded=false;touches.clear();cancelPaint();if(animation)animation.dispose();if(solarRenderer)solarRenderer.dispose();SkyMoonSurface.release(image);if(observer)observer.disconnect();if(solar&&reducedMotion?.removeEventListener)reducedMotion.removeEventListener('change',onReducedMotion);window.removeEventListener('resize',onResize);image.onload=image.onerror=null;image.src='';disc.width=disc.height=backdrop.width=backdrop.height=0;$('sheet').classList.remove('surface-sheet','surface-immersive');b.className='';invalidateSky();};
 for(const control of [...controls.children,light,...(motionButton?[motionButton]:[])])control.disabled=true;
 image.onload=()=>{if(disposed||!disc.isConnected||!$('sheet').open)return;loaded=true;feedback.hidden=true;for(const control of [...controls.children,light,...(motionButton?[motionButton]:[])])control.disabled=false;update();};
 image.onerror=()=>{failed=true;cancelPaint();if(animation)animation.stop();if(status.isConnected)status.textContent=feedback.textContent='纹理加载失败，请检查安装包。';feedback.hidden=false;};image.src=planet?planet.file:solar?'textures/sun.jpg':jovian?'textures/jupiter.jpg':saturnian?'textures/saturn.jpg':'textures/moon.jpg';
}
function showAtlas(){
 calculate();const b=openSheet('太阳系图鉴'),grid=el('div',undefined,'planet-atlas'),items=[],time=now();
 b.append(el('p',cfg.place+' · '+fmt(time)+'。点击天体查看细节；缩略图使用浏览照明，照明比例按所选时间计算。','copy'),grid);
 for(const id of ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune']){
  const body=byId.get(id),info=planetSurfaces[id],card=button('',()=>showSurface(id),'planet-card'),thumb=el('canvas'),status=el('span','加载缩略图…','atlas-status');
  thumb.width=thumb.height=160;thumb.className='planet-thumb';thumb.setAttribute('aria-hidden','true');card.dataset.body=id;card.setAttribute('aria-label','浏览'+body.name+'细节');
  card.append(thumb,el('b',body.name),el('small',id==='Sun'?'恒星 · 静态纹理':'照明 '+(body.phase*100).toFixed(1)+'%'),el('small',body.alt>=0?'地平线上方 '+body.alt.toFixed(0)+'°':'地平线下 '+Math.abs(body.alt).toFixed(0)+'°'),status);grid.append(card);
  items.push({canvas:thumb,file:info?info.file:'textures/'+id.toLowerCase()+'.jpg',solar:id==='Sun',saturn:id==='Saturn',status});
 }
 const atlas=SkyAtlas.create(items,(item,ok)=>{item.status.textContent=ok?'点击旋转与放大':'缩略图暂不可用 · 点击重试';item.status.classList.toggle('atlas-error',!ok);});
 sheetCleanup=()=>atlas.dispose();sheetPause=()=>atlas.pause();sheetResume=()=>atlas.resume();
}
function listObjects(parent,objects,onView){if(!objects.length){parent.append(el('p','暂无匹配结果。可搜索星座、亮星中文名、英文名或 HIP 编号。','copy'));return;}for(const s of objects){let r=el('div',undefined,'row'),d=el('div');d.append(el('b',s.name),el('small',s.constellation?s.abbr+' · 星座 · 参考中心'+(s.alt>=0?'高度 ':'地平线下 ')+Math.abs(s.alt).toFixed(0)+'°':(s.deepSky?s.designation+' · '+s.type:s.color?s.type:s.con+' · 恒星')+' · '+s.mag.toFixed(1)+' 等 · '+(s.alt>=0?'高度 ':'地平线下 ')+Math.abs(s.alt).toFixed(0)+'°'));d.className='row-summary';const actions=el('div',undefined,'row-actions'),view=button('查看',()=>onView?onView(s,view):details(s)),locate=button('定位',()=>focus(s));view.setAttribute('aria-label','查看'+s.name+'资料');locate.setAttribute('aria-label','在星图中定位'+s.name);actions.append(view,locate);r.append(d,actions);parent.append(r);}}
let catalogSearch=null,lastSearchQuery='',onlyAboveHorizon=false;
$('search').onclick=()=>{
 const b=openSheet('探索天空'),input=el('input'),results=el('div'),searchStatus=el('p',undefined,'copy');
 let composing=false,revision=0,category=null;
 const categories=[['浏览太阳系天体',bodies],['浏览 88 星座',constellations],['浏览梅西耶 110',deepSky]];
 const horizonFilter=button('仅显示地平线上方',()=>{
  onlyAboveHorizon=!onlyAboveHorizon;
  horizonFilter.setAttribute('aria-pressed',String(onlyAboveHorizon));renderSearch();
 },'secondary search-horizon');
 horizonFilter.setAttribute('aria-pressed',String(onlyAboveHorizon));
 searchStatus.setAttribute('role','status');input.placeholder='星座 / English / HIP / M31 / NGC224';
 input.type='search';input.value=lastSearchQuery;input.setAttribute('aria-label','搜索天体');
 const categoryButtons=categories.map(([label,objects])=>button(label,()=>{
  category=category===objects?null:objects;renderSearch();
 },'secondary search-category'));
 b.append(input,horizonFilter,button('🛰 ISS 实时位置',showIss,'secondary'),button('太阳系图鉴',showAtlas,'secondary'),...categoryButtons,searchStatus,results);
 function openResult(target,trigger){
  const nodes=Array.from(b.children),sheet=$('sheet'),position=sheet.scrollTop;
  details(target,{label:'返回搜索结果',back:()=>{
   openSheet('探索天空').append(...nodes);
   trigger.focus({preventScroll:true});sheet.scrollTop=position;
  }});
  sheet.scrollTop=0;
 }
 function search(){category=null;lastSearchQuery=input.value;renderSearch();}
 function renderSearch(){
  const q=lastSearchQuery.trim().toLowerCase(),current=++revision;
  categoryButtons.forEach((control,i)=>control.setAttribute('aria-pressed',String(category===categories[i][1])));
  results.replaceChildren();
  if(category===deepSky)results.append(el('p','110 个梅西耶天体。目录亮度不能保证肉眼可见；请结合高度、天空亮度和观测设备判断。','copy'));
  const candidates=category||(q?(catalogSearch||(catalogSearch=SkySearch.create(catalog))).query(q):[...bodies,...deepSky.filter(s=>s.mag<=5).slice(0,10),...stars.slice(0,15)]);
  const matches=onlyAboveHorizon?candidates.filter(target=>target.alt>=0):candidates;
  const pageSize=category?Math.max(1,matches.length):60;
  let shown=0;
  const more=button('再显示 60 个',()=>{
   if(current!==revision||!more.isConnected)return;
   const previous=shown;appendPage();
   results.querySelectorAll('.row')[previous]?.querySelector('button')?.focus({preventScroll:true});
  },'secondary');
  more.classList.add('search-more');
  function appendPage(){
   more.remove();const end=Math.min(shown+pageSize,matches.length);
   if(onlyAboveHorizon&&!matches.length&&candidates.length){
    results.append(el('p','这些目标在所选观测时刻均位于地平线下。','copy'),button('关闭筛选并显示目标',()=>{
     horizonFilter.click();horizonFilter.focus();
    },'secondary'));
   }else if(q&&!category&&!candidates.length){
    results.append(el('p','没有找到“'+lastSearchQuery.trim()+'”。可试试天体名称、HIP、M 或 NGC 编号。','copy'),button('清空并重新搜索',()=>{
     input.value='';search();input.focus();
    },'secondary'));
   }
   else listObjects(results,matches.slice(shown,end),openResult);
   shown=end;
   searchStatus.textContent=category||q||onlyAboveHorizon?'找到 '+matches.length+' 个结果'+(matches.length>pageSize?'，已显示 '+shown+' 个':''):'';
   if(shown<matches.length){more.textContent='再显示 '+Math.min(60,matches.length-shown)+' 个';results.append(more);}
  }
  appendPage();
 }
 input.addEventListener('compositionstart',()=>{composing=true;});
 input.addEventListener('compositionend',()=>{composing=false;search();});
 input.oninput=event=>{if(!composing&&!event.isComposing)search();};search();
};
function skyTourStops(objects,sunAltitude){
 if(!(sunAltitude<=-6))return [];
 const ranked=objects.filter(s=>s.id!=='Sun'&&!s.constellation&&!s.deepSky&&s.alt>=20&&s.mag<=2&&Number.isFinite(s.az))
  .sort((a,b)=>a.mag-b.mag||b.alt-a.alt);
 const sectors=new Set(),stops=[];
 for(const s of ranked){
  const sector=Math.floor(((s.az+45)%360)/90);
  if(!sectors.has(sector)){stops.push(s);sectors.add(sector);}
 }
 for(const s of ranked){if(stops.length===4)break;if(!stops.includes(s))stops.push(s);}
 return stops.sort((a,b)=>a.az-b.az);
}
function addSkyTour(b,objects,sunAlt){
 b.append(el('h3','此刻的星空导览'));
 const stops=skyTourStops(objects,sunAlt);
 if(!stops.length){b.append(el('p',sunAlt> -6?'等天空再暗一些，回来查看导览。':'当前没有高度至少 20°、视星等不高于 2 的导览目标。','copy'));return;}
 const lines=stops.map((s,i)=>(i+1)+'、'+s.name+'，'+bearingText(s.az,s.alt).replace(' · ','，方位角 ').replace('°','度')+'，高度 '+s.alt.toFixed(0)+' 度。');
 for(const line of lines)b.append(el('p',line,'copy'));
 b.append(button('逐站找星',()=>showTourStop(stops,0),'primary'));
 if(window.NativeSky?.speakGuide&&NativeSky.stopGuide){
  b.append(button('连续朗读导览',()=>NativeSky.speakGuide('按方位角顺序，为你介绍 '+stops.length+' 个天体。'+lines.join('')),'secondary'),button('停止朗读',()=>NativeSky.stopGuide(),'secondary'));
  sheetCleanup=()=>NativeSky.stopGuide();
 }
}
function showTourStop(stops,index){
 const s=stops[index],b=openSheet('逐站找星'),progress='第 '+(index+1)+' / '+stops.length+' 站';
 const line=s.name+'，'+bearingText(s.az,s.alt).replace(' · ','，方位角 ').replace('°','度')+'，高度 '+s.alt.toFixed(0)+' 度。';
 const heading=el('h3',progress+' · '+s.name);heading.tabIndex=-1;
 const back=()=>showTourStop(stops,index);
 b.append(heading,el('p',line,'copy'),button('在星图中定位本站',()=>focus(s,back),'primary'),
  button('查看本站资料',()=>details(s,{label:'返回本站',back,tour:true}),'secondary'));
 if(window.NativeSky?.speakGuide&&NativeSky.stopGuide){
  b.append(button('朗读本站',()=>NativeSky.speakGuide(progress+'。'+line),'secondary'),button('停止朗读',()=>NativeSky.stopGuide(),'secondary'));
  sheetCleanup=()=>NativeSky.stopGuide();
 }
 const previous=button('上一站',()=>showTourStop(stops,index-1),'secondary');
 previous.disabled=index===0;b.append(previous);
 if(index+1<stops.length)b.append(button('下一站',()=>showTourStop(stops,index+1),'secondary'));
 b.append(button('返回此刻可见',showVisible,'secondary'));heading.focus();
}
function showVisible(){calculate();const b=openSheet('此刻可见');b.append(button('查看未来 24 小时计划',showPlanner,'secondary'),el('p',cfg.place+' · '+fmt(now())+'。以下天体位于地平线上方；实际可见性受太阳、云层与光污染影响。','copy'));if(bodies[0].alt> -6)b.append(el('p','当前天空较亮，大多数恒星肉眼不可见。切勿直视太阳。','copy'));addSkyTour(b,catalog,bodies[0].alt);listObjects(b,catalog.filter(s=>s.alt>5&&!s.deepSky&&!s.constellation&&(s.color||s.mag<2)).sort((a,b)=>a.mag-b.mag).slice(0,45));if(bodies[0].alt< -6){b.append(el('h3','位置较高的深空目标'),el('p','部分需要望远镜；目录总星等不能代表肉眼可见。','copy'));listObjects(b,deepSky.filter(s=>s.alt>20&&s.mag<=6.5).sort((a,b)=>a.mag-b.mag).slice(0,15));}}
function issSheetVisible(){return $('sheet').open&&$('sheetTitle').textContent==='国际空间站 · 实时位置'&&issStatus&&issStatus.isConnected;}
function requestIss(){if(chartPaused||document.hidden||issLoading||!canRefreshIss())return;issLoading=true;lastIssRequest=Date.now();rescheduleSky();issStatus.textContent='正在获取空间站位置…';NativeSky.fetchIss();}
function showIss(){
 const b=openSheet('国际空间站 · 实时位置');issStatus=el('div',undefined,'copy');
 b.append(el('p','按需从 Where the ISS at? 获取国际空间站最新位置。换算成你所在位置的方位与仰角在手机内完成，不向该服务发送观测坐标。空间站移动很快，星图只显示短时位置快照，不能据此预测过境、肉眼可见性或安全对准。','copy'),el('p','观测位置：'+cfg.place+'（'+cfg.lat.toFixed(2)+'°, '+cfg.lon.toFixed(2)+'°）','copy'),issStatus);
 if(cfg.place.includes('示例')){issStatus.textContent='请先设置实际观测位置。';b.append(button('设置位置',()=>$('loc').click(),'primary'));return;}
 if(!window.NativeSky||!NativeSky.fetchIss){issStatus.textContent='实时 ISS 位置需在安卓 App 中获取。';return;}
 b.append(button('刷新当前位置',requestIss,'secondary'));requestIss();
}
function nativeIssResult(text){
 issLoading=false;rescheduleSky();if(!issSheetVisible())return;
 try{
  const d=JSON.parse(text),age=Date.now()-d.timestamp;if(!Number.isFinite(d.timestamp)||age< -10000||age>10000)throw Error('stale');
  const q=SkyISS.look(cfg.lat,cfg.lon,d.latitude,d.longitude,d.altitude);
  issSnapshot={id:'ISS',name:'国际空间站',en:'ISS',type:'空间站',timestamp:d.timestamp,az:q.az,alt:q.alt,v:M.vec(q.az,q.alt)};if(selected&&selected.id==='ISS')selected=issSnapshot;invalidateSky();rescheduleSky();
  issStatus.replaceChildren(el('p','数据时间 '+new Date(d.timestamp).toLocaleString()+' · 来源：Where the ISS at? · 仅该时刻位置快照','copy'),el('p','你的天空：方位 '+bearingText(q.az,q.alt)+' · 仰角 '+q.alt.toFixed(1)+'° · 距离 '+q.range.toFixed(0)+' km'+(q.alt<0?' · 当前在地平线下':''),'copy'),el('p','空间站地面投影：纬度 '+d.latitude.toFixed(2)+'° · 经度 '+d.longitude.toFixed(2)+'° · 轨道高度 '+d.altitude.toFixed(0)+' km','copy'));
  if(q.alt>=0)issStatus.append(button('在星图定位此刻快照',()=>{if(!issSnapshot||Date.now()-issSnapshot.timestamp>=12000){nativeIssError('位置快照已过期，请刷新');return;}offset=0;calculate();focus(issSnapshot);},'primary'));
 }catch(e){nativeIssError('空间站数据无效或已过期，请刷新');}
}
function nativeIssError(message){issLoading=false;issSnapshot=null;if(selected&&selected.id==='ISS'){selected=null;$('selection').hidden=true;}invalidateSky();if(issSheetVisible())issStatus.textContent=message;rescheduleSky();}
let weatherStatus=null;
const WEATHER_CACHE_KEY='weatherForecastV1',WEATHER_CACHE_MAX_AGE=3*3600000;
let weatherRequestCoords=null;
function cachedWeather(){
 try{const x=JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY));if(x&&Math.abs(x.lat-cfg.lat)<.00001&&Math.abs(x.lon-cfg.lon)<.00001&&x.data&&Array.isArray(x.data.hours)&&Number.isFinite(x.data.retrieved)&&Date.now()-x.data.retrieved>=0&&Date.now()-x.data.retrieved<WEATHER_CACHE_MAX_AGE)return x.data;}catch(e){}return null;
}
function weatherSheetVisible(){return $('sheet').open&&$('sheetTitle').textContent==='联网观测天气'&&weatherStatus&&weatherStatus.isConnected;}
function showWeather(){
 const b=openSheet('联网观测天气');weatherStatus=el('div',undefined,'copy');weatherRequestCoords=null;
 b.append(el('p','按所设经纬度查询 Open-Meteo 天气模型。只在点击下方按钮时发送坐标；预报从现实时间起算，不随星图穿越时间变化。云量、降水概率和能见度均为预报，不能代表现场天空，也不含光污染或地形遮挡。','copy'),el('p','观测位置：'+cfg.place+'（'+cfg.lat.toFixed(2)+'°, '+cfg.lon.toFixed(2)+'°）','copy'),weatherStatus);
 if(cfg.place.includes('示例')){weatherStatus.textContent='请先设置实际观测位置，避免获取北京示例天气。';b.append(button('设置位置',()=>$('loc').click(),'primary'));return;}
 if(!window.NativeSky||!NativeSky.fetchWeather){weatherStatus.textContent='联网天气需在安卓 App 中查看。';return;}
 b.append(button('获取未来 24 小时预报',()=>{weatherRequestCoords={lat:cfg.lat,lon:cfg.lon};weatherStatus.replaceChildren(el('p','正在获取天气模型…','copy'));NativeSky.fetchWeather(cfg.lat,cfg.lon);},'primary'),button('返回观测计划',showPlanner,'secondary'));
}
function renderWeather(d,cached=false){
 try{
  if(!Array.isArray(d.hours)||d.hours.length<1)throw Error('empty');
  const fmtValue=(v,unit)=>Number.isFinite(v)&&v>=0?Math.round(v)+unit:'暂无';
  weatherStatus.replaceChildren(el('p',(cached?'联网失败，显示上次获取的预报（非实时） · ':'')+'来源：Open-Meteo · 获取于 '+fmt(new Date(d.retrieved))+' · 模型网格 '+Number(d.latitude).toFixed(2)+'°, '+Number(d.longitude).toFixed(2)+'°','copy'),el('p',(cached?'上次模型：':'目前模型：')+'云量 '+fmtValue(d.cloud,'%')+' · 降水 '+(Number.isFinite(d.precipitation)&&d.precipitation>=0?d.precipitation.toFixed(1)+' mm':'暂无')+' · 气温 '+(Number.isFinite(d.temperature)&&d.temperature>-100?d.temperature.toFixed(1)+'°C':'暂无'),'copy'),el('h3','未来时段 · 约每 3 小时'));
  let future=0;for(const row of d.hours){if(!Array.isArray(row)||row.length!==4||!Number.isFinite(row[0])||row[0]<Date.now())continue;const card=el('div',undefined,'planner-card'),visibility=Number.isFinite(row[3])&&row[3]>=0?(row[3]/1000).toFixed(1)+' km':'暂无';card.append(el('b',fmt(new Date(row[0]))),el('p','云量 '+fmtValue(row[1],'%')+' · 降水概率 '+fmtValue(row[2],'%')+' · 模型能见度 '+visibility,'copy'));weatherStatus.append(card);future++;}if(!future)weatherStatus.append(el('p','这份预报已经没有未来时段，请联网重新获取。','copy'));
 }catch(e){weatherStatus.textContent='天气数据暂不可用，请稍后重试。';}
}
function nativeWeatherResult(text){
 if(!weatherSheetVisible())return;
 try{const d=JSON.parse(text);if(!Array.isArray(d.hours)||!d.hours.length||!Number.isFinite(d.retrieved))throw Error('invalid');renderWeather(d);if(weatherRequestCoords)try{localStorage.setItem(WEATHER_CACHE_KEY,JSON.stringify({...weatherRequestCoords,data:d}));}catch(e){}weatherRequestCoords=null;}catch(e){weatherStatus.textContent='天气数据暂不可用，请稍后重试。';}
}
function nativeWeatherError(message){if(!weatherSheetVisible())return;const previous=cachedWeather();if(previous)renderWeather(previous,true);else weatherStatus.textContent=message;weatherRequestCoords=null;}
function moonFilter(checked,onChange){
 const filter=button('仅显示月亮在地平线下的时段',()=>onChange(filter.getAttribute('aria-pressed')!=='true'),'secondary search-horizon');
 filter.setAttribute('aria-pressed',String(checked));return filter;
}
function showSavedPlan(start=now(),selectedId,moonBelow=false,order='earliest'){
 const b=openSheet('收藏天体观测计划');
 b.append(button('返回观测计划',showPlanner,'secondary'),el('p',cfg.place+' · '+fmt(start)+' 起的 24 小时。太阳高度 ≤ −18°、目标高度 ≥ 20°，按 10 分钟估算；天气、月光和光污染会影响实际观测。','copy'));
 const targets=Object.keys(notes).map(id=>byId.get(id)).filter(s=>s?.eq&&!s.constellation);
 if(!targets.length){b.append(el('p','请先在天体资料中收藏恒星或梅西耶天体。','copy'),button('打开搜索',()=>$('search').click(),'secondary'));return;}
 const picker=el('select'),result=el('div');
 picker.setAttribute('aria-label','选择收藏天体');
 const filter=moonFilter(moonBelow,active=>{
  moonBelow=active;filter.setAttribute('aria-pressed',String(active));update();
 });
 const departure=el('input');departure.type='datetime-local';departure.value=SkyReminders.localInput(+start);
 departure.min='1900-01-01T00:00';departure.max='2100-12-31T23:59';departure.setAttribute('aria-label','自定观测开始时间');
 b.append(el('p','按手机本地时间选择开始时间，查看其后 24 小时。','copy'),departure,
  button('按此时刻重新规划',()=>{
   const t=SkyReminders.parseInput(departure.value);
   if(!Number.isFinite(t)||departure.value<departure.min||departure.value>departure.max){toast('请选择有效的本地时间');return;}
   showSavedPlan(new Date(t),picker.value,moonBelow,order);
  },'secondary'),
  button('从现在开始规划',()=>showSavedPlan(new Date(),picker.value,moonBelow,order),'secondary'));
 b.append(filter,button('比较收藏天体',()=>showSavedComparison(start,targets,picker.value,moonBelow,order),'secondary'));
 for(const s of targets){const option=el('option',s.name);option.value=s.id;picker.append(option);}
 if(targets.some(s=>s.id===selectedId))picker.value=selectedId;
 function update(){
  result.replaceChildren();const s=byId.get(picker.value),plan=SkyPlanner.savedTargetPlan(A,cfg.lat,cfg.lon,start,s,moonBelow);
  if(!plan.best){result.append(el('p',moonBelow?'没有同时满足暗夜、目标高度和月亮在地平线下条件的时段。':'没有符合条件的暗夜时段。','copy'));return;}
  for(const window of plan.windows)result.append(el('p',fmt(new Date(window.start))+' — '+fmt(new Date(window.end)),'copy'));
  const best=plan.best;
  result.append(el('p','最高采样点：'+fmt(new Date(best.time))+' · '+best.alt.toFixed(1)+'°','copy'),
   button('定位到推荐时刻',()=>{stopTrack();offset=best.time-Date.now();calculate();focus(s);},'primary'));
  const canRemind=()=>SkyReminders.parseInput(SkyReminders.localInput(best.time))>=Date.now()+60000&&best.time<=Date.now()+365*86400000;
  if(canRemind())result.append(button('提醒我在推荐时刻观测',()=>{
   if(!canRemind()){update();toast('推荐时刻已过或太近，请重新查看计划');return;}
   showReminderEditor(s,best.time,s.name,()=>showSavedPlan(start,s.id,moonBelow,order),'返回收藏天体计划');
  },'secondary'));
 }
 picker.onchange=update;b.append(picker,result);update();
}
function showSavedComparison(start,targets,selectedId,moonBelow=false,order='earliest',minimum=0){
 const b=openSheet('收藏天体比较');
 const options=SkyPlanner.savedTargetPlans(A,cfg.lat,cfg.lon,start,targets,moonBelow);
 const rows=targets.map((target,i)=>({target,plan:options[i]})).filter(row=>row.plan.best)
  .map(row=>({...row,longest:row.plan.windows.reduce((n,w)=>Math.max(n,w.end-w.start),0)}));
 const sort=el('select');sort.setAttribute('aria-label','收藏比较排序');
 for(const [value,label] of [['earliest','最早开始'],['highest','目标最高'],['longest','连续时段最长']]){
  const option=el('option',label);option.value=value;sort.append(option);
 }
 sort.value=order;
 const duration=el('select'),status=el('p',undefined,'copy');
 duration.setAttribute('aria-label','最短连续观测时长');status.setAttribute('role','status');
 for(const value of [0,30,60,120]){
  const option=el('option',value?'至少 '+value+' 分钟':'不限连续时长');option.value=value;duration.append(option);
 }
 duration.value=minimum;
 b.append(button('返回收藏天体计划',()=>showSavedPlan(start,selectedId,moonBelow,order),'secondary'),
  button('查找共同观测时段',()=>showSharedSavedWindows(start,targets,selectedId,moonBelow,order,Number(duration.value),options),'secondary'),
  moonFilter(moonBelow,active=>{showSavedComparison(start,targets,selectedId,active,order,Number(duration.value));b.querySelector('.search-horizon').focus();}),
  el('p',cfg.place+' · '+fmt(start)+' 起的 24 小时。'+'按 10 分钟估算。','copy'));
 if(!rows.length){b.append(el('p',moonBelow?'没有同时满足暗夜、目标高度和月亮在地平线下条件的时段。':'没有符合条件的暗夜时段。','copy'));return;}
 const list=el('div');b.append(sort,duration,status,list);
 let shown=0,visible=[];
 const more=button('显示更多目标',appendPage,'secondary');
 function appendPage(){
  more.remove();
  for(const {target,plan,longest} of visible.slice(shown,shown+20)){
   const card=el('div',undefined,'planner-card'),first=plan.windows[0];
   card.append(el('b',target.name),el('p','首个时段：'+fmt(new Date(first.start))+' — '+fmt(new Date(first.end)),'copy'),
    el('p','最高采样点：'+fmt(new Date(plan.best.time))+' · '+plan.best.alt.toFixed(1)+'°','copy'),
    el('p','最长连续时段：'+Math.round(longest/60000)+' 分钟','copy'),
    button('查看完整时段',()=>showSavedPlan(start,target.id,moonBelow,order),'secondary'));list.append(card);
  }
  shown+=20;if(shown<visible.length)b.append(more);
 }
 function applySort(){
  order=sort.value;
  rows.sort((a,b)=>(order==='highest'?b.plan.best.alt-a.plan.best.alt:order==='longest'?b.longest-a.longest:0)
   ||a.plan.windows[0].start-b.plan.windows[0].start||b.plan.best.alt-a.plan.best.alt);
  visible=rows.filter(row=>row.longest>=Number(duration.value)*60000);
  status.textContent=visible.length+' / '+targets.length+' 个目标符合条件';
  shown=0;list.replaceChildren();appendPage();
  if(!visible.length)list.append(el('p','没有符合时长要求的目标，可降低最短连续时长。','copy'));
 }
 sort.onchange=duration.onchange=applySort;applySort();
}
function showSharedSavedWindows(start,targets,selectedId,moonBelow,order,minimum,plans){
 const b=openSheet('共同观测时段'),picker=el('select'),result=el('div');
 picker.setAttribute('aria-label','共同观测的基准天体');
 for(const target of targets){const option=el('option',target.name);option.value=target.id;picker.append(option);}
 if(targets.some(s=>s.id===selectedId))picker.value=selectedId;
 b.append(button('返回收藏天体比较',()=>showSavedComparison(start,targets,picker.value,moonBelow,order,minimum),'secondary'),
  el('p',cfg.place+' · '+fmt(start)+' 起的 24 小时。选择一个天体，查找可与它在同一时段观测的收藏目标。按 10 分钟估算'+(moonBelow?'，月亮须在地平线下':'')+(minimum?'，每段至少 '+minimum+' 分钟':'')+'。','copy'),picker,result);
 function update(){
  result.replaceChildren();
  const anchor=targets.findIndex(s=>s.id===picker.value),base=plans[anchor]?.windows||[];
  const rows=targets.flatMap((target,i)=>{
   if(i===anchor)return [];
   const common=SkyPlanner.overlapWindows(base,plans[i].windows).filter(w=>w.end-w.start>=minimum*60000);
   return common.length?[{target,common}]:[];
  }).sort((a,b)=>a.common[0].start-b.common[0].start);
  if(!rows.length){result.append(el('p','没有符合条件的共同观测时段。','copy'));return;}
  let shown=0;
  const more=button('显示更多目标',append,'secondary');
  function append(){
   more.remove();
   for(const {target,common} of rows.slice(shown,shown+20)){
    const card=el('div',undefined,'planner-card');
    card.append(el('b',target.name));
    for(const w of common){
     const span=fmt(new Date(w.start))+' — '+fmt(new Date(w.end))+' · '+(w.end-w.start)/60000+' 分钟';
     const preview=button('预览两目标方位',()=>showSharedWindowPreview(w,[targets[anchor],target],
      ()=>showSharedSavedWindows(start,targets,targets[anchor].id,moonBelow,order,minimum,plans)),'secondary');
     preview.setAttribute('aria-label','预览 '+targets[anchor].name+' 与 '+target.name+'：'+span);
     card.append(el('p',span,'copy'),preview);
    }
    result.append(card);
   }
   shown+=20;if(shown<rows.length)result.append(more);
  }
  append();
 }
 picker.onchange=update;update();
}
function showSharedWindowPreview(window,targets,onBack){
 const step=600000,slots=Math.round((window.end-window.start)/step);
 // Use an actual qualifying sample near the middle, rather than a boundary.
 const time=window.start+(Math.floor((slots-1)/2)+.5)*step;
 const r=A.Rotation_EQJ_HOR(new Date(time),observer()).rot,b=openSheet('共同观测星图预览');
 b.append(button('返回共同观测时段',onBack,'secondary'),el('p',cfg.place+' · '+fmt(new Date(time))+'。两个目标使用同一个观测时刻。','copy'));
 for(const s of targets){
  const component=j=>s.eq.reduce((sum,v,i)=>sum+v*r[i][j],0);
  const alt=Math.asin(Math.max(-1,Math.min(1,component(2))))/D;
  const az=(Math.atan2(-component(1),component(0))/D+360)%360;
  const card=el('div',undefined,'planner-card');
  card.append(el('b',s.name),el('p',bearingText(az,alt)+' · 高度 '+alt.toFixed(1)+'°','copy'),
   button('在星图定位'+s.name,()=>{stopTrack();offset=time-Date.now();calculate();focus(s);},'secondary'));
  b.append(card);
 }
}
function showPlanner(){
 const start=now(),plan=SkyPlanner.build(A,cfg.lat,cfg.lon,start),b=openSheet('未来 24 小时观测计划');
 b.append(button('计划观测收藏天体',()=>showSavedPlan(start),'secondary'),button('🛰 ISS 实时位置',showIss,'secondary'),button('联网查看云量和降水',showWeather,'secondary'),button('查看此刻可见天体',showVisible,'secondary'),button('观测提醒',showReminders,'secondary'),button('查看月面细节',showMoonSurface,'primary'),button('月相日历',()=>showMoonCalendar(),'secondary'),el('p',cfg.place+' · '+fmt(start)+' 起。时间均为手机本地时区；实际可见性还受云层、光污染和遮挡影响。','copy'));
 if(cfg.place.includes('示例'))b.append(el('p','当前使用示例位置，请先点顶部位置按钮设置实际经纬度。','copy'));
 const spans=xs=>xs.map(x=>fmt(new Date(x.start))+' — '+fmt(new Date(x.end))).join(' / ');
 b.append(el('h3','暗夜时段'),el('p',plan.dark.length?spans(plan.dark):'未来 24 小时没有太阳低于 −18° 的暗夜时段。','copy'),el('p','暗夜仅按太阳高度判断，不代表无月光。当前月面照明比例 '+(plan.moonFraction*100).toFixed(0)+'%。','copy'));
 b.append(el('h3','月亮在地平线下的暗夜'),el('p',plan.moonBelowDark.length?spans(plan.moonBelowDark):'未来 24 小时没有符合条件的采样时段。','copy'),el('p','太阳高度 ≤ −18° 且月亮中心高度 < 0°，按 10 分钟估算。云层和当地灯光仍会影响观测。','copy'));
 if(offset!==0)b.append(el('p','当前星图处于自选时间，现实天气预报不参与这份历史或未来天体计划。返回现在后可查看天气辅助时段。','copy'));
 if(offset===0&&!cfg.place.includes('示例')){
  const weather=cachedWeather();
  if(weather){
   const hints=SkyPlanner.weatherHints(A,cfg.lat,cfg.lon,weather.hours,Date.now()).filter(x=>x.dark);
   b.append(el('h3','天气辅助观测'),el('p','Open-Meteo 模型 · 获取于 '+fmt(new Date(weather.retrieved))+'。仅比较有预报的时刻：太阳低于 −12°、云量不高于 35%、降水概率不高于 25%、模型能见度至少 5 km 标为较有利；不代表现场天空、光污染或安全预警。','copy'));
   if(!hints.length)b.append(el('p','缓存预报中没有未来夜间时段，请重新获取天气。','copy'));
   for(const x of hints.slice(0,6)){const card=el('div',undefined,'planner-card');card.append(el('b',fmt(new Date(x.time))+' · '+x.label),el('p','云量 '+(x.cloud>=0?x.cloud+'%':'暂无')+' · 降水概率 '+(x.rain>=0?x.rain+'%':'暂无')+' · 模型能见度 '+(x.visibility>=0?(x.visibility/1000).toFixed(1)+' km':'暂无'),'copy'),button('查看该时刻星图',()=>{stopTrack();offset=x.time-Date.now();calculate();$('sheet').close();},'secondary'));b.append(card);}
  }else b.append(el('h3','天气辅助观测'),el('p','尚无此位置近三小时的天气预报。点击上方联网按钮获取；离线天体计划照常可用。','copy'));
 }
 b.append(el('h3','月亮与行星'),el('p','筛选条件：太阳低于 −6°，目标高于 20°。按 10 分钟采样，边界约有 10 分钟误差；推荐时刻是符合条件时的最高采样点。天王星、海王星通常需要光学设备。','copy'));
 for(const target of plan.targets){const s=byId.get(target.id),card=el('div',undefined,'planner-card');card.append(el('b',s.name));if(target.best){card.append(el('p',spans(target.windows),'copy'),el('small','推荐 '+fmt(new Date(target.best.time))+' · 高度 '+target.best.alt.toFixed(0)+'°'),button('查看推荐时刻星图',()=>{stopTrack();offset=target.best.time-Date.now();calculate();focus(s);},'secondary'),button('提醒我观测它',()=>showReminderEditor(s,target.best.time),'secondary'));}else card.append(el('p','未来 24 小时无符合条件的时段。','copy'));b.append(card);}
}
function showMoonCalendar(start=now()){
 const lunar=SkyPlanner.moonCalendar(A,start),b=openSheet('月相日历');
 const dateLabel=d=>d.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
 b.append(el('p',dateLabel(start)+' · '+lunar.stage+' · 月面照明 '+(lunar.fraction*100).toFixed(1)+'%','copy'),el('p','以下列出所选时刻之后的 8 次主要月相，均为手机本地时区。月相发生时刻不代表月亮在当地可见；点击可查看所设位置的月亮方向。','copy'));
 const picker=el('input');picker.type='date';picker.setAttribute('aria-label','月相查询日期');picker.min='1900-01-01';picker.max='2100-12-31';picker.value=new Date(+start-start.getTimezoneOffset()*60000).toISOString().slice(0,10);
 b.append(el('label','选择日期（按手机本地时间中午查询）'),picker,button('查询月相',()=>{const date=new Date(picker.value+'T12:00:00');if(!picker.value||!Number.isFinite(+date)||date.getFullYear()<1900||date.getFullYear()>2100){toast('请选择 1900～2100 年的有效日期');return;}showMoonCalendar(date);},'secondary'),button('回到今天',()=>showMoonCalendar(new Date()),'secondary'));
 for(const event of lunar.events){const card=el('div',undefined,'planner-card');card.append(el('b',event.name),el('p',dateLabel(new Date(event.time)),'copy'),button('查看此时月亮',()=>{stopTrack();offset=event.time-Date.now();calculate();focus(byId.get('Moon'));},'secondary'),button('提醒我这次月相',()=>showReminderEditor(byId.get('Moon'),event.time,'月亮 · '+event.name),'secondary'));b.append(card);}
 b.append(button('返回观测计划',showPlanner,'secondary'));
}
$('tonight').onclick=showPlanner;
$('saved').onclick=()=>{const b=openSheet('观测收藏');const actions=el('div',undefined,'backup-actions');actions.append(button('导出备份',exportBackup),button('导入备份',importBackup));b.append(actions,button('观测提醒',showReminders,'secondary'));const objects=Object.keys(notes).map(id=>byId.get(id)).filter(Boolean);if(!objects.length)b.append(el('p','点击任意天体，在详情中保存收藏和观测笔记。记录保存在本机，可导出 JSON 备份并在其他设备导入。','copy'));else listObjects(b,objects);};
$('loc').onclick=()=>{const b=openSheet('你在哪里看星星？');b.append(el('p','位置决定天空中天体的方向。默认是北京示例位置，请设置你的实际位置。星图在本机计算；只有你主动查看联网天气时，所设经纬度才会发送给 Open-Meteo。','copy'));b.append(button('◎ 使用手机定位',()=>{if(window.NativeSky){NativeSky.locate();toast('正在获取位置，请确保系统定位已开启');$('sheet').close();}else toast('浏览器预览请手动填写位置');},'primary'));let lat=el('input'),lon=el('input');lat.type=lon.type='number';lat.step=lon.step='any';lat.value=cfg.lat;lon.value=cfg.lon;lat.min=-90;lat.max=90;lon.min=-180;lon.max=180;b.append(el('label','纬度（北纬为正，南纬为负）'),lat,el('label','经度（东经为正，西经为负）'),lon,button('保存位置',()=>{const la=Number(lat.value),lo=Number(lon.value);if(!lat.value.trim()||!lon.value.trim()||!Number.isFinite(la)||!Number.isFinite(lo)||Math.abs(la)>90||Math.abs(lo)>180){toast('请输入有效纬度 −90～90、经度 −180～180');return;}if(window.NativeSky&&NativeSky.stopLocation)NativeSky.stopLocation();setPlace(la,lo,la.toFixed(2)+'°, '+lo.toFixed(2)+'°');$('sheet').close();},'primary'));};
$('earlier').onclick=()=>{if(ar)return;offset-=3600000;calculate();};$('later').onclick=()=>{if(ar)return;offset+=3600000;calculate();};$('time').onclick=()=>{if(ar)return;const b=openSheet('穿越时间');b.append(el('p','选择本地日期与时间，查看那一刻的天空。当前 '+fmt(now()),'copy'));const input=el('input');input.type='datetime-local';const date=now();input.value=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);input.min='1900-01-01T00:00';input.max='2100-12-31T23:59';b.append(input,button('前往这一刻',()=>{const t=new Date(input.value);if(!input.value||!Number.isFinite(+t)||t.getFullYear()<1900||t.getFullYear()>2100){toast('请选择 1900～2100 年的有效时间');return;}offset=+t-Date.now();calculate();$('sheet').close();},'primary'),button('返回现在',()=>{offset=0;calculate();$('sheet').close();},'secondary'));};
let updateStatus=null,manualUpdate=false;
function updateSheetVisible(){return $('sheet').open&&$('sheetTitle').textContent==='应用更新'&&updateStatus&&updateStatus.isConnected;}
function maybeCheckUpdate(){
 if(!window.NativeSky||!NativeSky.checkUpdate)return;
 try{const last=Number(localStorage.getItem('updateCheckedAt')||0);if(Date.now()-last<24*3600000)return;localStorage.setItem('updateCheckedAt',String(Date.now()));}catch(e){}
 manualUpdate=false;NativeSky.checkUpdate();
}
function showUpdate(){
 const b=openSheet('应用更新');updateStatus=el('div',undefined,'copy');
 b.append(el('div','STARLIGHT 0.3.61 / 更新','tag'),el('p','可以联网检查 GitHub 上的新版。下载后的 APK 会在本机验证摘要、包名和签名，然后由 Android 系统确认安装；观测记录保留在本机。','copy'),updateStatus);
 if(!window.NativeSky||!NativeSky.checkUpdate){updateStatus.textContent='请在安卓 App 内使用检查更新。';return;}
 if(NativeSky.hasVerifiedUpdate&&NativeSky.hasVerifiedUpdate())b.append(button('安装已下载并验证的版本',()=>NativeSky.installUpdate(),'secondary'));
 b.append(button('检查新版本',()=>{manualUpdate=true;updateStatus.replaceChildren(el('p','正在连接 GitHub 检查版本…','copy'));NativeSky.checkUpdate();},'primary'));
}
function nativeUpdateAvailable(current,latest,size){
 $('help').classList.add('update-available');
 if(!updateSheetVisible()){toast('发现新版 '+latest+'，点击右侧 ? 查看更新');return;}
 updateStatus.replaceChildren(el('p','当前 '+current+' · 新版 '+latest+' · 安装包约 '+(Number(size)/1024/1024).toFixed(1)+' MB','copy'),NativeSky.hasVerifiedUpdate&&NativeSky.hasVerifiedUpdate()?button('打开系统安装界面',()=>NativeSky.installUpdate(),'primary'):button('下载并验证 '+latest,()=>{updateStatus.replaceChildren(el('p','正在下载…','copy'));NativeSky.downloadUpdate();},'primary'));
}
function nativeUpdateCurrent(version){$('help').classList.remove('update-available');if(updateSheetVisible())updateStatus.textContent='当前 '+version+'，已是最新发布版本。';}
function nativeUpdateProgress(value){if(updateSheetVisible())updateStatus.textContent='正在下载并校验：'+Math.max(0,Math.min(100,Number(value)||0))+'%';}
function nativeUpdateReady(version){if(!updateSheetVisible()){toast('新版 '+version+' 已下载并验证，打开 ? → 检查更新后安装');return;}updateStatus.replaceChildren(el('p','已验证 '+version+'。安装时 Android 会请求你确认；若首次安装此来源，请按提示授权后返回点击安装。','copy'),button('打开系统安装界面',()=>NativeSky.installUpdate(),'primary'));}
function nativeUpdatePermission(){if(updateSheetVisible())updateStatus.prepend(el('p','请在系统页面允许此来源安装应用，返回后再次点击“打开系统安装界面”。','copy'));}
function nativeUpdateError(message){if(updateSheetVisible())updateStatus.textContent=message;else if(manualUpdate)toast(message);}
function appendArtControl(parent){
 const label=el('label'),range=el('input');label.textContent='插画亮度 · '+Math.round(cfg.artStrength*100)+'%';label.htmlFor='artStrength';range.id='artStrength';range.type='range';range.min='0';range.max='60';range.step='5';range.value=String(Math.round(cfg.artStrength*100));range.disabled=!cfg.art;range.setAttribute('aria-label','星座插画亮度');
 range.oninput=()=>{cfg.artStrength=Math.max(0,Math.min(.6,Number(range.value)/100));label.textContent='插画亮度 · '+Math.round(cfg.artStrength*100)+'%';invalidateSky();};range.onchange=()=>{range.oninput();save();};
 parent.append(label,range,el('p','放大时插画会逐渐淡出；有对应插画时，选中的星座或恒星所属星座会突出。降低亮度可以让星点和连线更清楚。','copy'));
}
$('help').onclick=()=>{const b=openSheet('把整个星空装进口袋');b.append(el('div','STARLIGHT 0.3.61 / 免费 · 联网观星','tag'),button('检查更新',showUpdate,'secondary'),button(cfg.horizon?'关闭地平遮挡 · 探索下方天体':'开启地平遮挡',()=>{cfg.horizon=!cfg.horizon;save();invalidateSky();$('help').click();},'secondary'),button(cfg.art?'隐藏星座插画':'显示星座插画',()=>{cfg.art=!cfg.art;save();invalidateSky();$('help').click();},'secondary'),button(cfg.galaxy?'隐藏银河摄影':'显示银河摄影',()=>{cfg.galaxy=!cfg.galaxy;save();invalidateSky();$('help').click();},'secondary'),button(cfg.atmosphere?'关闭昼夜大气 · 展示完整星图':'开启真实昼夜大气',()=>{cfg.atmosphere=!cfg.atmosphere;save();invalidateSky();$('help').click();},'secondary'));appendArtControl(b);for(const text of ['右侧「净空」可收起控件，点击「返回」恢复；方向、当前时间和目标仍会保留。系统开启自动旋转后可横屏或竖屏观星。拖动星图探索，双指缩放时目标会随手势中心移动；拖动或双指操作会进入自由探索。点击右侧准星可恢复手机自动跟随，手机背面指向天空。方向传感器需要真机支持，请远离磁性物品。方向由传感器自动计算；齿轮可查看方向状态。','先设置位置。星图默认展示北京示例天空，未设置位置时不能用于当地识星。','默认增强星图在白天也展示恒星，便于探索，不代表肉眼可见；可在此开启昼夜大气模拟。AR 始终使用实际太阳高度控制星点明暗。亮星带有柔和光晕与示意光芒，微弱星点做了屏幕可读性增强；月亮图案使用月面纹理、分级采样和放大示意尺寸，不用于精确月面定位；银河摄影来自 ESO/S. Brunier 的 4000×2000 全景，随地点、时间与视角投影；它是历史长曝光照片，不代表眼前天空或肉眼亮度，照片星点不能点选，识星仍以星表标记为准。不支持该渲染或关闭摄影时显示程序云气；M31、M33、M8、M42 的紫外或红外观测图像会放大叠加，仅供辨认；资料页可打开观测图查看器，双指放大与拖动查看，不代表肉眼颜色、真实大小或朝向；右侧网格按钮显示 J2000 赤道网格与视场圆环；红色虚线为赤道，黄色为 J2000 黄道，绿色为 0h/12h 赤经参考线；赤经、赤纬刻度沿可见网格线标注，缩放会调整疏密，极区减少汇聚的经线；网格采用与恒星相同的坐标变换，不含折射；云量等模型预报可在观测计划页联网查看，不含光污染预测。搜索天体并定位；开启手机指向时会按目标在屏幕上的方位提示方向，目标在画面外时显示边缘箭头。地平线下方的天体以暗色显示，实际天空不可见。','此版本收录 15,598 颗 7 等及更亮的恒星、110 个梅西耶深空目标，计算太阳、月亮与八个地外行星/矮行星。提供 86 个星座连线和北斗七星星群连线，88 个星座均可搜索定位参考中心。','这是独立开发的免费预览版，与 Night Sky 无隶属关系。相机 AR 为实验性的方向传感器叠加，尚不含空间识别、行星 AR 模型、卫星过境预测、云端十亿星库、AI、光污染地图、空间音频或多人同步。手机性能、相机兼容性与方向精度尚待真机测试。','数据：HYG v4.1（CC BY-SA 4.0）；星座连线：johanley（CC0）；星座名称及中心：d3-celestial（BSD 3-Clause）；梅西耶目录：Bretton Wade（MIT，坐标近似 J2000）；天文计算：Astronomy Engine 2.1.19（MIT）。85 个星座插画：Johan Meuris / Stellarium，Free Art License；定位数据：Stellarium，CC BY-SA。插画是艺术示意，不是星座边界；随放大逐渐淡出，选中的星座或亮星所属星座会突出，帮助页可调亮度。银河全景：ESO/S. Brunier，CC BY 4.0；来源 https://www.eso.org/public/images/eso0932a/ ，许可 https://creativecommons.org/licenses/by/4.0/ 。完整许可随源码提供。'])b.append(el('p',text,'copy'));};
function exportBackup(){
 const text=SkyBackup.encode(notes);
 if(window.NativeSky&&NativeSky.exportNotes){NativeSky.exportNotes(text);return;}
 const b=openSheet('复制观测备份'),area=el('textarea');area.value=text;area.readOnly=true;b.append(el('p','复制以下 JSON 并保存为文本文件。','copy'),area);
}
function importBackup(){
 if(window.NativeSky&&NativeSky.importNotes){NativeSky.importNotes();return;}
 const b=openSheet('导入观测备份'),area=el('textarea');area.placeholder='粘贴星野导出的 JSON';b.append(area,button('导入并保留已有记录',()=>nativeImportNotes(area.value),'primary'));
}
function nativeImportNotes(text){
 try{const result=SkyBackup.merge(text,notes,new Set(byId.keys()));localStorage.setItem('notes',JSON.stringify(result.notes));notes=result.notes;$('saved').click();toast('新增 '+result.added+' 条，保留本机 '+result.kept+' 条，跳过 '+result.skipped+' 条');}
 catch(e){toast('导入失败：请使用有效的星野 JSON 备份');}
}
function exitAR(){
 const was=ar||arPending;ar=false;arPending=false;
 if(window.NativeSky&&NativeSky.camera)NativeSky.camera(false);
 if(was){fov=preArFov;tracking=preArTracking;roll=0;if(window.NativeSky)NativeSky.track(tracking);}
 sync();
}
function nativeCameraReady(value,source=2){
 if(!arPending&&!ar)return;
 cameraFov=SkyCameraView.angle(value);cameraFovSource=Number.isFinite(value)&&value>0&&value<170&&(source===0||source===1)?source:2;
 if(calibration.space!=='tangent'){calibration.scale=SkyCameraView.migrate(cameraFov,calibration.scale);calibration.space='tangent';saveCalibration();}
 arPending=false;ar=true;tracking=true;fov=SkyCameraView.apply(cameraFov,calibration.scale).fov;sync();
}
function nativeCameraStopped(message){exitAR();toast(message);}
$('ar').onclick=()=>{
 if(ar||arPending){exitAR();return;}
 if(!window.NativeSky||!NativeSky.camera){toast('相机 AR 需在新版安卓 App 中使用');return;}
 const b=openSheet('实景观星 · 实验功能');b.append(el('p','将手机背面指向天空，星图将叠加在相机预览上。只预览，不拍照、不录音、不上传。标记由位置和方向传感器计算，不是从照片识别天体。','copy'),el('p','请先设置实际位置并远离磁铁。相机视场与指南针可能有偏差，可使用校准。AR 会返回当前时间。切勿对准太阳观测。','copy'),button('开启相机 AR',()=>{
  preArFov=fov;preArTracking=tracking;arPending=true;offset=0;tracking=true;calculate();$('sheet').close();NativeSky.track(true);NativeSky.camera(true);
 },'primary'));
};
function saveCalibration(){localStorage.setItem('calibration',JSON.stringify(calibration));invalidateSky();}
$('calibrate').onclick=()=>{
 const b=openSheet('自动方向状态');b.append(el('p','方向由手机姿态传感器自动确定，并按位置修正磁偏角，无需指定东南西北。旧版保存的方向偏移不再用于星图。','copy'),el('p',sensorAccuracy<2?'传感器报告精度较低。请取下磁性手机壳，远离金属和磁铁，缓慢转动手机后再试。':'传感器正在提供方向；请确保位置设置正确。','copy'));
 if(ar){const input=el('input'),label=el('label','画面宽度校准 '+Math.round(calibration.scale*100)+'%'),info=el('p',undefined,'copy');input.id='cameraWidthScale';input.setAttribute('aria-label','AR 画面宽度校准');input.type='range';input.min=.5;input.max=2;input.step=.02;input.value=calibration.scale;
  const explain=()=>{const result=SkyCameraView.apply(cameraFov,calibration.scale);info.textContent='相机可见水平视场 '+cameraFov.toFixed(1)+'° · '+SkyCameraView.sourceName(cameraFovSource)+'。当前叠加视场 '+result.fov.toFixed(1)+'°'+(result.limited?'（已达到可用范围）':'')+'。自动匹配仍受设备参数、镜头与方向精度影响。';};
  input.oninput=()=>{calibration.scale=SkyCameraView.scale(Number(input.value));calibration.space='tangent';label.textContent='画面宽度校准 '+Math.round(calibration.scale*100)+'%';fov=SkyCameraView.apply(cameraFov,calibration.scale).fov;saveCalibration();explain();};b.append(info,label,input);explain();
 }
 b.append(button('重置相机视场',()=>{calibration={az:0,alt:0,scale:1,space:'tangent'};localStorage.removeItem('calibration');if(ar)fov=SkyCameraView.apply(cameraFov).fov;invalidateSky();$('sheet').close();},'secondary'));
};
resize();sync();calculate();if(!document.hidden&&!chartPaused)skyRuntime.resume();
function nativeAppPaused(){chartPaused=true;skyRuntime.pause();releasePlanetSprites();galaxyRenderer.release();releaseArtwork();releaseSkyTextures();releaseDeepPhotos();clearSkyPointers();if(sheetPause)sheetPause();}
function nativeAppResumed(){chartPaused=false;if(!document.hidden)skyRuntime.resume();invalidateSky();if(sheetResume)sheetResume();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)nativeAppPaused();else nativeAppResumed();});

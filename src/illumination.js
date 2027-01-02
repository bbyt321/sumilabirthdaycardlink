import * as THREE from 'three';
import {countdownText} from './calendar.js';
import {canvasMap} from './festival-art.js';

const palettes={
  birthday:['#39133e','#9f2459','#ffbcdd','#ffe59e'],
  nye:['#131931','#4d3228','#fbeac0','#ffd06a'],
  lny:['#450a1b','#a22125','#fff0bd','#ffbd51'],
  easter:['#17363d','#31605b','#fff6dc','#fac1d4'],
  dragonBoat:['#082d41','#155a5b','#e6ffec','#80e2d3'],
  midAutumn:['#151633','#3e2853','#fff1c5','#ffc979'],
  christmas:['#123a34','#651f31','#fff0d0','#9ee9c8']
};

export function displayMessage(state) {
  const zh=state.language==='zh-Hant';
  const festival=state.active===undefined?state.festival:state.active;
  if(state.finale)return {theme:'birthday',title:zh?'Sumila 生日快樂':'HAPPY BIRTHDAY SUMILA',detail:'— 16/1!'};
  if(state.signal)return {theme:'birthday',title:'SUMILA',detail:zh?'生日快樂！':'HAPPY BIRTHDAY!'};
  if(festival==='birthday')return {theme:'birthday',title:zh?'Sumila 生日快樂！':'HAPPY BIRTHDAY SUMILA!'};
  if(festival==='nye') {
    if(state.midnight<=0)return {theme:'nye',title:zh?'新年快樂！':'HAPPY NEW YEAR!',detail:String(state.year)};
    return {theme:'nye',title:state.midnight<=10?String(state.midnight):state.countdownText??countdownText(state.midnight),
      detail:zh?'跨年倒數':'NEW YEAR COUNTDOWN',timer:true};
  }
  if(festival==='lny')return {theme:festival,title:zh?'恭喜發財':'KUNG HEI FAT CHOI',detail:zh?'新年快樂':'HAPPY LUNAR NEW YEAR'};
  if(festival==='easter')return {theme:festival,title:zh?'復活節快樂！':'HAPPY EASTER!'};
  if(festival==='dragonBoat')return {theme:festival,title:zh?'端午節':'DRAGON BOAT FESTIVAL',animated:true};
  if(festival==='midAutumn')return {theme:festival,title:zh?'中秋節快樂！':'HAPPY MID-AUTUMN!',animated:true};
  if(festival==='christmas')return {theme:festival,title:zh?'聖誕快樂！':'MERRY CHRISTMAS!',animated:true};
  const remaining=state.remaining??state.countdown*86400;
  if(remaining>0) {
    const birthday=state.month===1||state.countdown>0;
    const detail=birthday?(zh?'Sumila 生日倒數':'SUMILA’S BIRTHDAY COUNTDOWN'):(zh?'跨年倒數':'NEW YEAR COUNTDOWN');
    return {theme:birthday?'birthday':'nye',title:state.countdownText??countdownText(remaining),detail,timer:true};
  }
  return null;
}

function star(ctx,x,y,r) {
  ctx.beginPath();
  ctx.moveTo(x,y-r);ctx.lineTo(x+r*.24,y-r*.24);ctx.lineTo(x+r,y);
  ctx.lineTo(x+r*.24,y+r*.24);ctx.lineTo(x,y+r);ctx.lineTo(x-r*.24,y+r*.24);
  ctx.lineTo(x-r,y);ctx.lineTo(x-r*.24,y-r*.24);ctx.closePath();ctx.fill();
}

function artwork(ctx,theme,palette,phase) {
  const [, , ink, accent]=palette;
  for(const x of [66,958]) {
    ctx.save();ctx.translate(x,125);
    ctx.strokeStyle=accent;ctx.fillStyle=accent;ctx.lineWidth=4;
    if(theme==='lny') {
      ctx.beginPath();ctx.ellipse(0,0,26,32,0,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.ellipse(0,0,13,32,0,0,Math.PI*2);ctx.stroke();
      ctx.fillRect(-16,-37,32,7);ctx.fillRect(-16,31,32,7);ctx.fillRect(-2,37,4,19);
    }else if(theme==='midAutumn') {
      ctx.beginPath();ctx.arc(0,0,32,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ffe9af';
      ctx.beginPath();ctx.arc(-10,10,8,0,Math.PI*2);ctx.arc(5,-11,11,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=ink;star(ctx,31,24,8+Math.sin(phase)*4);star(ctx,-30,-26,10);
    }else if(theme==='easter') {
      ctx.beginPath();ctx.ellipse(0,0,23,33,.16,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#785490';ctx.fillRect(-19,-6,39,5);ctx.fillRect(-17,8,37,4);
      ctx.fillStyle=ink;star(ctx,30,-20,10);star(ctx,-31,20,8);
    }else if(theme==='dragonBoat') {
      ctx.beginPath();ctx.moveTo(-37,-4);ctx.quadraticCurveTo(0,37,36,-7);ctx.lineTo(22,-8);
      ctx.lineTo(28,-21);ctx.lineTo(38,-24);ctx.lineTo(32,-35);ctx.lineTo(16,-28);
      ctx.lineTo(12,-9);ctx.closePath();ctx.fill();
      ctx.strokeStyle=ink;ctx.beginPath();
      for(let i=-40;i<=40;i+=4)ctx.lineTo(i,27+4*Math.sin(i*.13-phase));
      ctx.stroke();
    }else if(theme==='christmas') {
      ctx.beginPath();ctx.moveTo(0,-37);ctx.lineTo(20,-8);ctx.lineTo(12,-8);ctx.lineTo(27,14);
      ctx.lineTo(18,14);ctx.lineTo(35,35);ctx.lineTo(-35,35);ctx.lineTo(-18,14);
      ctx.lineTo(-27,14);ctx.lineTo(-12,-8);ctx.lineTo(-20,-8);ctx.closePath();ctx.fill();
      ctx.fillStyle=ink;star(ctx,0,-38,9);
      for(let i=0;i<3;i++)star(ctx,(i%2?-1:1)*(9+i*4),i*13-9,3+2*Math.sin(phase+i));
    }else if(theme==='birthday') {
      ctx.beginPath();ctx.moveTo(0,33);ctx.bezierCurveTo(-52,0,-25,-39,0,-17);
      ctx.bezierCurveTo(25,-39,52,0,0,33);ctx.fill();
      ctx.fillStyle=ink;star(ctx,-28,-34,10);star(ctx,31,27,9);
    }else {
      star(ctx,0,0,32);star(ctx,23,-25,11);star(ctx,-26,26,9);
    }
    ctx.restore();
  }
}

export function facadeShow(scene,landmarks) {
  const map=canvasMap(1024,256), ctx=map.image.getContext('2d');
  const mode={value:0},pulse={value:0},warm={value:0},scroll={value:0};
  const roofs=['Two International Finance Centre','Bank of China Tower','The Center','New Wing',
    'International Commerce Centre','M+','Hong Kong Cultural Centre'].map(key=>landmarks[key]).filter(Boolean);
  const geometry=new THREE.CylinderGeometry(24,.8,1120,7,1,true).translate(0,560,0);
  const beams=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({
    blending:THREE.AdditiveBlending,transparent:true,opacity:.36,side:THREE.DoubleSide,depthWrite:false,
    fog:false,toneMapped:false,forceSinglePass:true
  }),roofs.length);
  beams.visible=false;beams.frustumCulled=false;scene.add(beams);
  const colors=[0x3dffae,0xfd4293,0xffd466,0x40dfff,0x6d7dff,0x45ffa5,0xf755a0].map(v=>new THREE.Color(v));
  const matrix=new THREE.Matrix4(),euler=new THREE.Euler();
  let previous='',display=null,lastDrawn=null,lastStep=-1;

  function draw(time) {
    const step=display?.animated?Math.floor(time*3)%24:0;
    if(display===lastDrawn&&step===lastStep)return;
    lastDrawn=display;lastStep=step;
    const key=display?`${display.theme}|${display.title}|${display.detail}|${step}`:'';
    if(previous===key)return;
    previous=key;
    mode.value=display?4:0;
    if(!display){ctx.clearRect(0,0,1024,256);map.needsUpdate=true;return;}
    const {theme,title,detail,timer}=display;
    const palette=palettes[theme], [top,bottom,ink,accent]=palette;
    const bg=ctx.createLinearGradient(0,0,1024,256);
    bg.addColorStop(0,top);bg.addColorStop(1,bottom);
    ctx.fillStyle=bg;ctx.fillRect(0,0,1024,256);
    ctx.fillStyle=accent;ctx.globalAlpha=.52;
    for(let x=18;x<1024;x+=19){ctx.fillRect(x,17,9,3);ctx.fillRect(x,236,9,3);}
    ctx.globalAlpha=1;
    artwork(ctx,theme,palette,step*Math.PI/12);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink;
    ctx.shadowColor=accent;ctx.shadowBlur=8;
    ctx.font=timer?'900 127px monospace':`900 ${detail?84:96}px sans-serif`;
    ctx.fillText(title,512,detail?108:132,790);
    ctx.shadowBlur=0;
    if(detail){ctx.font='bold 33px sans-serif';ctx.fillStyle=accent;ctx.fillText(detail,512,198,790);}
    map.needsUpdate=true;
  }

  return {
    texture:map,
    uniforms:{festivalMap:{value:map},festivalMode:mode,festivalPulse:pulse,festivalWarm:warm,festivalScroll:scroll},
    message(state,time){
      display=displayMessage(state);
      const festival=state.active===undefined?state.festival:state.active;
      warm.value=festival==='lny'?1:festival==='nye'?.62:0;
      draw(time);
    },
    update(time,beat){
      if(display?.animated)draw(time);
      beams.visible=beat>=0;
      pulse.value=beams.visible?.4+.6*Math.pow(1-beat%1,2):0;
      if(!beams.visible)return;
      beams.material.opacity=.19+pulse.value*.31;
      for(let i=0;i<roofs.length;i++){
        const [x,z,y]=roofs[i];
        const tilt=z<0?1:-1;
        matrix.makeRotationFromEuler(euler.set(tilt*(.92+.32*Math.sin(.39*beat+i)),0,Math.cos(beat*.51+i*1.31)*.94));
        beams.setMatrixAt(i,matrix.setPosition(x,y,z));
        beams.setColorAt(i,colors[(i+Math.floor(beat/4))%colors.length]);
      }
      beams.instanceMatrix.needsUpdate=true;
      if(beams.instanceColor)beams.instanceColor.needsUpdate=true;
    }
  };
}

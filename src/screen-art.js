import glyphs from '../assets/screen-glyphs.json' with {type:'json'};

// Two channels, each with a street wall, a panorama, a rotated tower and
// short versions for signs too small to resolve a full line of text.
export const screenSize=[1536,1024];
// Wall coordinates run from top left to bottom right. Portrait art is packed
// sideways. Inset both ends to avoid blending with the neighbouring signs.
export const screenShader=`
  vec2 screenUV(vec2 p,float channel,vec4 rect){
    vec2 pixel=rect.xy+vec2(channel*768.,0.)+2.+clamp(p,0.,1.)*(rect.zw-4.);
    return vec2(pixel.x/1536.,1.-pixel.y/1024.);
  }
  vec3 screenInk(sampler2D atlas,vec2 p,float channel,float aspect,bool detailed){
    bool tower=aspect<.5;
    bool wide=aspect>2.6;
    vec2 q=tower?vec2(1.-p.y,p.x):p;
    vec4 rect=tower?vec4(0.,752.,768.,144.):wide?vec4(0.,544.,768.,208.):vec4(0.,0.,768.,544.);
    vec4 small=tower?vec4(256.,896.,512.,128.):vec4(0.,896.,256.,128.);
    return texture2D(atlas,screenUV(q,channel,detailed?rect:small),-.65).rgb;
  }
`;
const colors={
  birthday:['#390941','#8d184f','#ffcc54','#ff5b96'],
  nye:['#080e37','#392356','#ffce56','#ff763d'],
  lny:['#610319','#c01026','#ffcd47','#ff613c'],
  easter:['#233356','#13605e','#ffb4d9','#61e3d1'],
  dragonBoat:['#072553','#006565','#ffe471','#20dfbd'],
  midAutumn:['#0b133e','#462475','#ffca53','#ff8456'],
  christmas:['#032f36','#086456','#ffcf68','#ff3357'],
  junk:['#150d43','#962040','#ffcd58','#ff482d'],
  clock:['#001a3e','#004e90','#65f4ff','#158aff'],
  ferry:['#003133','#007566','#ffd05e','#28e7b0'],
  lights:['#130946','#411180','#ffcf57','#ff3694'],
  sea:['#041251','#004b9f','#65fff1','#119bea']
};
const white='#fffaf0';
const paths=new Map();
function path(ctx,color,d){
  if(!paths.has(d))paths.set(d,new Path2D(d));
  ctx.fillStyle=color;ctx.fill(paths.get(d));
}

// Paths from scripts/screen-glyphs.py use a common 1000-unit em and Y-up.
// Fit the union of actual ink bounds, including the taller Chinese characters.
function type(ctx,label,x,y,width,height,color=white){
  const letters=[];
  let advance=0,left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity;
  for(const char of label.toUpperCase().replaceAll('！','!')){
    if(char===' '){advance+=220;continue;}
    const [step,x0,y0,x1,y1,d]=glyphs[char];
    left=Math.min(left,advance+x0);right=Math.max(right,advance+x1);
    bottom=Math.min(bottom,y0);top=Math.max(top,y1);
    letters.push([advance,d]);advance+=step;
  }
  const k=Math.min(width/(right-left),height/(top-bottom));
  ctx.save();ctx.translate(x-k*(left+right)/2,y+k*(top+bottom)/2);ctx.scale(k,-k);
  let pen=0;
  for(const [offset,d] of letters){ctx.translate(offset-pen,0);path(ctx,color,d);pen=offset;}
  ctx.restore();
}

// Seven bevelled bars with fixed advances prevent the clock jumping at 11:11.
const segments=[
  'M2 1L3 0H13L14 1L12 4H4Z','M15 2L16 3V12L14 14L12 12V5Z',
  'M14 15L16 17V26L15 27L12 24V17Z','M2 28L4 25H12L14 28L13 29H3Z',
  'M2 15L4 17V24L1 27L0 26V17Z','M1 2L4 5V12L2 14L0 12V3Z',
  'M3 14.5L5 12.5H11L13 14.5L11 16.5H5Z'
];
const masks=[63,6,91,79,102,109,125,7,127,111];
function digits(ctx,value,x,y,w,h,accent){
  const width=value.length*20-(value.split(':').length-1)*12-4;
  const k=Math.min(w/width,h/29);
  ctx.save();ctx.translate(x-width*k/2,y-14.5*k);ctx.scale(k,k);
  for(const char of value){
    if(char===':'){
      path(ctx,accent,'M0 7H4V11H0ZM0 18H4V22H0Z');ctx.translate(8,0);
    }else{
      for(let i=0;i<7;i++)if(masks[char]&(1<<i))path(ctx,white,segments[i]);
      ctx.translate(20,0);
    }
  }
  ctx.restore();
}

const sparkle='M50 0Q54 45 100 50Q54 55 50 100Q46 55 0 50Q46 45 50 0Z';
function motif(ctx,theme,x,y,size,palette){
  const [dark,,gold,pop]=palette;
  ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/100,size/100);
  const draw=(color,d)=>path(ctx,color,d);
  const circle=(cx,cy,r,color)=>{ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();};
  if(theme==='birthday'){
    for(const dx of [26,50,74]){
      ctx.save();ctx.translate(dx,0);
      draw(gold,'M0 0C-1 5 -12 16 0 19C10 19 8 10 0 0Z');
      draw(white,'M-4 22H4V45H-4Z');draw('#38e3de','M-4 27L4 23V29L-4 33Z');ctx.restore();
    }
    draw(pop,'M10 50Q10 39 22 39H78Q90 39 90 50V88H10Z');
    draw(gold,'M10 71H90V79H10ZM2 88H98L92 96H8Z');
    draw(white,'M10 58V49Q10 37 23 37H77Q90 37 90 49V56Q82 68 74 56T58 56T42 56T26 56T10 58Z');
    for(const dx of [24,50,76])circle(dx,46,3,'#ff7d47');
  }else if(theme==='gift'){
    draw('#30dfca','M30 11L50 28L70 11L82 22L61 36H39L18 22Z');
    draw(pop,'M11 41H89V92H11Z');draw(white,'M6 34H94V51H6Z');
    draw(dark,'M11 51H89V57H11Z');draw(gold,'M42 32H58V92H42Z');
  }else if(theme==='junk'){
    circle(51,43,40,gold);
    draw(dark,'M3 69H97L81 86H20ZM54 4H58V70H54ZM82 22H85V70H82ZM26 29H29V70H26Z');
    draw(pop,'M52 8L28 21L26 33L52 29ZM52 32L27 36L23 49L52 46ZM52 49L23 52L19 65H52ZM80 25L64 31L62 43H80ZM80 46H62L60 65H80ZM24 33L12 40L7 65H16Z');
    draw(white,'M3 89H97L82 93H18Z');
  }else if(theme==='ferry'||theme==='dragonBoat'){
    draw(gold,'M1 66H99L84 84H16Z');
    if(theme==='ferry'){
      draw(white,'M10 62V43H19V26H45V13H55V26H81V43H90V62Z');
      draw(dark,'M26 33H74V41H26ZM17 49H83V57H17Z');
      for(let i=0;i<5;i++){ctx.fillStyle=white;ctx.fillRect(29+i*10,31,3,27);}
    }else draw(pop,'M72 68L68 36L86 14L85 29L98 36L96 48L82 44L91 68ZM12 66L4 39L29 66Z');
    draw(pop,'M0 88Q13 79 25 88T50 88T75 88T100 88V96H0Z');
  }else if(theme==='midAutumn'||theme==='sea'){
    circle(50,43,37,gold);
    draw(pop,'M0 68Q25 90 49 58T100 46Q77 49 65 73T0 68Z');
    draw(white,'M1 80Q43 103 70 76L98 55Q56 122 1 80Z');
  }else if(theme==='lny'){
    circle(50,48,38,gold);draw(pop,'M48 10Q7 45 48 86Q32 49 48 10M52 10Q93 45 52 86Q68 49 52 10');
    draw(white,'M30 5H70V14H30ZM30 81H70V89H30ZM46 88H54V100H46Z');
  }else if(theme==='christmas'){
    draw(gold,'M50 2L70 35H62L81 59H72L93 85H7L28 59H19L38 35H30Z');
    for(const [a,b] of [[42,30],[60,50],[34,68],[68,73]])circle(a,b,6,pop);
  }else if(theme==='easter'){
    draw(gold,'M15 61C15 22 39 5 50 5S85 22 85 61A35 35 0 0 1 15 61Z');
    draw(pop,'M15 53L32 42L50 53L68 42L85 53V68L68 57L50 68L32 57L15 68Z');
  }else if(theme==='clock'){
    circle(50,50,45,gold);circle(50,50,36,dark);
    draw(white,'M45 19H55V46L77 56L72 65L45 53Z');
  }else{
    for(let i=0;i<14;i++){
      ctx.save();ctx.translate(50,50);ctx.rotate(Math.PI*i/7);
      draw(i%2?pop:gold,'M-3 12L-2 47H2L3 12Z');ctx.restore();
    }
    circle(50,50,7,white);
  }
  ctx.restore();
}

function background(ctx,theme,w,h,palette){
  const [dark,base,gold,pop]=palette;
  const gradient=ctx.createLinearGradient(0,0,w,h);
  gradient.addColorStop(0,base);gradient.addColorStop(.53,dark);gradient.addColorStop(1,base);
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  const unit=Math.min(w,h);
  ctx.fillStyle=pop;ctx.fillRect(0,0,w,unit*.033);ctx.fillRect(0,h-unit*.033,w,unit*.033);
  if(theme!=='birthday')return;
  for(let i=0;i<24;i++){
    const u=(i*37%101)/101;
    ctx.save();
    if(w<h)ctx.translate((i%2?.96:.04)*w,(.03+u*.94)*h);
    else ctx.translate((.03+u*.94)*w,(i%2?.91:.09)*h+Math.sin(i*7)*unit*.035);
    ctx.rotate(i*1.7);ctx.scale(unit/400,unit/400);
    if(i%4===0){ctx.scale(.25,.25);ctx.translate(-50,-50);path(ctx,gold,sparkle);}
    else{ctx.fillStyle=[gold,pop,'#52ead6',white][i%4];ctx.fillRect(-4,-8,8,16);}
    ctx.restore();
  }
}

const units={en:['DAYS','HOURS','MINS','SECS'],zh:['日','時','分','秒']};
function panel(ctx,show,zh,wide){
  const {theme,title,detail,timer}=show;
  const palette=colors[theme], gold=palette[2], h=wide?208:544;
  const cake=theme==='birthday',clock=theme==='clock';
  background(ctx,theme,768,h,palette);
  if(timer&&title.includes(':')){
    const top=cake?(zh?'SUMILA 生日':'SUMILA’S BIRTHDAY'):(zh?'跨年':'NEW YEAR');
    const caption=zh?'倒數':'COUNTDOWN';
    if(wide){
      motif(ctx,theme,78,105,126,palette);
      motif(ctx,cake?'gift':theme,690,105,126,palette);
      type(ctx,detail,384,49,448,41,gold);
      digits(ctx,title,384,124,472,108,gold);
    }else{
      motif(ctx,theme,103,154,150,palette);
      motif(ctx,cake?'gift':theme,665,154,150,palette);
      type(ctx,top,384,121,394,63,gold);type(ctx,caption,384,188,390,60);
      ctx.fillStyle='#160d2b';ctx.fillRect(0,255,768,182);
      digits(ctx,title,384,326,708,132,gold);
      (zh?units.zh:units.en).forEach((unit,i)=>type(ctx,unit,384+(i-1.5)*188.8,411,120,29,gold));
    }
    return;
  }
  if(clock||timer){
    motif(ctx,theme,wide?108:103,h*.47,wide?130:146,palette);
    motif(ctx,theme,wide?660:665,h*.47,wide?130:146,palette);
    digits(ctx,title,384,h*.41,wide?386:396,h*.58,gold);
    type(ctx,detail,384,h*.823,wide?422:690,h*.15,gold);
    return;
  }
  if(wide){
    motif(ctx,theme,93,104,156,palette);
    const full=detail?`${title} ${detail}`:title;
    if(cake&&title!=='SUMILA'){
      type(ctx,zh?'生日快樂！':'HAPPY BIRTHDAY',467,56,488,55,gold);
      type(ctx,`SUMILA${detail?' '+detail:'!'}`,467,134,540,77);
    }else if(detail){
      type(ctx,title,467,77,540,86);type(ctx,detail,467,157,522,44,gold);
    }else type(ctx,full,467,104,540,132);
    return;
  }
  if(cake){
    motif(ctx,theme,102,141,145,palette);motif(ctx,'gift',667,141,145,palette);
    type(ctx,zh?'生日快樂！':'HAPPY',384,117,378,89,gold);
    if(!zh)type(ctx,'BIRTHDAY',384,213,494,82,gold);
    type(ctx,title.endsWith('!')||title.endsWith('！')?'SUMILA!':'SUMILA',384,zh?277:336,695,133);
    if(detail?.startsWith('—'))type(ctx,detail,384,zh?406:446,390,57,gold);
    return;
  }
  motif(ctx,theme,384,143,226,palette);
  const pieces=title.split(' ');
  if(!detail&&pieces.length>1){
    type(ctx,pieces.slice(0,-1).join(' '),384,316,690,100,gold);
    type(ctx,pieces.at(-1),384,443,686,120);
  }else{
    type(ctx,title,384,detail?336:386,694,detail?118:161);
    if(detail)type(ctx,detail,384,455,655,76,gold);
  }
}

function tower(ctx,show,zh){
  const {theme,title,detail,timer}=show,palette=colors[theme];
  const cake=theme==='birthday',gold=palette[2];
  background(ctx,theme,144,768,palette);
  motif(ctx,theme,72,76,118,palette);
  motif(ctx,cake?'gift':theme,72,692,118,palette);
  if(timer||theme==='clock'){
    const parts=title.split(':'),step=parts.length===4?111:169;
    parts.forEach((part,i)=>{
      const y=384+(i-(parts.length-1)/2)*step;
      digits(ctx,part,72,y-13,110,step-31,gold);
      if(parts.length===4)type(ctx,(zh?units.zh:units.en)[i],72,y+42,110,22,gold);
    });
    return;
  }
  const caption=cake?'SUMILA':title.replace(/[！! ]/g,'');
  if(cake)type(ctx,zh?'生日快樂':'HAPPY BIRTHDAY',72,156,134,22,gold);
  const step=Math.min(103,(cake?400:462)/caption.length);
  [...caption].forEach((char,i)=>type(ctx,char,72,384+step*(i-(caption.length-1)/2),114,step*.85));
  if(detail)type(ctx,detail,72,604,129,32,gold);
}

// Keep a bold silhouette at phone-scale distances. Full copy takes over
// automatically when the camera approaches or the player zooms in.
function distant(ctx,show,zh){
  const {theme,title,timer}=show, palette=colors[theme];
  ctx.fillStyle=palette[1];ctx.fillRect(0,0,768,128);
  const parts=title.split(':');
  const i=Math.max(0,parts.findIndex(v=>Number(v)>0));
  const unit=zh?units.zh[i]:units.en[i][0];
  if(timer&&parts.length===4){
    digits(ctx,parts[i],83,64,143,104,palette[2]);
    type(ctx,unit,190,64,78,86,palette[2]);
  }else if(timer||theme==='clock')digits(ctx,title,128,64,236,108,palette[2]);
  else if(theme==='birthday')type(ctx,'SUMILA',128,64,230,94);
  else if(theme==='junk')type(ctx,zh?'香港':'HK',128,64,227,101);
  else motif(ctx,theme,128,64,121,palette);
  ctx.save();ctx.translate(768,0);ctx.rotate(Math.PI/2);
  motif(ctx,theme,64,68,116,palette);
  if(timer||theme==='clock'){
    digits(ctx,timer?parts[i]:parts[0],64,parts.length>1?195:256,114,113,palette[2]);
    if(parts.length===4)type(ctx,unit,64,315,100,95,palette[2]);
    if(parts.length===2)digits(ctx,parts[1],64,317,114,113,palette[2]);
  }else{
    const name=theme==='birthday'?'SUMILA':theme==='nye'?'NY':zh?'香港':'HK';
    [...name].forEach((char,j)=>type(ctx,char,64,256+(j-(name.length-1)/2)*(name.length>2?47:112),108,name.length>2?42:94));
  }
  motif(ctx,theme==='birthday'?'gift':theme,64,444,116,palette);
  ctx.restore();
}

export function paintScreens(ctx,program){
  const {primary,secondary,zh}=program;
  for(const [i,show] of [primary,secondary].entries()){
    ctx.save();ctx.translate(768*i,0);
    panel(ctx,show,zh,false);
    ctx.translate(0,544);panel(ctx,show,zh,true);
    ctx.save();ctx.translate(768,208);ctx.rotate(Math.PI/2);tower(ctx,show,zh);ctx.restore();
    ctx.translate(0,352);distant(ctx,show,zh);
    ctx.restore();
  }
}

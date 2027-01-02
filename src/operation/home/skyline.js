import {canvasMap} from '../../festival-art.js';
import {layout} from '../../layout.js';
import {MAP_SCALE,mapPosition} from '../../map-scale.js';

const fallbackDoor=mapPosition(567,-549);
const [,centralX,centralZ]=layout.points.travel[0];

// Local -Z looks from the Kowloon lobby towards Central Pier. Share this
// transform with the fireworks so their launch sites line up with the skyline.
export function viewpoint(door) {
  const x=door.x ?? fallbackDoor.x, z=door.z ?? fallbackDoor.z;
  const yaw=Math.atan2(x-centralX,z-centralZ);
  const c=Math.cos(yaw), s=Math.sin(yaw);
  return {x,z,yaw,c,s};
}

// Project just the higher rooflines into an angular panorama at entry. Keep
// the lit windows in the brightest colour range for the night shader.
export function skyline(blocks,view) {
  const width=3072, height=384, scale=width/3.6;
  const towers=[];
  for(let id=0;id<blocks.length;id++){
    const [h,poly]=blocks[id];
    if(h<48)continue;
    const dx=poly[0]-view.x, dz=poly[1]-view.z;
    const dist=Math.hypot(dx,dz), sourceDistance=dist/MAP_SCALE;
    // Keep the same band of districts in the panorama as the map shrinks.
    if(sourceDistance<840 || sourceDistance>3650)continue;
    let lo=Infinity,hi=-Infinity;
    for(let i=0;i<poly.length;i+=2){
      const a=poly[i]-view.x, b=poly[i+1]-view.z;
      const bearing=Math.atan2(view.c*a-view.s*b,-view.s*a-view.c*b);
      lo=Math.min(lo,bearing);hi=Math.max(hi,bearing);
    }
    if(hi< -1.8 || lo>1.8 || hi-lo> .22)continue;
    const w=Math.max(3,(hi-lo)*scale);
    const size=Math.round(scale*h/dist);
    towers.push({id,x:Math.round(width/2+lo*scale),w:Math.round(w),size,sourceDistance});
  }
  towers.sort((a,b)=>b.sourceDistance-a.sourceDistance);
  return canvasMap(width,height,(ctx,w,h)=>{
    let seed=161;
    function random() {
      seed=seed*16807%2147483647;
      return seed/2147483647;
    }
    for(let layer=0;layer<3;layer++){
      ctx.fillStyle=['#899eaf','#668698','#4a7486'][layer];
      ctx.beginPath();ctx.moveTo(0,h);
      for(let x=0;x<=w;x+=6){
        const y=127-24*layer+33*Math.sin(x*.012+layer)+13*Math.sin(x*.046)+22*Math.cos(x*.021)+random()*5;
        ctx.lineTo(x,h-y);
      }
      ctx.lineTo(w,h);ctx.fill();
    }
    const facades=['#3f6175','#7a96a7','#47788f','#758994','#618ba5','#48718b'];
    const neon=['#68efeb','#ff80a6','#ffd689','#95cbff','#e3abff'];
    for(const {x,w:span,size,id,sourceDistance} of towers){
      const base=h-9-Math.min(33,(sourceDistance-840)*.013);
      const top=base-size,edge=Math.floor(span*.23);
      ctx.fillStyle=facades[id%facades.length];ctx.fillRect(x,top,span,size+5);
      ctx.fillStyle='#152d4899';ctx.fillRect(x,top,edge,size+5);
      ctx.fillStyle='#c3d6d7';ctx.fillRect(x+span-1,top,1,size+4);
      const step=sourceDistance>2200?2.5:3.6;
      for(let row=top+3;row<base;row+=step){
        ctx.fillStyle='#13334a66';ctx.fillRect(x,row,span,step*.64);
        for(let i=x+1;i<x+span-2;i+=3.75){
          if(random()>.31)continue;
          ctx.fillStyle=random()>.44?'#ffdda2':'#b0e4ff';ctx.fillRect(i,row,2.6,step*.44);
        }
      }
      if(size>68){
        ctx.fillStyle=neon[id%neon.length];ctx.fillRect(x,top,span,1.9);
        if(id%3===0)ctx.fillRect(x+edge,top,1.6,size);
      }
      if(id===0){
        for(let i=0;i<=6;i++){
          const rise=i===0||i===6?4:10;
          ctx.fillStyle=i%2?'#95d7fa':'#b0c5cb';
          ctx.fillRect(x+span*i/6-1,top-rise,1.9,rise+size);
        }
        ctx.fillStyle='#ffde8e';ctx.fillRect(x+2,top-5,span-4,4);
      }
      if(id===2){
        ctx.strokeStyle='#a7f1ff';ctx.lineWidth=1.65;ctx.beginPath();
        for(let i=0;i<=4;i++){
          ctx.lineTo(x+span*(i%2),top+size*i/4);
          ctx.moveTo(x+span*(1-i%2),top+size*i/4);
          if(i<4)ctx.lineTo(x+span*(i%2),top+size*(i+1)/4);
          ctx.moveTo(x+span*(i%2),top+size*i/4);
        }
        ctx.stroke();ctx.fillStyle='#aacada';ctx.fillRect(x+2,top-25,1,25);
      }
    }
    for(let x=0;x<w;x+=15){
      const y=14+random()*12;
      ctx.fillStyle='#3f6071';ctx.fillRect(x,h-y,15,y);
      ctx.fillStyle=neon[Math.floor(random()*5)];ctx.fillRect(x,h-y,12,1.8);ctx.fillRect(x,h-6,9,1.5);
    }
    for(const [angle,span,base] of [[-.157,.222,.012],[.196,.184,.008]]){
      const left=w/2+(angle-span/2)*scale;
      ctx.fillStyle='#16283f';ctx.fillRect(left-4,h-(base+span*.25)*scale-4,span*scale+8,h);
      ctx.fillStyle='#ffdf98';ctx.fillRect(left,h-base*scale+1,span*scale,1);
    }
  });
}

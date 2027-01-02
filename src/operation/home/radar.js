import {exit, stations, windowZ, words} from './layout.js';
import {viewpoint} from './skyline.js';

const positions={
  exit:[0,5.76],desk:[-3.87,-2.63],lounge:[4.18,-2.03],mirror:[5.69,3.85],
  bed:[-4.93,3.86],scope:[.74,-5.62],speaker:[-5.71,.96]
};

const symbols=new Map();
function symbol(ctx,station,highlight){
  const [x,z]=positions[station.id];
  if(!symbols.has(station))symbols.set(station,new Path2D(station.icon));
  ctx.save();ctx.translate(x*12,z*12);
  ctx.fillStyle=highlight?'#ffda85':'#133241';
  ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.fill();
  ctx.translate(-12,-12);
  ctx.strokeStyle=highlight?'#15333a':station===exit?'#91ffe5':'#ffe4ac';
  ctx.lineWidth=2.45;ctx.stroke(symbols.get(station));ctx.restore();
}

export function drawFloorplan(room) {
  const g=room.game,p=g.player.position,op=g.state.operation,ctx=g.minimapContext;
  const local=words[op.language];
  const nearExit=Math.hypot(p.x-exit.x,p.z-exit.z)<exit.range;
  const fallback=p.z<windowZ||op.card==='framed'?'scope':'desk';
  const goal=nearExit?exit:room.station()??stations.find(s=>s.id===fallback);
  const dx=goal.x-p.x,dz=goal.z-p.z;
  const degrees=Math.round(360-viewpoint(room.door).yaw*180/Math.PI)%360;
  const compass=op.language==='zh-Hant'?'西南':'SW';
  const objective=document.getElementById('objective-text');
  if(objective.textContent!==local.home)objective.textContent=local.home;
  const count=document.getElementById('mission-count');
  const progress=`${op.fragments.length}/6`;
  if(count.textContent!==progress)count.textContent=progress;
  const distance=document.getElementById('objective-distance');
  const label=`${local[goal.id]} · ${Math.hypot(dx,dz).toFixed(1)} m`;
  if(distance.textContent!==label)distance.textContent=label;
  document.getElementById('objective-arrow').style.transform=`rotate(${Math.atan2(dx,-dz)+g.cameraYaw}rad)`;

  ctx.save();ctx.setTransform(ctx.canvas.width/220,0,0,ctx.canvas.height/220,0,0);
  ctx.fillStyle='#0f2630';ctx.fillRect(0,0,220,220);
  ctx.translate(110,112);
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.fillStyle='#236675';ctx.fillRect(-77,-77,154,30);
  ctx.fillStyle='#324b53';ctx.fillRect(-77,-47,154,123);
  ctx.strokeStyle='#a3c8cb';ctx.lineWidth=2.6;ctx.strokeRect(-77,-77,154,153);
  ctx.fillStyle='#518084';
  for(const o of room.obstacles)ctx.fillRect(12*(o.x-o.w/2),12*(o.z-o.d/2),12*o.w,12*o.d);
  ctx.strokeStyle='#9be1d8';ctx.lineWidth=3;
  for(const side of [-1,1]){
    ctx.beginPath();ctx.moveTo(77*side,windowZ*12);ctx.lineTo(17*side,windowZ*12);ctx.stroke();
  }
  ctx.fillStyle='#a9efe8';ctx.font='800 16px Barlow,sans-serif';ctx.textAlign='center';
  ctx.fillText(`${compass}  ${degrees}°`,0,-86);
  ctx.save();ctx.translate(p.x*12,p.z*12);ctx.rotate(-g.cameraYaw);
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,38,-2.2,-.94);ctx.closePath();
  ctx.fillStyle='#b2f7ff55';ctx.fill();ctx.restore();
  for(const s of stations)symbol(ctx,s,goal===s);
  symbol(ctx,exit,goal===exit);
  ctx.translate(p.x*12,p.z*12);ctx.rotate(-g.cameraYaw);
  ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,8);ctx.lineTo(0,5);ctx.lineTo(-8,8);ctx.closePath();
  ctx.fillStyle='#fff';ctx.strokeStyle='#0f2934';ctx.lineWidth=3;ctx.stroke();ctx.fill();ctx.restore();
}

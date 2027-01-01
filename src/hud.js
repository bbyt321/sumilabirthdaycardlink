import {createElement,Camera,Pause,Sunset,Sun,Moon,PawPrint,ArrowBigUp,Repeat2,CarFront,Bean,Dog,Fish,Waves,ArrowUp,LogOut,Volume2,Ship,MapPin,X} from 'lucide';
import {district,isWater} from './districts.js';
import {names} from './collection.js';
import {eggs} from './activities.js';
import {Landmark,Building2,Gem,Store} from 'lucide';
import {venues} from './inventory.js';
import {Droplets,SprayCan,Zap,Crosshair,Heart,ChevronsUpDown,Radio,Orbit} from 'lucide';

export function prepareControls() {
  const find = name=>document.querySelector(name);
  const icon = (element,shape,label)=>{
    const svg=createElement(shape);
    svg.setAttribute('aria-hidden','true');
    element.replaceChildren(svg);
    if(label){element.title=label; element.setAttribute('aria-label',label);}
  };
  icon(find('#photo-button'),Camera,'Photo mode');
  icon(find('#pause-button'),Pause,'Pause');
  icon(find('#objective-arrow'),ArrowUp);
  icon(find('#hp-icon'),Heart,'Health');
  icon(find('#swap-icon'),Repeat2);
  icon(find('#cycle-icon'),ChevronsUpDown);
  icon(find('[data-control=fire]'),Crosshair,'Fire weapon');
  const action=name=>find(`[data-control="${name}"]`);
  const button=(name,symbol,label)=>{
    const el=action(name);
    icon(el,symbol,label);
    el.append(label);
  };
  button('jump',ArrowBigUp,'Jump');
  button('cucumber',Bean,'Toss');
  const avatar=find('#character-avatar');
  const bar=find('#resource-bar');
  const rideButton=action('ride'),weaponButton=action('weapon');
  let mode,stamina;
  return {
    weapon(i,label){
      icon(find('#weapon-icon'),[Droplets,SprayCan,Zap,Radio,Orbit][i]);
      weaponButton.title=`Change weapon · ${label}`;
      weaponButton.setAttribute('aria-label',weaponButton.title);
    },
    theme(key){icon(find('#theme-button'),{day:Sun,night:Moon,sunset:Sunset}[key],'Cycle time of day');},
    status(dog,ride,value,canRide){
      rideButton.hidden=!ride&&!canRide;
      const key=ride?.type||(dog?names.dog:names.shark);
      if(key!==mode){
        mode=key;
        icon(avatar,ride?(ride.isBoat?Ship:CarFront):dog?Dog:Fish);
        avatar.className='character-avatar '+(dog?'dog-avatar':'shark-avatar');
        find('#character-name').textContent=ride?key.toUpperCase().replace('-',' '):key;
        bar.parentElement.setAttribute('aria-label',dog&&!ride?'Stamina':'Boost');
        button('action',ride?Volume2:dog?PawPrint:Waves,ride?'Honk':dog?'Bork':'Tail Slap');
        button('ride',ride?LogOut:CarFront,ride?'Exit':'Ride');
        action('jump').hidden=action('fire').hidden=Boolean(ride);
      }
      if(stamina!==Math.round(value)){
        stamina=Math.round(value);
        bar.style.transform=`scaleX(${stamina/100})`;
        bar.parentElement.setAttribute('aria-valuenow',stamina);
      }
    }
  };
}

export function drawMap(game,layout) {
  const ctx=game.minimapContext;
  const player=game.player.position;
  const scale=game.player.userData.mounted||isWater(player.x,player.z) ? .18 : .52;
  ctx.save();
  ctx.fillStyle='#227c92';
  ctx.fillRect(0,0,220,220);
  ctx.translate(110,110);
  ctx.rotate(game.cameraYaw);
  ctx.scale(scale,scale);
  ctx.translate(-player.x,-player.z);
  drawBase(ctx,scale);
  function point(obj,color,radius) {
    const {x,z}=obj.position;
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(x,z,radius/scale,0,Math.PI*2);
    ctx.fill();
    ctx.strokeStyle='#193341';
    ctx.lineWidth=2/scale;
    ctx.stroke();
  }
  for(const item of game.vehicles)point(item,'#ffffff',4.5);
  for(const item of game.boats)point(item,'#b2f6ff',4);
  for(const item of game.kappas)if(item.userData.hp)point(item,'#f76646',5);
  for(const item of game.markers)if(item.visible)point(item,'#ffca46',7);
  for(const d of game.buildings.doors.nearby){
    const x=d.x-6/scale,z=d.z-6/scale;
    ctx.fillStyle=venues[d.type].color;ctx.strokeStyle='#152530';ctx.lineWidth=2/scale;
    ctx.fillRect(x,z,12/scale,12/scale);ctx.strokeRect(x,z,12/scale,12/scale);
  }
  if(game.cake.visible)point(game.cake,'#ff89c4',9);
  const destination=game.festivals.target;
  if(destination){
    const dx=destination.x-player.x,dz=destination.z-player.z;
    const k=Math.min(1,94/(Math.hypot(dx,dz)*scale));
    point({position:{x:player.x+k*dx,z:player.z+k*dz}},'#ff73c4',11);
  }
  ctx.restore();
  ctx.save();
  ctx.translate(110,110);
  ctx.rotate(game.cameraYaw);
  ctx.strokeStyle='#fff9daaa';ctx.lineWidth=2;
  for(let i=0;i<32;i++){
    ctx.beginPath();ctx.moveTo(0,-108);ctx.lineTo(0,i%8?-103:-99);ctx.stroke();ctx.rotate(Math.PI/16);
  }
  ctx.translate(0,-84);ctx.rotate(-game.cameraYaw);
  ctx.font='bold 21px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineWidth=5;ctx.strokeStyle='#10212b';ctx.fillStyle='#fff9df';ctx.strokeText('N',0,0);ctx.fillText('N',0,0);
  ctx.restore();
  ctx.save();
  ctx.translate(110,110);
  ctx.fillStyle='#fff';
  ctx.strokeStyle='#112940';
  ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(0,-20);ctx.lineTo(13,11);ctx.lineTo(0,6);ctx.lineTo(-13,11);ctx.closePath();ctx.stroke();ctx.fill();
  ctx.restore();
}

function drawBase(ctx,scale){
  const [x0,z0,x1,z1]=district.bounds;
  ctx.drawImage(district.chart,x0,z0,x1-x0,z1-z0);
  ctx.save();
  ctx.strokeStyle='#aeedef';ctx.lineWidth=1.9/scale;ctx.setLineDash([6/scale,5/scale]);
  for(const path of district.routes){
    ctx.beginPath();ctx.moveTo(path[0],path[1]);
    for(let i=2;i<path.length;i+=2)ctx.lineTo(path[i],path[i+1]);
    ctx.stroke();
  }
  ctx.restore();
}

export function bindChart(game,layout){
  const panel=document.querySelector('#travel-menu');
  const canvas=panel.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  const stations=layout.points.travel;
  const [districts,buildings]=panel.querySelectorAll('#map-tabs button');
  const list=panel.querySelector('#venues');
  function showBuildings(active){
    buildings.setAttribute('aria-pressed',String(active));districts.setAttribute('aria-pressed',String(!active));
    panel.querySelector('.stations').hidden=active;list.hidden=!active;
  }
  districts.onclick=()=>showBuildings(false);buildings.onclick=()=>showBuildings(true);
  const icons={bank:Landmark,office:Building2,gallery:Gem,shop:Store};
  for(const d of game.buildings.doors.destinations){
    const button=document.createElement('button');
    button.dataset.venue=d.type;
    button.append(createElement(icons[d.type]),venues[d.type].name);
    button.firstChild.style.color=venues[d.type].color;
    button.onclick=()=>game.buildings.travel(d);
    list.append(button);
  }
  panel.querySelector('[data-close]').replaceChildren(createElement(X));
  for(const stop of stations){
    const button=document.createElement('button');
    button.append(createElement(MapPin),stop[0]);
    button.onclick=()=>{
      game.resetPlayerAtPier(stop);
      game.toggleModal('travel-menu',false);
      game.showToast(stop[0]);
      game.saveState();
    };
    panel.querySelector('.stations').append(button);
  }
  function open(showVenues=false){
    if(game.paused)return;
    showBuildings(showVenues);
    game.toggleModal('travel-menu',true);
    const p=game.buildings.room?.door??game.player.position;
    const [x0,z0,x1]=district.bounds;
    const scale=canvas.width/(x1-x0);
    ctx.save();ctx.scale(scale,scale);ctx.translate(-x0,-z0);
    drawBase(ctx,scale);
    function dot(x,z,color,size){
      ctx.beginPath();ctx.arc(x,z,size/scale,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
      ctx.lineWidth=4/scale;ctx.strokeStyle='#122e3b';ctx.stroke();
    }
    for(const marker of game.markers)if(marker.visible)dot(marker.position.x,marker.position.z,'#ffc150',10);
    if(game.cake.visible)dot(game.cake.position.x,game.cake.position.z,'#ff89c4',17);
    for(const d of game.buildings.doors.destinations)dot(d.x,d.z,venues[d.type].color,9);
    if(game.festivals.hunt)for(const egg of eggs)if(!(game.state.eggMask&(1<<egg.index)))dot(egg.x,egg.z,'#f7afea',8);
    const target=game.festivals.target;
    if(target)dot(target.x,target.z,'#ff73c4',15);
    ctx.font=`bold ${28/scale}px sans-serif`;ctx.lineWidth=8/scale;ctx.lineJoin='round';
    for(const [i,[name,x,z]] of stations.entries()){
      dot(x,z,'#58dfcd',10);
      const dx=[-21,20,18,-20,15,18][i],dz=[21,-25,49,-33,0,-20][i];
      ctx.textAlign=dx<0?'right':'left';ctx.strokeStyle='#193449';ctx.fillStyle='#fff9e5';ctx.lineWidth=8/scale;
      ctx.strokeText(name,x+dx/scale,z+dz/scale);ctx.fillText(name,x+dx/scale,z+dz/scale);
    }
    dot(p.x,p.z,'#ffffff',15);
    ctx.restore();
    ctx.fillStyle='#0a2538';ctx.font='bold 25px sans-serif';
    ctx.fillRect(32,canvas.height-34,scale*2000,6);ctx.fillText('2 km',32,canvas.height-46);
  }
  game.openMap=open;
  game.minimap.onclick=()=>open();
  game.minimap.onkeydown=event=>{if(event.key==='Enter')open();};
}

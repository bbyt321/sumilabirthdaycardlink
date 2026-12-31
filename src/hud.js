import {createElement,Camera,Pause,Sunset,Sun,Moon,PawPrint,ArrowBigUp,Repeat2,CarFront,Bean,Dog,Fish,Waves,ArrowUp,LogOut,Volume2,Ship} from 'lucide';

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
  const action=name=>find(`[data-control="${name}"]`);
  const button=(name,symbol,label)=>{
    const el=action(name);
    icon(el,symbol,label);
    el.append(label);
  };
  button('jump',ArrowBigUp,'Jump');
  button('cucumber',Bean,'Toss');
  button('switch',Repeat2,'Swap');
  const avatar=find('#character-avatar');
  const bar=find('#resource-bar');
  const amount=find('#resource-value');
  let mode,stamina;
  return {
    theme(key){icon(find('#theme-button'),{day:Sun,night:Moon,sunset:Sunset}[key],'Cycle time of day');},
    status(dog,ride,value){
      const key=ride?.type||(dog?'Pomeranian':'BLÅHAJ');
      if(key!==mode){
        mode=key;
        icon(avatar,ride?(ride.isBoat?Ship:CarFront):dog?Dog:Fish);
        avatar.className='character-avatar '+(dog?'dog-avatar':'shark-avatar');
        find('#character-name').textContent=key.toUpperCase().replace('-',' ');
        find('#resource-label').textContent=dog&&!ride?'Stamina':'Boost';
        button('action',ride?Volume2:dog?PawPrint:Waves,ride?'Honk':dog?'Bork':'Splash');
        button('ride',ride?LogOut:CarFront,ride?'Exit':'Ride');
        action('jump').disabled=Boolean(ride);
      }
      if(stamina!==Math.round(value)){
        stamina=Math.round(value);
        bar.style.transform=`scaleX(${stamina/100})`;
        amount.textContent=stamina;
      }
    }
  };
}

export function drawMap(game,layout) {
  const ctx=game.minimapContext;
  const player=game.player.position;
  const scale=game.player.userData.mounted ? .53 : .85;
  ctx.save();
  ctx.fillStyle='#227c92';
  ctx.fillRect(0,0,220,220);
  ctx.translate(110,110);
  ctx.rotate(game.cameraYaw);
  ctx.scale(scale,scale);
  ctx.translate(-player.x,-player.z);
  for(const s of [1,-1]){
    ctx.fillStyle='#8eaa91';
    ctx.fillRect(-500,s*layout.shore,1000,280*s);
    ctx.fillStyle='#efe8cb';
    ctx.fillRect(-500,s*layout.shore,1000,24*s);
    for (const z of layout.roads) ctx.fillRect(-500,s*z-7,1000,14);
    for (const x of layout.streets) ctx.fillRect(x-5,166*s,10,200*s);
  }
  for(const [x,z,b,d] of layout.piers) ctx.fillRect(x,z,b-x,d-z);
  ctx.fillStyle='#536e6d';
  for(const [x,z,b,d] of layout.blocks) if(Math.abs(x-player.x)<245&&Math.abs(z-player.z)<245)ctx.fillRect(x,z,b-x,d-z);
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
  for(const item of game.kappas)point(item,'#f76646',5);
  for(const item of game.markers)if(item.visible)point(item,'#ffca46',7);
  ctx.restore();
  ctx.save();
  ctx.translate(110,110);
  ctx.fillStyle='#fff';
  ctx.strokeStyle='#112940';
  ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(0,-20);ctx.lineTo(13,11);ctx.lineTo(0,6);ctx.lineTo(-13,11);ctx.closePath();ctx.stroke();ctx.fill();
  ctx.restore();
}

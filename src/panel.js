import {createElement,Camera,Gift,MapPin,Music,PartyPopper,ImagePlus,Mail,Check,X} from 'lucide';
import {FESTIVALS,wallTime} from './calendar.js';
import {wardrobe} from './collection.js';
import {GAME_CONFIG} from '../config.js';
import {version} from '../package.json';

const get=id=>document.getElementById(id);

export function photoMode(game,enabled){
  document.body.classList.toggle('photo-mode',enabled);
  game.photoZoom=1;
  if(enabled){
    game.previousPitch=game.cameraPitch;
    if(!game.buildings.room && Math.abs(game.cameraPitch-.055)<.01)game.cameraPitch=-.068;
  }else if(game.previousPitch!==undefined){
    game.cameraPitch=game.previousPitch;
    game.previousPitch=undefined;
  }
  game.input.reset();
  for(const marker of game.markers)for(const child of marker.children)if(child.isSprite)child.visible=!enabled;
}

function photoSlots() {
  for(const n of [1,2]) {
    const label=document.createElement('label'),file=document.createElement('input'),image=new Image();
    const key=`vhc-memory-${n}`,remove=document.createElement('button');
    label.title=`Memory ${n}`;file.type='file';file.accept='image/*';file.hidden=true;
    remove.type='button';remove.title='Remove photo';remove.append(createElement(X));
    image.alt=`Memory ${n}`;
    function display(url){
      image.hidden=remove.hidden=!url;
      if(url)image.src=url;else image.removeAttribute('src');
    }
    display(localStorage.getItem(key));
    file.onchange=async()=>{
      if(!file.files.length)return;
      try{
        const source=await createImageBitmap(file.files[0]);
        const canvas=document.createElement('canvas'),scale=Math.min(1,720/Math.max(source.width,source.height));
        canvas.width=source.width*scale;canvas.height=source.height*scale;
        canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);source.close();
        const url=canvas.toDataURL('image/jpeg',.8);localStorage.setItem(key,url);display(url);
      }catch{get('memory-error').textContent='Could not save that photo.';}
      file.value='';
    };
    remove.onclick=()=>{display(null);localStorage.removeItem(key);};
    label.append(createElement(ImagePlus),image,file);get('memories').append(label,remove);
  }
}

export function bindFestivals(game){
  const f=game.festivals,preview=get('festival-preview'),source=get('time-source'),custom=get('custom-time');
  const testWeather=get('test-weather'),versionButton=get('preview-version');
  let taps=0,last=0;
  versionButton.textContent=`v${version}`;
  versionButton.onclick=()=>{
    const t=performance.now();
    taps=t-last<1250?taps+1:1;last=t;
    if(taps!==5)return;
    taps=0;
    for(const row of document.querySelectorAll('[data-preview]'))row.hidden=false;
    document.querySelector('[data-panel=events]').click();
    game.refreshPanel();
  };
  get('end-preview').onclick=()=>{
    testWeather.value=game.previewWeather='';f.setClock();
    for(const row of document.querySelectorAll('[data-preview]'))row.hidden=true;
    game.environment.update(0,true);game.refreshPanel();
  };
  testWeather.onchange=()=>{
    if(testWeather.value&&f.override===null)f.setClock(f.now());
    game.previewWeather=testWeather.value;game.environment.update(0,true);game.refreshPanel();
  };
  get('snow-toggle').checked=game.state.operation.snow;
  get('snow-toggle').onchange=e=>{game.state.operation.snow=e.target.checked;f.refresh();game.saveState();};
  const tabs=document.querySelectorAll('[data-panel]');
  for(const tab of tabs)tab.onclick=()=>{
    for(const t of tabs){
      t.setAttribute('aria-pressed',String(t===tab));
      get(t.dataset.panel+'-panel').hidden=t!==tab;
    }
  };
  for(const [id,name] of Object.entries(FESTIVALS))preview.add(new Option(id==='birthday'?'Birthday Mode Now':name,id));
  function timePanel(){
    const wall=wallTime(f.now());
    get('harbour-time').textContent=wall.replace('T','  ')+(f.override===null?'':' · '+game.t('Preview'));
    custom.value=wall;custom.disabled=f.override===null;
    testWeather.value=game.previewWeather||'';
    source.value=custom.disabled?'live':'custom';preview.value=f.preview;
    const visit=get('visit-event');
    visit.disabled=!f.active&&!f.cakeAvailable;
    visit.replaceChildren(createElement(MapPin),f.active==='dragonBoat'?'Join dragon boat race':
      f.active==='birthday'||!f.active&&f.cakeAvailable?'Visit Cake Island':f.active?`Visit ${FESTIVALS[f.active]}`:'No festival today');
  }
  function wardrobePanel(){
    for(const who of ['dog','shark']) {
      const select=get('outfit-'+who);
      select.replaceChildren(new Option('Seasonal','auto'),new Option('None',''));
      for(const item of game.state.unlocked)select.add(new Option(wardrobe[item],item));
      select.value=f.outfitOverride[who]?'auto':game.state.equipped[who];
      select.onchange=()=>f.equip(who,select.value);
    }
    const list=get('gift-list');list.replaceChildren();
    for(const gift of GAME_CONFIG.gifts){
      const found=game.state.giftIds.includes(gift.id);
      const item=document.createElement('span');item.append(createElement(found?Check:Gift),gift.place);
      item.classList.toggle('collected',found);list.append(item);
    }
  }
  game.refreshPanel=()=>{timePanel();wardrobePanel();get('reopen-letter').hidden=!game.state.finale;};
  source.onchange=()=>{f.setClock(source.value==='custom'?f.now():null);game.refreshPanel();};
  custom.onchange=()=>{
    if(!custom.value||!custom.reportValidity())return;
    f.setClock(Date.parse(custom.value+'+08:00'));game.refreshPanel();
  };
  preview.onchange=()=>{f.previewFestival(preview.value);game.refreshPanel();};
  const resume=()=>game.toggleModal('pause-menu',false);
  get('visit-event').onclick=()=>{f.visit(f.active||'birthday');resume();};
  for(const [id,icon,callback] of [
    ['show-now',Music,()=>{f.visit('show');f.startShow();}],
    ['fireworks-now',PartyPopper,()=>{game.cameraPitch=-.035;f.launch();}],
    ['clean-photo',Camera,()=>photoMode(game,true)],['reopen-letter',Mail,()=>game.openLetter()]
  ]){
    const button=get(id);button.prepend(createElement(icon));button.onclick=()=>{resume();callback();};
  }
  photoSlots();
}

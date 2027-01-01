import {createElement, Backpack, X, Coins, Watch, Gem, Laptop, Camera, Smartphone, Amphora, Circle, Diamond,
  MapPinned, HandCoins, Check, Droplets, SprayCan, Zap, Radio, Orbit, ShoppingCart, Crosshair, PackageOpen} from 'lucide';
import {weapons, valuables, capacity, worth, sell, owns, buy} from './inventory.js';

const itemIcons={gold:Coins,watch:Watch,gem:Gem,laptop:Laptop,camera:Camera,phone:Smartphone,vase:Amphora,jade:Diamond,pearl:Circle};
const weaponIcons=[Droplets,SprayCan,Zap,Radio,Orbit];
const money=amount=>`HK$${amount.toLocaleString('en-US')}`;

export function bindBackpack(game,buildings){
  const get=id=>document.getElementById(id);
  const panel=get('pack-menu'),list=get('pack-items'),action=get('pack-action');
  const bag=get('bag-button'),pack=game.state.pack;
  const [lootTab,weaponsTab]=panel.querySelectorAll('nav button');
  let gear=false;
  bag.prepend(createElement(Backpack));
  panel.querySelector('[data-close]').append(createElement(X));
  lootTab.prepend(createElement(Backpack));weaponsTab.prepend(createElement(Crosshair));
  function row(icon,title,details){
    const entry=document.createElement('div'),name=document.createElement('strong'),info=document.createElement('span');
    name.textContent=title;info.textContent=details;
    entry.append(createElement(icon),name,info);list.append(entry);
    return entry;
  }
  function button(entry,icon,title,fn){
    const b=document.createElement('button');b.append(createElement(icon),title);b.onclick=fn;
    entry.append(b);return b;
  }
  function commit(message){
    game.saveState();game.audio.chirp();game.hudTime=0;draw(message);
  }
  function trade(i){
    if(!buildings.atCounter())return;
    const price=sell(pack,i);
    if(price)commit(`Sold for ${money(price)}`);
  }
  function equip(i){
    if(!owns(pack,i)&&(!buildings.atCounter()||!buy(pack,i)))return;
    game.combat.select(i);commit(`${weapons[i].name} equipped`);
  }
  function draw(message){
    const shop=buildings.atCounter();
    get('pack-title').textContent=shop?'Exchange':'Backpack';
    get('pack-cash').textContent=money(pack.cash);
    lootTab.setAttribute('aria-pressed',String(!gear));weaponsTab.setAttribute('aria-pressed',String(gear));
    lootTab.lastChild.textContent=`Loot  ${pack.items.length}/${capacity}`;
    list.replaceChildren();
    const value=worth(pack.items);
    if(gear){
      weapons.forEach((weapon,i)=>{
        const entry=row(weaponIcons[i],weapon.name,`${weapon.damage} DMG  /  ${weapon.range} m`);
        if(pack.equipped===i){
          entry.className='equipped';button(entry,Check,'Equipped',null).disabled=true;
        }else if(owns(pack,i))button(entry,Crosshair,'Equip',()=>equip(i));
        else button(entry,ShoppingCart,money(weapon.price),()=>equip(i)).disabled=!shop||pack.cash<weapon.price;
      });
    }else{
      if(!pack.items.length)row(PackageOpen,'Empty backpack','');
      pack.items.forEach((id,i)=>{
        const item=valuables[id],entry=row(itemIcons[id],item.name,money(item.value));
        if(shop)button(entry,HandCoins,'Sell',()=>trade(i));
      });
    }
    get('pack-status').textContent=message??(gear?`${weapons.filter((_,i)=>owns(pack,i)).length} of ${weapons.length} owned`:`Loot value  ${money(value)}`);
    action.hidden=shop&&gear;
    action.disabled=false;
    if(!shop){
      action.replaceChildren(createElement(MapPinned),'Buildings');
      action.onclick=()=>{game.toggleModal('pack-menu',false);game.openMap(true);};
    }else if(!gear){
      action.replaceChildren(createElement(HandCoins),'Sell all');
      action.disabled=!value;action.onclick=()=>trade(null);
    }
  }
  function show(tab){gear=tab;list.scrollTop=0;draw();}
  function open(){
    if(game.paused||document.body.classList.contains('photo-mode'))return;
    show(false);game.toggleModal('pack-menu',true);
  }
  lootTab.onclick=()=>show(false);weaponsTab.onclick=()=>show(true);bag.onclick=open;
  window.addEventListener('keydown',e=>{
    if(e.key.toLowerCase()!=='i'||e.repeat||e.target.matches('input,select'))return;
    if(!panel.classList.contains('hidden'))game.toggleModal('pack-menu',false);
    else open();
  });
  return open;
}

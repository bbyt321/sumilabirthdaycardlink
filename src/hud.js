import {createElement,Camera,Pause,Sunset,Sun,Moon,PawPrint,ArrowBigUp,Repeat2,CarFront,Bean,Dog,Fish,Waves,ArrowUp,LogOut,Volume2,Ship} from 'lucide';
import {names} from './collection.js';
import {Droplets,SprayCan,Zap,Crosshair,Heart,ChevronsUpDown,Radio,Orbit} from 'lucide';
import './operation/map/map.css';
export {bindChart, drawMap} from './operation/map/chart.js';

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
      if(key+dog!==mode){
        mode=key+dog;
        icon(avatar,dog?Dog:Fish);
        avatar.className='character-avatar '+(dog?'dog-avatar':'shark-avatar');
        find('#character-name').textContent=ride?key.toUpperCase().replace('-',' '):key;
        bar.parentElement.setAttribute('aria-label',dog&&!ride?'Stamina':'Boost');
        button('action',ride?Volume2:dog?PawPrint:Waves,ride?'Honk':dog?'Bark':'Tail Slap');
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

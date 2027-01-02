import {MAP_SCALE,mapPoint} from '../map-scale.js';

export const ids=['bank','swim','drive','signal','van','escape'];
export const presets={
  low:{cap:1,crowd:12,shadows:0,particles:.25,wet:.18},
  medium:{cap:1.375,crowd:26,shadows:12,particles:.6,wet:.62},
  high:{cap:1.5,crowd:42,shadows:30,particles:1,wet:1}
};

export function phoneLanguage(locale='en'){
  return /^(zh|yue)(-|_|$)/i.test(locale)?'zh-Hant':'en';
}

// Saves load before the district is indexed. These limits match the offline chart.
const [left,top,right,bottom]=[-8000,-8400,8800,2800].map(value=>value*MAP_SCALE);

function waypointFromSave({waypoint,waypointScale}){
  if(!Array.isArray(waypoint)||waypoint.length!==2||!Number.isFinite(waypoint[0])||!Number.isFinite(waypoint[1]))return null;
  // Version 2.0.0 stored chart coordinates at full scale, without a scale field.
  const point=waypointScale===MAP_SCALE?waypoint:mapPoint(waypoint);
  const [x,z]=point;
  return x>=left&&x<=right&&z>=top&&z<=bottom?point:null;
}

export function operationSave(data,language='en') {
  const s=data??{};
  const fragments=ids.filter(id=>Array.isArray(s.fragments)&&s.fragments.includes(id));
  const languageMode=['en','zh-Hant','phone'].includes(s.languageMode)?s.languageMode:
    ['en','zh-Hant'].includes(s.language)?s.language:'phone';
  return {fragments,card:fragments.length!==6?'collecting':s.card==='framed'?'framed':'pending',
    languageMode,language:languageMode==='phone'?phoneLanguage(language):languageMode,
    quality:Object.hasOwn(presets,s.quality)?s.quality:'medium',audio:s.audio!==false,
    home:!!s.home,north:!!s.north,speaker:!!s.speaker,snow:s.snow!==false,
    waypoint:waypointFromSave(s),waypointScale:MAP_SCALE,
    environment:['day','sunset','night','rain','clear'].includes(s.environment)?s.environment:'live'};
}

export function award(op,id) {
  if(!ids.includes(id)||op.fragments.includes(id))return false;
  op.fragments.push(id);
  if(op.fragments.length===ids.length)op.card='pending';
  return true;
}

export function readSave(storage){
  for(const key of ['vhc-save','vhc-backup']){
    try {
      const s=JSON.parse(storage.getItem(key));
      if(s&&typeof s==='object'&&!Array.isArray(s))return s;
    } catch { /* Try the last valid snapshot. */ }
  }
  return {};
}

export function writeSave(storage,data){
  const json=JSON.stringify({...data,schema:2});
  try {
    const previous=storage.getItem('vhc-save');
    if(json===previous)return true;
    try { if(previous&&JSON.parse(previous))storage.setItem('vhc-backup',previous); } catch { /* Leave the backup intact. */ }
    storage.setItem('vhc-save',json);
    return true;
  } catch {return false;}
}

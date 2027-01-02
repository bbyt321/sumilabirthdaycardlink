import {DAY} from '../../calendar.js';
import {mapPosition} from '../../map-scale.js';
import anchors from '../anchors.js';

const cycle = 10 * 60 * 1000;
const evening = 19 * 60 * 60 * 1000;
const nyeEvening = 20 * 60 * 60 * 1000;

const [launchX,launchZ] = anchors.finale.launch;
export const harbourFireworks = {x:launchX,z:launchZ};

const shows = {
  newYear: {duration:38, first:0, interval:.84, columns:3, colors:[0xffca4e,0xffecb2,0xff524b,0x80c9ff]},
  newYearReplay: {duration:22, first:0, interval:1.12, columns:2, colors:[0xffca4e,0xffecb2,0xff524b,0x93caff]},
  birthday: {duration:22, first:0, interval:1.23, columns:2, colors:[0xff657f,0xffbd43,0xffb4dc,0xc894ff]},
  lny: {duration:19, first:0, interval:1.18, columns:2, colors:[0xff3730,0xff9d24,0xffe483]},
  private: {duration:10, first:.55, interval:1.12, columns:2, colors:[0xff6f99,0xffc750,0xffb8d2,0xffe4a9]},
  preview: {duration:12, first:0, interval:1.05, columns:2, colors:[0xff79b3,0x79ffe3,0xffcd71,0x94afff]}
};

export function showFrame(kind,start,elapsed) {
  return elapsed>=0 && elapsed<shows[kind].duration ? {kind,start,elapsed} : null;
}

function repeatingShow(kind,begin,now) {
  if(now<begin)return null;
  const start=begin+Math.floor((now-begin)/cycle)*cycle;
  return showFrame(kind,start,(now-start)/1000);
}

export function scheduledShow(clock,now) {
  if(clock.festival==='nye') {
    const start=clock.month===12 ? clock.date+DAY : clock.date;
    if(now>=start)return showFrame('newYear',start,(now-start)/1000);
    return repeatingShow('newYearReplay',clock.date+nyeEvening,now);
  }
  if(clock.special && (clock.festival==='birthday'||clock.festival==='lny')) {
    return repeatingShow(clock.festival,clock.date+evening,now);
  }
  return null;
}

// Fixed launch positions in the water between the two Star Ferry piers.
const pads = [harbourFireworks,mapPosition(-459,63),mapPosition(-217,-33),mapPosition(-388,-116),mapPosition(-262,116)];
const patterns=['chrysanthemum','ring','willow','peony'];
const birthdayPatterns=['heart','star','letter','date'];
const longestCue=4.35;

export function fireworkCues(show) {
  if(!show)return [];
  const {kind,elapsed}=show;
  const {duration,first,interval,columns,colors}=shows[kind];
  const cues=[];
  const oldest=Math.max(0,Math.floor((elapsed-first-longestCue)/interval));
  const latest=Math.floor((Math.min(elapsed,duration-longestCue)-first)/interval);
  for(let volley=oldest;volley<=latest;volley++)for(let column=0;column<columns;column++) {
    const index=volley*columns+column;
    const age=elapsed-first-volley*interval-column*.17;
    if(age<0||age>longestCue)continue;
    const named=kind==='private'||kind==='birthday';
    const pad=named ? pads[column===0?0:1+volley%4] : pads[(volley+column*2)%pads.length];
    const scale=kind==='newYear' ? 1.2 : 1;
    cues.push({index,age,lift:.82+index%3*.09,x:pad.x,z:pad.z,
      y:(named&&column===0?133:155+(index*31)%77)*scale,
      pattern:named&&column===0?birthdayPatterns[volley%birthdayPatterns.length]:patterns[index%patterns.length],
      radius:(named&&column===0?54:46+(index*11)%26)*scale,
      color:colors[(volley+column)%colors.length],accent:colors[(volley+column+1)%colors.length]});
  }
  return cues;
}

export function nightInHarbour(clock) {
  return clock.seconds<6*3600||clock.seconds>=19*3600;
}

export function seasonalSnow(clock,enabled,weather) {
  return clock.festival==='christmas'&&enabled!==false&&weather!=='storm';
}

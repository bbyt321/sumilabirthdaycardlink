// Epochs are actual instants. Only calendar arithmetic uses shifted UTC fields, never the host zone.
export const DAY = 86400000, HKT = 8 * 3600000;
export const hkt = (year,month,day,hour=0,minute=0,second=0) =>
  Date.UTC(year,month-1,day,hour,minute,second)-HKT;
export const wallTime = ms => new Date(ms+HKT).toISOString().slice(0,19);

// Hong Kong Observatory T{year}e.txt tables, first days of regular months 1, 5 and 8.
// https://www.hko.gov.hk/en/gts/time/calendar/text/files/T2028e.txt
// 2036 covers the rolling notification horizon in 2035.
const starts = {
  2026:[217,615,911], 2027:[206,605,901], 2028:[126,524,919],
  2029:[213,612,908], 2030:[203,601,829], 2031:[123,620,917],
  2032:[211,608,905], 2033:[131,528,825], 2034:[219,616,913],
  2035:[208,606,902], 2036:[128,526,920], 2037:[215,614,910]
};

// Normalize device wall fields for the same calendar arithmetic used by HKT reminders.
export function localInstant(ms=Date.now()) {
  const d=new Date(ms);
  return ms-d.getTimezoneOffset()*60000-HKT;
}

export function countdownText(seconds) {
  const s=Math.max(0,Math.ceil(seconds));
  return [Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60]
    .map(n=>String(n).padStart(2,'0')).join(':');
}

export const FESTIVALS = {
  birthday:'Sumila’s Birthday', nye:'New Year Countdown', lny:'Lunar New Year', easter:'Easter',
  dragonBoat:'Dragon Boat Festival', midAutumn:'Mid-Autumn Festival', christmas:'Christmas'
};

// Meeus/Jones/Butcher Gregorian computus.
export function easterSunday(y) {
  const div=Math.floor, a=y%19, b=div(y/100), c=y%100;
  const f=div((b+8)/25), g=div((b-f+1)/3);
  const h=(19*a+b-div(b/4)-g+15)%30;
  const l=(32+2*(b%4)+2*div(c/4)-h-c%4)%7;
  const m=div((a+11*h+22*l)/451), n=h+l-7*m+114;
  return hkt(y,div(n/31),n%31+1);
}

export function peaks(year) {
  const lunar=(index,day)=>{
    const start=starts[year]?.[index];
    return start ? hkt(year,Math.floor(start/100),start%100+day-1) : NaN;
  };
  return {birthday:hkt(year,1,16), nye:hkt(year,12,31), lny:lunar(0,1),
    easter:easterSunday(year), dragonBoat:lunar(1,5), midAutumn:lunar(2,15), christmas:hkt(year,12,24)};
}

export function calendar(ms=Date.now()) {
  const wall=new Date(ms+HKT), year=wall.getUTCFullYear(), month=wall.getUTCMonth()+1, day=wall.getUTCDate();
  const date=hkt(year,month,day), seconds=Math.floor((ms-date)/1000), minute=Math.floor(seconds/60);
  const peak=peaks(year);
  const from=key=>(date-peak[key])/DAY;
  let festival=null;
  // HKO T2026e through T2037e. Lunar month 12 has 29 or 30 days.
  const lead=year===2030||year>=2033 ? 3 : 2;
  if(from('birthday')>=0&&from('birthday')<=2) festival='birthday';
  else if((from('nye')===0 && minute>=1080) || (month===1 && day===1 && minute<120)) festival='nye';
  else if(from('lny')>=-lead && from('lny')<=14) festival='lny';
  else if(from('easter')>=-2 && from('easter')<=1) festival='easter';
  else if(Math.abs(from('dragonBoat'))<=1) festival='dragonBoat';
  else if(Math.abs(from('midAutumn'))<=1) festival='midAutumn';
  else if(month===12 && day>=15 && day<=26) festival='christmas';
  const special=festival==='lny' ? from('lny')>=0&&from('lny')<=2 :
    ['birthday','midAutumn','christmas'].includes(festival) && from(festival)===0;
  return {year,month,day,date,seconds,minute,festival,special,reminder:minute===1199,
    symphony:minute>=1200 && minute<1210,
    midnight:festival==='nye' ? (month===12 ? 86400-seconds : -seconds) : null,
    countdown:month===1 && day>=2 && day<16 ? 16-day : 0,
    remaining:month===1&&day>=2&&day<16?(16-day)*86400-seconds:
      month===12&&day>=27?(32-day)*86400-seconds:0};
}

export function previewTime(festival,ms=Date.now()) {
  const year=calendar(ms).year;
  const peak=peaks(year)[festival];
  const date=Number.isFinite(peak)?peak:peaks(2027)[festival];
  if (festival==='nye') return date+DAY-15000;
  return date+(festival==='lny'?DAY:0)+(['easter','dragonBoat'].includes(festival)?11:19)*3600000;
}

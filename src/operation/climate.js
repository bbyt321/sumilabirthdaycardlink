export const weatherUrl='https://api.open-meteo.com/v1/forecast?latitude=22.2855&longitude=114.1577&current=weather_code';
const states=['clear','cloud','rain','storm','fog'];
export function weatherCode(code){
  if(!Number.isInteger(code)||code<0||code>99)return null;
  if(code>=95)return 'storm';
  if(code===45||code===48)return 'fog';
  if(code>=51)return 'rain';
  if(code<=3)return code>=2?'cloud':'clear';
  return null;
}

export class Climate {
  next=0;
  live='clear';
  constructor(storage){
    this.storage=storage;
    try {const v=storage.getItem('vhc-weather');if(states.includes(v))this.live=v;}catch{}
  }
  async refresh(now=Date.now(),request=fetch){
    if(this.busy||this.next>now&&this.next-now<=1500000)return;
    this.busy=true;this.next=now+1500000;
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),6500);
    try{
      const result=await request(weatherUrl,{signal:abort.signal,credentials:'omit'});
      if(!result.ok)return;
      const type=weatherCode((await result.json()).current?.weather_code);
      if(type){this.live=type;this.storage.setItem('vhc-weather',type);}
    }catch { /* Keep the cached observation when the device is offline. */ }
    finally{clearTimeout(timer);this.busy=false;}
  }
}

export function daylight(seconds){
  const hour=seconds/3600;
  const stops=[[0,'night'],[5.5,'night'],[6,'sunset'],[8,'day'],[11,'day'],[16.5,'day'],[18,'sunset'],[19,'night'],[24,'night']];
  const end=stops.findIndex(([t])=>t>hour),[a,from]=stops[end-1],[b,to]=stops[end];
  const f=(hour-a)/(b-a);
  return [from,to,f*f*(3-2*f)];
}

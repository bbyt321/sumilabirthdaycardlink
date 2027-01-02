import {Capacitor} from '@capacitor/core';
import {LocalNotifications} from '@capacitor/local-notifications';
import {calendar,DAY,hkt,peaks} from './calendar.js';

const channelId='harbour_festivals';
// Key, celebration, offset from peak day, HKT hour/minute, title and body.
export const alerts=[
  ['birthdayEve','birthday',-1,21,0,'維港神秘準備中 🎂','聽日就係 1.16！薩摩耶同河童警察已經偷偷佈置緊維港，聽日記得入嚟睇！'],
  ['birthdayDay','birthday',0,9,0,'Happy Birthday Sumila! 🎉','維港中央升起咗巨型生日蛋糕島，天星小輪同 M+ 外牆全部寫住你個名！'],
  ['birthdayShow','birthday',0,19,50,'仲有 10 分鐘開 Show ✨','20:00 維港會有 Sumila 專屬 S 字＋心形煙花，快啲帶 Ikea shark 落海霸頭位！'],
  ['lnyDay1','lny',0,10,0,'恭喜發財！維港掛滿燈籠 🧧','河童警察戴咗舞獅頭巡邏！快入嚟睇桃花同揮春牌坊～'],
  ['lnyFireworks','lny',1,19,50,'維港賀歲煙花就快開始 🎆','今晚 8 點幻彩詠香江加映賀歲煙花，薩摩耶等緊你！'],
  ['easterSunday','easter',0,10,0,'維港復活節尋彩蛋！🥚🐰','薩摩耶同 Ikea shark 戴好兔耳仔啦！中環、尖沙咀同維港海面收埋咗發光彩蛋，快啲入嚟搵！'],
  ['dragonBoat','dragonBoat',0,11,0,'Ikea shark 落海鬥龍舟！🐉','維港海面出現咗龍舟隊！快啲變身 Ikea shark 同佢哋鬥游水！'],
  ['midAutumn','midAutumn',0,19,30,'維港超級滿月升起啦 🌕','海濱掛滿金魚燈籠，河童頭頂放咗嚿迷你月餅，入嚟賞月打卡！'],
  ['christmasEve','christmas',0,19,30,'維港落雪啦！Merry Christmas 🎄','西九亮起巨型聖誕樹，薩摩耶同 Ikea shark 已經戴好聖誕帽等你！'],
  ['nyeCountdown','nye',0,23,45,'維港跨年倒數最後 15 分鐘 🎇','M+ 同 ICC 外牆就快開始 10 秒倒數，一齊喺維港迎接新一年！'],
  ['dailySymphony','show',0,19,55,'幻彩詠香江即將開始 ✨','20:00 維港燈光匯演準時亮燈！']
];

const english={
  birthdayEve:['A surprise on the waterfront','The Samoyed and the Kappas are decorating the piers for your birthday tomorrow.'],
  birthdayDay:['Happy birthday, Sumila!','Your name is up in lights on both shores. Come see the cake in the harbour.'],
  birthdayShow:['Ten minutes until the birthday show','Swim out with the shark for a front-row view of the fireworks at 8 PM.'],
  lnyDay1:['Happy Lunar New Year!','Red lanterns and peach blossoms are out along the waterfront.'],
  lnyFireworks:['Lunar New Year fireworks','Meet the Samoyed by the harbour for the 8 PM show.'],
  easterSunday:['The Easter egg hunt is on','Look for glowing eggs in Central, in Tsim Sha Tsui and out on the water.'],
  dragonBoat:['Race the dragon boats','Swap to the shark and meet the crews at the starting line.'],
  midAutumn:['A full moon over Victoria Harbour','Take a walk under the lanterns or watch from your balcony.'],
  christmasEve:['Christmas Eve in West Kowloon','The tree is lit and your friends have their Christmas hats on.'],
  nyeCountdown:['Fifteen minutes until midnight','Find a view of the waterfront screens for the New Year countdown.'],
  dailySymphony:['A Symphony of Lights starts soon','The harbour lights come on at 8 PM.']
};
const message=(row,language)=>language==='en'?english[row[0]]:row.slice(5);

export function scheduleFor(now,{festivals=true,daily=false,language='zh-Hant'}={}) {
  const {year,month,day,date}=calendar(now);
  const end=hkt(year+1,month,month===2 && day===29 ? 28 : day)+(now-date);
  const list=[];
  function add(row,base) {
    const [key,festival,offset,hour,minute]=row;
    const [title,body]=message(row,language);
    const at=base+offset*DAY+(hour*60+minute)*60000;
    if(!(at>now && at<=end))return;
    // A date and type identify the alarm even when two lunar holidays fall in one rolling year.
    const id=16000000+Math.floor(at/DAY)*16+alerts.indexOf(row);
    list.push({id,channelId,title,body,extra:{key,festival},schedule:{at:new Date(at)}});
  }
  if(festivals)for(const y of [year,year+1]) {
    const dates=peaks(y);
    for(const row of alerts)if(row[1]!=='show')add(row,dates[row[1]]);
  }
  if(daily)for(let base=date;base<=end;base+=DAY)add(alerts.at(-1),base);
  return list.sort((a,b)=>a.schedule.at-b.schedule.at);
}

export async function syncReminders(plugin,now,settings) {
  const desired=scheduleFor(now,settings);
  const {notifications}=await plugin.getPending();
  const pending=new Map(notifications.filter(n=>n.id>=16000000 && n.id<17000000).map(n=>[n.id,n]));
  const missing=desired.filter(n=>{
    const prev=pending.get(n.id);
    if(!prev || prev.title!==n.title || prev.body!==n.body || +new Date(prev.schedule?.at)!==+n.schedule.at)return true;
    pending.delete(n.id);
    return false;
  });
  if(pending.size)await plugin.cancel({notifications:Array.from(pending.keys(),id=>({id}))});
  if(!desired.length)return;
  await plugin.createChannel({id:channelId,name:'Victoria Harbour Festivals',importance:3});
  for(let i=0;i<missing.length;i+=32)await plugin.schedule({notifications:missing.slice(i,i+32)});
}

export function bindReminders(onOpen,language) {
  const select=id=>document.getElementById(id);
  const prompt=select('reminder-prompt'), festival=select('festival-alerts'), daily=select('daily-alerts');
  const status=select('alert-status');
  if(Capacitor.getPlatform()!=='android'||!Capacitor.isPluginAvailable('LocalNotifications'))return;
  const plugin=LocalNotifications, key='vhc-alerts';
  let prefs={festivals:true,daily:false,asked:false};
  try {Object.assign(prefs,JSON.parse(localStorage.getItem(key)));} catch { /* use defaults */ }
  const store=()=>localStorage.setItem(key,JSON.stringify(prefs));
  const hide=()=>{prompt.hidden=true;prefs.asked=true;store();};
  let busy=false,queued=false;
  async function refresh(request=false) {
    if(busy){queued=true;return;}
    busy=true;
    daily.disabled=festival.disabled=true;
    try {
      let {display}=await plugin.checkPermissions();
      if(request && display!=='granted')({display}=await plugin.requestPermissions());
      const granted=display==='granted';
      prompt.hidden=granted || prefs.asked || display==='denied';
      if(granted)hide();
      festival.checked=granted&&prefs.festivals;
      daily.checked=granted&&prefs.daily;
      status.textContent=granted?'Hong Kong time · Next 12 months':display==='denied'?'Reminders are off in Android settings.':'Allow reminders on this phone.';
      await syncReminders(plugin,Date.now(),{festivals:festival.checked,daily:daily.checked,language:language()});
    } catch {status.textContent='Reminders unavailable on this device.';}
    finally {
      busy=false;daily.disabled=festival.disabled=false;
      if(queued){queued=false;refresh();}
    }
  }
  select('allow-alerts').onclick=()=>{if(busy)return;hide();refresh(true);};
  select('skip-alerts').onclick=hide;
  for (const [field,input] of [['festivals',festival],['daily',daily]]) {
    input.onchange=()=>{prefs[field]=input.checked;hide();refresh(input.checked);};
  }
  plugin.addListener('localNotificationActionPerformed',({notification})=>{
    const row=alerts.find(a=>a[0]===notification?.extra?.key);
    if(row)onOpen(row[1],message(row,language())[0]);
  }).catch(()=>{});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  refresh();
  return refresh;
}

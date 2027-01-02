import {phoneLanguage} from './progress.js';
// English is the source text for legacy DOM controls and procedurally drawn signs.
const zh={
  'Language':'語言','Phone language':'跟隨手機語言',
  'Victoria Harbour Chaos game canvas':'維港遊戲畫面','WebGL could not start in this browser':'未能啟動 WebGL',
  'Star Ferry Heist':'天星小輪任務','Central Cake Rescue':'中環蛋糕救援','Avenue of Stars Bork Rally':'星光大道燈籠挑戰',
  'Harbour Gift Hunt':'維港尋禮','Sandbox Mode':'自由探索','Wanted level':'通緝等級',
  'Dragon boat race · Swim east':'龍舟競渡 · 向東游','Race ended · Return to the first gate':'比賽結束 · 返回第一個閘門',
  'Buoy boost':'浮標加速','Swim east':'向東游','New Year':'新年',
  'Sumila’s Victoria Harbour':'Sumila 的維多利亞港','OPERATION 16/1':'維港行動 16/1',
  'Building the harbour grid':'建立維港地圖','Placing the two shores':'載入維港兩岸','Waking up the birthday crew':'準備生日派對',
  'Charting Kappa patrol routes':'安排河童巡邏','Lighting mission markers':'點亮任務標記','Compiling local shaders':'準備燈光效果',
  'Harbour ready':'維港準備就緒','Warming up the harbour lights':'點亮維港燈光','Rotate for harbour mode':'請橫放手機',
  'Landscape gives the best view of both shores.':'橫向畫面可以睇晒維港兩岸。','Could not load the harbour. Tap to retry.':'未能載入維港，點按重試。',
  'Paused':'暫停','Pause':'暫停','Pause menu':'暫停選單','Resume':'繼續','Harbour':'維港','Festivals':'節慶','Wardrobe':'衣櫃','Reminders':'提示',
  'Camera view':'鏡頭視角','Wide':'廣角','Extra wide':'超廣角','Classic':'經典','Graphics':'畫質','Low':'低','Medium':'中','High':'高',
  'Audio':'音效','ON':'開啟','MUTED':'靜音','Unstuck':'脫困','RETURN TO CENTRAL PIER':'返回中環碼頭','Photo Mode':'拍照模式','Photo mode':'拍照模式',
  'Environment':'環境','Live':'自動同步','Sunset':'黃昏','Night':'夜晚','Day':'日間','Rain':'下雨','Clear':'晴天','Cloudy':'多雲','Fog':'大霧','Thunderstorm':'雷暴',
  'Harbourview Home':'維港海景屋企','Enter Home':'返屋企','Start at Home':'喺屋企出發','Birthday fragments':'生日卡碎片','Replay celebration':'重播慶典',
  'Open birthday card':'打開生日卡','Free roam':'自由探索','Birthday Letter':'生日信','Keep exploring':'繼續探索','Enter Sandbox Mode':'自由探索','Preview':'預覽',
  'Device time':'手機時間','Custom Override':'自訂時間','Custom date and time':'自訂日期及時間','Festival Preview':'節慶預覽','Weather preview':'天氣預覽',
  'Auto':'自動','Return to live':'恢復即時同步','Christmas snow':'聖誕飄雪','Visit landmark':'前往地標','Play Symphony of Lights Now':'播放幻彩詠香江',
  'Trigger Fireworks':'發放煙花','Visit Cake Island':'前往蛋糕島','No festival today':'今日沒有節慶','Join dragon boat race':'參加龍舟賽',
  'Birthday Mode Now':'生日模式','Sumila’s Birthday':'Sumila 生日','New Year Countdown':'跨年倒數','Lunar New Year':'農曆新年','Easter':'復活節',
  'Dragon Boat Festival':'端午節','Mid-Autumn Festival':'中秋節','Christmas':'聖誕節','A Symphony of Lights':'幻彩詠香江',
  'Seasonal':'節日造型','None':'無','Cozy Winter Knit Scarf':'冬日冷頸巾','Birthday Crown':'生日皇冠','Heart Sunglasses':'心形太陽眼鏡',
  'Mini Cape':'小披風','Party Hat':'派對帽','Golden Ribbon':'金色絲帶','Bunny Ears':'兔耳','Santa Hat':'聖誕帽',
  'Festival & Birthday Reminders':'節慶及生日提示','Daily 19:55 Symphony':'每日 19:55 燈光匯演提示','Local reminders are available in the Android app.':'Android 版可用本機提示。',
  'Get birthday and festival reminders?':'接收生日及節慶提示？','Only on this phone. Daily alerts are off.':'只限此手機，預設不會每日通知。',
  'Maybe later':'稍後再說','Allow reminders':'允許提示','Allow reminders on this phone.':'允許本機提示。','Reminders unavailable on this device.':'此裝置無法使用提示。',
  'Hong Kong time · Next 12 months':'香港時間 · 未來十二個月','Reminders are off in Android settings.':'Android 設定已關閉提示。',
  'Check for updates':'檢查更新','Checking...':'檢查中','Up to date':'已是最新版本','Unavailable. Tap to retry':'未能連線，點按重試',
  'Download APK':'下載 APK','Later':'稍後','Open the APK from your browser\'s downloads and choose Update. Your progress stays on this phone.':'在瀏覽器下載項目開啟 APK，選擇「更新」。進度會保留在手機。',
  'Backpack':'背囊','Close backpack':'關閉背囊','Exchange':'交易所','Buildings':'建築物','Districts':'地區','Weapons':'武器','Loot':'戰利品',
  'Empty backpack':'背囊空空如也','Equip':'裝備','Equipped':'已裝備','Sell':'出售','Sell all':'全部出售','Trade':'交易','Counter':'櫃檯',
  'Gold bar':'金條','Gold watch':'金錶','Ruby':'紅寶石','Laptop':'手提電腦','Camera':'相機','Phone':'手機','Porcelain vase':'瓷花瓶','Jade carving':'玉雕','Pearl':'珍珠',
  'Harbour Bank':'維港銀行','Pier Office':'碼頭辦公室','Jade Gallery':'翡翠藝廊','Water blaster':'水槍','Foam cannon':'泡沫炮','Stun baton':'電擊棒',
  'Pulse blaster':'脈衝槍','Bubble mortar':'泡泡迫擊炮','Backpack full · Sell at Exchange':'背囊已滿，請到交易所出售',
  'Samoyed':'薩摩耶','Ikea shark':'宜家鯊魚公仔','Bork':'吠叫','Bark':'吠叫','Toss':'投擲','Jump':'跳躍','Dive':'潛水','Sprint':'衝刺','Ride':'上車','Honk':'響號',
  'Tail Slap':'掃尾','Exit':'離開','Swap':'切換角色','Switch companion':'切換角色','Fire weapon':'開火','Change weapon':'切換武器','Stamina':'體力','Boost':'加速','Health':'生命值',
  'Leave building':'離開大樓','Movement joystick':'移動搖桿','Drag to look':'拖動視角','Cycle time of day':'切換時間','Close':'關閉',
  'Vehicle parked':'已停車','Move closer to a ride':'請靠近載具','Harbour boat boarded':'已上船','Ride boarded':'已上車','Sea breach':'躍出水面',
  'Back at Central Pier':'已回到中環碼頭','Deep water · Swap to Ikea shark':'深水區 · 切換至鯊魚','Cucumber distraction deployed':'已投出青瓜',
  'Bork shockwave soaked a Kappa':'吠聲震暈河童','Tail slap sent a Kappa boat sideways':'掃尾擊退河童船','BUSTED BY KAPPA!':'被河童捉到!',
  'TAXI':'的士','BOAT':'快艇','POLICE BOAT':'巡邏艇','CONVERTIBLE':'開篷車','SCOOTER':'電單車','Fast travel':'快速移動','Close map':'關閉地圖',
  'Observation Wheel':'中環摩天輪','Star Ferry Pier':'天星碼頭','Mid-harbour buoy':'維港浮標','Avenue of Stars':'星光大道',
  'Central':'中環','West Kowloon':'西九龍','Tsim Sha Tsui':'尖沙咀','Wan Chai':'灣仔','North Point':'北角','Kai Tak':'啟德',
  'Cake Island':'蛋糕島','Egg hunt complete':'找到全部彩蛋','Easter Egg Hunt':'尋找復活蛋','Dragon Boat Race':'龍舟競渡','Race east':'向東前進',
  'Explore the harbour freely':'自由探索維港','Choose a mission':'選擇任務','Free Roam':'自由探索','Remove photo':'移除相片','Could not save that photo.':'未能儲存相片。',
  'Save unavailable':'暫時未能儲存進度','Travel':'前往','Start':'開始','Collected':'已收集','Track':'追蹤','Missions':'任務','Resume live time to earn fragments':'恢復即時同步即可收集碎片',
  'Complete your escape before travelling':'請先逃離追捕','Home lobby':'住宅大堂','Fragments':'碎片','Hold':'按住','Open office':'進入辦公室',
};
export function translate(key,lang){
  if(lang!=='zh-Hant'||!key)return key;
  if(Object.hasOwn(zh,key))return zh[key];
  const t=s=>translate(s,lang);
  const amount=key.match(/^(.+) · (\d+ \/ \d+)$/);
  if(amount)return `${t(amount[1])} · ${amount[2]}`;
  return key.replace(/^(Enter|Take|Visit) (.+)$/,(_,verb,name)=>({Enter:'進入',Take:'取走',Visit:'前往'})[verb]+t(name))
    .replace(/^(.+) complete$/,(_,name)=>t(name)+'完成').replace(/^Finish · /,'完成 · ')
    .replace(/^Easter eggs (\d+ \/ 8) · \+3 golden treats$/,'復活蛋 $1 · +3 份金色零食')
    .replace(/^(.+) equipped$/,(_,w)=>'已裝備'+t(w)).replace(/^Change weapon · (.+)$/,(_,w)=>'切換武器 · '+t(w))
    .replace(/^Loot value/,'總值').replace(/^Loot /,'戰利品 ').replace(' DMG',' 傷害').replace(/^Sold for /,'已售出 ')
    .replace(/^(\d+) of (\d+) owned$/,'已擁有 $1 / $2').replace(/^(\d+) left$/,'剩餘 $1').replace(/^Wanted level (\d+) of 3$/,'通緝等級 $1 / 3')
    .replace(/^App update/,'應用程式更新').replace(/^Installed version/,'已安裝版本').replace(/^Version (.+) is available$/,'有新版本 $1').replace(/^Get v/,'下載 v')
    .replace(/^Lantern bork /,'燈籠吠叫 ').replace(/^Memory /,'回憶 ').replace(' treats',' 份零食');
}

export function bindLanguage(game){
  const op=game.state.operation;
  game.t=key=>translate(key,op.language);
  // Keep the source for controls which are regenerated by the base game.
  const sources=new WeakMap();
  function render(node,attr){
    const value=attr?node.getAttribute(attr):node.data;
    if(!value||!value.trim()||!/[A-Za-z\u3400-\u9fff]/.test(value))return;
    const saved=sources.get(node)||{};
    const previous=saved[attr],source=previous?.result===value?previous.source:value;
    const result=source.replace(source.trim(),()=>game.t(source.trim()));
    if(source!==result||previous){saved[attr]={source,result};sources.set(node,saved);}
    if(result!==value){if(attr)node.setAttribute(attr,result);else node.data=result;}
  }
  const attributes=['aria-label','title','alt'];
  function scan(node){
    if(node.nodeType===3){render(node);return;}
    if(node.nodeType!==1||node.matches('svg,script,style,.language-toggle'))return;
    for(const attr of attributes)if(node.hasAttribute(attr))render(node,attr);
    for(const child of node.childNodes)scan(child);
  }
  const root=document.getElementById('app');
  const observer=new MutationObserver(records=>{
    for(const item of records){
      if(item.type==='attributes')render(item.target,item.attributeName);
      else if(item.type==='characterData')render(item.target);
      else for(const n of item.addedNodes)scan(n);
    }
  });
  observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
  const controls=document.querySelectorAll('.language-toggle');
  const languageMode=document.getElementById('language-mode');
  function refresh(){
    document.documentElement.lang=op.language;
    languageMode.value=op.languageMode;
    for(const b of controls)b.textContent=op.language==='en'?'繁體中文':'English';
    scan(root);
  }
  game.refreshLanguage=refresh;
  function useLanguage(mode){
    op.languageMode=mode;
    op.language=mode==='phone'?phoneLanguage(navigator.language):mode;
    game.saveState();game.refreshPanel?.();game.refreshMap?.();game.buildings?.room?.refresh?.();
    if(!game.previewState)game.refreshReminders?.();
    game.buildings?.doors.localize?.(game.t);game.festivals?.refresh();
    game.lastObjective=null;game.hudTime=0;game.refreshFragments?.();refresh();
  }
  for(const b of controls)b.onclick=()=>useLanguage(op.language==='en'?'zh-Hant':'en');
  languageMode.onchange=()=>useLanguage(languageMode.value);
  window.addEventListener('languagechange',()=>{if(op.languageMode==='phone')useLanguage('phone');});
  refresh();
}

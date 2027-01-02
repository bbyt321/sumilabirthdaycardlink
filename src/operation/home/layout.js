export const bounds = {left:-6.4, right:6.4, back:6.33, front:-6.26, ceiling:4.2};
export const windowZ = -3.93;
export const exit = {id:'exit', x:0, z:5.85, range:1.75, icon:'M6 3h9v18H6z M12 12h8m-3-3 3 3-3 3'};

// Positions are the standing spots on the accessible side of each furnishing.
export const stations = [
  {id:'desk', x:-3.87, z:-1.34, range:1.55, icon:'M5 4h5v4h4V4h5v16H5z M8 16h8'},
  {id:'lounge', x:4.1, z:-.72, range:1.42, icon:'M5 13V8q0-2 2-2h10q2 0 2 2v5 M4 10H2v8h20v-8h-2v4H4z M5 18v2m14-2v2'},
  {id:'mirror', x:4.51, z:3.85, range:1.52, icon:'M8 4l-5 4 3 5 3-2v9h6v-9l3 2 3-5-5-4q-4 5-8 0z'},
  {id:'bed', x:-2.83, z:3.63, range:1.55, icon:'M3 6v14m18-7v7M3 16h18v-3q0-2-2-2h-8v5 M3 9h5v4H3'},
  {id:'scope', x:0, z:-5.12, range:1.16, icon:'M3 9l15-5 2 5-15 5z M11 12l-4 8m4-8 5 8m-5-8v8'},
  {id:'speaker', x:-4.48, z:.96, range:1.23, icon:'M7 9H3v6h4l5 4V5z M16 8q5 4 0 8m3-11q7 7 0 14'}
];

export const napSpot = {x:2.02, z:-2.86};
export const furniture = [
  {x:-3.87, z:-2.68, w:2.42, d:.93, h:.91},
  {x:4.18, z:-2.03, w:3.28, d:1.18, h:.96},
  {...napSpot, w:1.04, d:1.07, h:.19},
  {x:.85, z:-5.76, w:.68, d:.7, h:1.4},
  {x:5.87, z:3.80, w:.84, d:3.1, h:3.14},
  {x:-4.93, z:3.9, w:2.72, d:3.36, h:.79},
  {x:-5.9, z:1.0, w:.86, d:1.41, h:1.06},
  {x:2.40, z:5.83, w:1.30, d:.68, h:.79},
  {x:5.83, z:-.71, w:.57, d:.56, h:2.25},
  {x:-5.83, z:-3.05, w:.61, d:.61, h:1.6},
  {x:3.45, z:-5.73, w:1.75, d:.64, h:.84},
  {x:-3.45, z:-5.73, w:1.75, d:.64, h:.84},
  {x:-3.87, z:-2.95, w:1.99, d:.28, h:2.26},
  {x:-4.93, z:5.47, w:2.72, d:.22, h:1.41}
];

export const walls = [-1,1].map(side=>({x:side*3.91, z:windowZ, w:4.98, d:.15, h:4.2}));
// The inset entrance projects beyond the rear wall into the spawn camera's path.
walls.push({x:0, z:6.22, w:2.18, d:.22, h:2.86});

export const words = {
  en: {
    home:'Harbourview Home', exit:'Exit', desk:'Card desk', lounge:'Roommate', mirror:'Wardrobe',
    bed:'Bed', scope:'Balcony', speaker:'Radio', harbour:'VICTORIA HARBOUR',
    fragments:'Fragments', viewFragments:'View fragments', readCard:'Read birthday card',
    greetDog:'Pet your dog', greetShark:'Say hi to Blåhaj', dress:'Open wardrobe',
    restOn:'Rest · Start at home', restOff:'Rest · Start at pier', scopeIn:'Look through scope',
    radioOn:'Turn on radio', radioOff:'Turn off radio',
    savedOn:'Rested and saved. Start at home is on.', savedOff:'Rested and saved. Start at home is off.',
    radioPlaying:'Harbour radio on', radioQuiet:'Harbour radio off', radioMuted:'Radio on. Game audio is muted.',
    dogToast:'Your roommate wags hello.', sharkToast:'Blåhaj gives you a fin wave.', swap:'Swap character',
    cardTitle:'Happy Birthday,', cardSub:'With love from Victoria Harbour',
    keepsake:'THE BIRTHDAY CARD', collect:'Collect a piece from each mission',
    pending:'Your birthday card is ready', radio:'HARBOUR RADIO'
  },
  'zh-Hant': {
    home:'維港海景屋企', exit:'離開', desk:'生日卡書桌', lounge:'室友', mirror:'衣櫃',
    bed:'床', scope:'露台', speaker:'收音機', harbour:'維多利亞港',
    fragments:'碎片', viewFragments:'查看生日卡碎片', readCard:'打開生日卡',
    greetDog:'摸摸狗狗', greetShark:'同鯊魚打招呼', dress:'打開衣櫃',
    restOn:'休息 · 喺屋企出發', restOff:'休息 · 喺碼頭出發', scopeIn:'用望遠鏡睇海景',
    radioOn:'開收音機', radioOff:'閂收音機',
    savedOn:'已休息同存檔，開啟咗「喺屋企出發」。', savedOff:'已休息同存檔，關閉咗「喺屋企出發」。',
    radioPlaying:'已開啟維港收音機', radioQuiet:'已關閉維港收音機', radioMuted:'收音機已開啟，遊戲處於靜音。',
    dogToast:'狗狗搖尾同你打招呼。', sharkToast:'鯊魚擺吓魚鰭同你打招呼。', swap:'切換角色',
    cardTitle:'生日快樂，', cardSub:'來自維多利亞港的祝福',
    keepsake:'生日卡', collect:'每個任務藏有一塊碎片',
    pending:'生日卡完成喇', radio:'維港收音機'
  }
};

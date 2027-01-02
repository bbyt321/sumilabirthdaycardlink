// Edit these values for the birthday recipient before building the offline bundle.
export const GAME_CONFIG = {
  playerName: "Sumila",
  giftMessagesEN:[
    'Happy birthday, Sumila! Your first stop is Hong Kong Island. May the year ahead be full of happy days.',
    'Even if the Kappas chase you into the sea, your plush shark will swim with you all the way across.',
    'You made it to the middle of the harbour! Here’s a tiny cape for your next adventure.',
    'The Avenue of Stars and the Symphony of Lights are shining just for you tonight.',
    'All five presents are yours! Visit Cake Island for your letter.'
  ],
  letterEN:{title:'Happy Birthday, Sumila!',date:'January 16',paragraphs:[
    'Happy birthday, Sumila!',
    'I made this little world for you. Race along the Central waterfront with your Samoyed or glide through the harbour as a plush shark. A new view is always waiting on the other shore.',
    'Come back for the festivals, or watch the Symphony of Lights at eight. I hope this year brings you good health, happiness and everything you wish for.'
  ],signature:'For a very special Sumila ♥'},
  gifts: [
    { id:'gift_central', at:[-850,501], place:'Observation Wheel', unlock:'birthdayCrown',
      title:'禮物 #1：中環的祝福', message:'Sumila 生日快樂！第一站就帶你由港島出發，今年一定要繼續開開心心！' },
    { id:'gift_pier', at:[-908,390], place:'Star Ferry Pier', unlock:'heartSunglasses',
      title:'禮物 #2：維港海風', message:'就算被河童警察追到跳海，都有隻 Ikea shark 陪你一齊游過對面海！' },
    { id:'gift_sea', at:[-410,-92], place:'Mid-harbour buoy', unlock:'miniCape',
      title:'禮物 #3：海中心彩蛋', message:'你竟然真係游咗出維港中間！獎勵你一件超人小披風，今日全香港你話事！' },
    { id:'gift_tst', at:[289.5,-374.4], place:'Avenue of Stars', unlock:'partyHat',
      title:'禮物 #4：星光大道', message:'今晚維港成個海景同幻彩詠香江都係為 Sumila 而開，記得影多幾張相！' },
    { id:'gift_westk', at:[-1179.7,-1175.8], place:'West Kowloon', unlock:'goldenRibbon',
      title:'禮物 #5：最後一塊拼圖', message:'齊晒 5 份禮物啦！快啲去維港海中心嘅巨型生日蛋糕，收下你嘅大驚喜！' }
  ],
  letter: {
    title:'Happy Birthday, Sumila! 🎂✨', date:'January 16',
    paragraphs:[
      'Sumila，1 月 16 號生日快樂！',
      '特別幫你整咗呢個只屬於你嘅維港 GTA 世界——無論你想做白松鼠狗喺海濱狂奔，定變身 Ikea shark 喺維港衝浪戲弄河童警察，呢度永遠都係你嘅專屬遊樂場。',
      '呢個遊戲會跟住現實香港嘅時間、天氣同每一個節日陪住你，每晚 8 點仲會準時為你亮起幻彩詠香江。',
      '祝你新一年身體健康、日日好心情、所有願望都成真！'
    ],
    signature:'送給最特別的 Sumila ♥'
  },
  marquee:[
    'HAPPY BIRTHDAY SUMILA! 🎂', "01.16 ★ SUMILA'S VICTORIA HARBOUR",
    'POMERANIAN & IKEA SHARK ON THE LOOSE!', 'WATCH OUT FOR KAPPA POLICE 🥒',
    'WISH YOU HAPPINESS EVERY DAY ♥'
  ],
  startTimeOfDay: "sunset"
};

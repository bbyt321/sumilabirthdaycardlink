// Drive the touch UI in Chromium. Move between distant checkpoints in the
// dev build, keeping the same conditions and persisted rewards as on a phone.
const {chromium}=require('playwright');
const {mkdirSync}=require('node:fs');
const assert=require('node:assert/strict');
const out='blender_renders/operation';

async function run(){
  const {default:anchors}=await import('../src/operation/anchors.js');
  const {deliveryCourse,swimBuoys}=await import('../src/operation/missions.js');
  const {layout}=await import('../src/layout.js');
  const {MAP_SCALE}=await import('../src/map-scale.js');
  mkdirSync(out,{recursive:true});
  const vite=await import('vite');
  const server=await vite.createServer({server:{host:'127.0.0.1',port:5292,watch:null,hmr:false}});
  await server.listen();
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width:860,height:395},isMobile:true,hasTouch:true,locale:'en-US',timezoneId:'Asia/Hong_Kong'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  page.setDefaultTimeout(90000);
  const tap=s=>page.tap(s);
  const close=id=>tap(`[data-close="${id}"]`);
  const shot=async name=>{
    if(process.argv.includes('--keyframes'))await page.evaluate(()=>{
      const g=harbour;
      g.capture?.(g.buildings?.room?.scene??g.scene,g.camera);
    });
    await page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});
  };
  const read=fn=>page.evaluate(fn);
  const save=()=>read(()=>JSON.parse(localStorage.getItem('vhc-save')));
  const ready=async()=>{
    await page.waitForSelector('#hud:not(.hidden)',{timeout:120000});
    // Slow software GPUs can render on demand while the simulation still runs.
    if(process.argv.includes('--keyframes'))await page.evaluate(()=>{
      const g=harbour;
      g.capture=g.renderer.render.bind(g.renderer);g.renderer.render=()=>{};
    });
  };
  const action=()=>tap('#interact-button');
  const travel=async id=>{
    await tap('#fragments-button');
    await tap(`[data-mission="${id}"]`);
    assert.equal(await read(()=>harbour.quests.tracked),id);
  };
  const move=point=>page.evaluate(([x,z])=>{
    const g=harbour;
    g.player.position.set(x,0,z);g.velocity.setScalar(0);
    g.updatePlayer(.016);g.quests.update(.016);g.buildings.update();g.updateCamera(1);g.updateHud();
  },point);
  const hold=async()=>{
    const b=await page.locator('#interact-button').boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
    try{
      await read(()=>{
        const g=harbour;
        for(let n=0;n<180&&g.holdInteraction;n++){
          g.updatePlayer(1/30);g.quests.update(1/30);g.buildings.update();
          if(!g.quests.active||g.quests.stage==='parcel')break;
        }
      });
    }finally{await page.mouse.up();}
  };
  const collected=async id=>{
    const {operation}=await save();
    assert(operation.fragments.includes(id),`Missing ${id}`);
    await read(()=>{if(!harbour.buildings.room)harbour.checkMissionTriggers();});
    assert.equal(await page.isVisible('#gift-modal'),false,`Gift interrupted ${id}`);
    assert.deepEqual(errors,[]);console.log('Collected',id,operation.fragments.length);
  };
  try{
    await require('./weather-fixture.cjs')(page);
    await page.clock.setFixedTime(new Date('2027-01-15T16:00:00+08:00'));
    await page.addInitScript(()=>{
      if(!localStorage.getItem('vhc-save'))localStorage.setItem('vhc-save',JSON.stringify({schema:2,operation:{waypoint:[0,-55]}}));
    });
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    await page.route('**/hk-map.json',async route=>{await gate;await route.continue();});
    await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded',timeout:90000});
    await page.waitForFunction(()=>!!window.harbour);
    await tap('#title-language');
    assert.equal(await page.getAttribute('html','lang'),'zh-Hant');
    await shot('title');release();await ready();
    await tap('#pause-button');
    assert.equal(await page.textContent('#graphics-value'),'中');
    await shot('pause-zh');await tap('#pause-language');
    assert.equal(await page.textContent('#graphics-value'),'Medium');
    await page.selectOption('#language-mode','zh-Hant');
    assert.equal((await save()).operation.language,'zh-Hant');
    await page.selectOption('#language-mode','phone');
    assert.equal((await save()).operation.language,'en');
    await tap('#graphics-button');await tap('#graphics-button');
    assert.equal((await save()).operation.quality,'low');
    await page.selectOption('#environment','rain');
    assert.equal(await read(()=>harbour.weather),'rain');
    await page.selectOption('#environment','live');
    assert(!await page.isVisible('#test-weather'));
    for(let i=0;i<5;i++)await tap('#preview-version');
    const original=await save();
    await page.selectOption('#festival-preview','birthday');
    await page.selectOption('#test-weather','storm');
    assert.deepEqual(await read(()=>[harbour.festivals.active,harbour.weather]),['birthday','storm']);
    await read(()=>{harbour.state.pack.cash=55000;harbour.combat.health=15;harbour.saveState();});
    assert.deepEqual(await save(),original);
    await page.fill('#custom-time','2027-10-31T21:00');
    await page.dispatchEvent('#custom-time','change');
    assert.equal(await read(()=>harbour.festivals.active),null);
    await tap('#end-preview');
    assert.deepEqual(await read(()=>[harbour.festivals.override,harbour.weather,harbour.state.pack.cash,harbour.combat.health]),[null,'clear',0,100]);
    await tap('[data-panel=harbour]');await close('pause-menu');
    const legacyWaypoint=[0,-41.25];
    assert.deepEqual((await save()).operation.waypoint,legacyWaypoint);
    assert.equal((await save()).operation.waypointScale,MAP_SCALE);
    await page.waitForFunction(([x,z])=>{
      const p=harbour.player.position;
      return document.querySelector('#radar-distance span').textContent===`${Math.round(Math.hypot(x-p.x,z-p.z))} m`;
    },legacyWaypoint);
    await tap('#minimap');await tap('#map-clear');await close('travel-menu');
    console.log('Title and pause language, quality, rain, hidden preview and restoration passed');
    await tap('#fragments-button');await shot('missions');await close('fragment-modal');
    await travel('bank');await action();
    await move([0,-5.35]);await shot('vault');await hold();
    assert.equal(await read(()=>harbour.quests.stage),'parcel');
    await action();assert.equal(await read(()=>harbour.state.wanted),2);
    await tap('#leave-button');await move(anchors.heist.drop);await action();await collected('bank');
    await travel('drive');await action();
    assert(await read(()=>!!harbour.player.userData.mounted));
    await tap('#switch-button');await page.waitForFunction(()=>harbour.state.character==='shark'&&!harbour.player.userData.morphModel);
    assert(await read(()=>!!harbour.player.userData.mounted));await shot('drive');
    for(const pt of deliveryCourse.path.slice(1))await move(pt);
    await collected('drive');
    await travel('swim');await action();await tap('#switch-button');
    await page.waitForFunction(()=>harbour.state.character==='dog');
    assert.equal(await read(()=>harbour.quests.visited.size),1);
    await tap('#switch-button');await page.waitForFunction(()=>harbour.state.character==='shark');
    for(const pt of swimBuoys.slice(1))await move(pt);
    await move(anchors.swim.capsule);await action();await collected('swim');
    await travel('signal');await action();await move([0,-5.35]);await action();
    assert(await read(()=>harbour.buildings.room.isRoof));
    await move([0,-5.35]);await shot('rooftop');await hold();await collected('signal');
    await travel('van');await action();
    await read(()=>{
      const g=harbour,v=g.quests.van;
      g.player.position.copy(v.position);g.player.position.x+=Math.cos(v.rotation.y)*2;
      g.player.position.z-=Math.sin(v.rotation.y)*2;g.quests.update(.02);g.buildings.update();
    });
    assert(await read(()=>harbour.quests.stopped>0));await shot('cake-van');await action();await collected('van');
    const [,tstX,tstZ]=layout.points.travel.find(([name])=>name==='Tsim Sha Tsui');
    await move([tstX+1.5,tstZ-1.4]);await read(()=>harbour.catchPlayer());
    await page.waitForSelector('#busted:visible');
    assert(await read(()=>harbour.bustedUntil-harbour.time>2.5));
    await page.waitForSelector('#busted',{state:'hidden',timeout:60000});
    assert(await page.evaluate(([x,z])=>Math.hypot(harbour.player.position.x-x,harbour.player.position.z-z)<1,[tstX,tstZ]));
    assert.equal((await save()).operation.fragments.length,5);
    await travel('escape');await action();
    assert.equal(await read(()=>harbour.state.wanted),3);
    await tap('#pause-button');const remaining=await read(()=>harbour.quests.remaining);
    await read(()=>harbour.quests.update(20));assert.equal(await read(()=>harbour.quests.remaining),remaining);
    await close('pause-menu');
    await read(()=>{for(let i=0;i<1351;i++)harbour.quests.update(1/30);});
    await collected('escape');assert.equal((await save()).operation.card,'pending');
    await page.reload({waitUntil:'domcontentloaded'});await ready();
    assert.equal(await read(()=>harbour.state.operation.quality),'low');
    assert(await read(()=>harbour.festivals.celebrating));
    await read(()=>{const g=harbour;g.time=g.festivals.finaleAt+3;g.environment.update(3,true);g.festivals.update(.02);g.updateCamera(1);g.world.update(g.camera.position,g.camera,g.time,false);});
    assert(!await page.isVisible('#fragments-button'));
    await shot('finale');
    await read(()=>{const g=harbour;g.time=g.festivals.finaleAt+7.2;g.festivals.update(.02);});
    await page.waitForSelector('#birthday-modal:visible');await shot('card');
    await close('birthday-modal');assert.equal((await save()).operation.card,'framed');
    assert(await page.isVisible('#fragments-button'));
    assert.equal(await read(()=>harbour.camera.fov),66);
    await tap('#pause-button');await tap('#replay-birthday');
    assert(await read(()=>harbour.festivals.celebrating));
    await read(()=>{const g=harbour;g.time+=11;g.festivals.update(.02);});
    await close('birthday-modal');assert.equal((await save()).operation.fragments.length,6);
    console.log('Nearest-pier respawn, pending finale reload, framing and replay passed');
    await tap('#pause-button');await tap('#go-home');await shot('home');
    const {stations}=await import('../src/operation/home/layout.js');
    assert(await read(()=>harbour.buildings.room.isHome));
    for(const {x,z,id} of stations){
      await move([x,z]);await action();
      if(id==='desk')await close('birthday-modal');
      if(id==='mirror'){assert(await page.isVisible('#wardrobe-panel'));await close('pause-menu');}
      if(id==='scope'){await shot('balcony');await tap('#game-canvas');}
      if(id==='speaker')assert((await save()).operation.speaker);
      if(id==='bed')assert((await save()).operation.home);
    }
    await tap('#switch-button');await page.waitForFunction(()=>harbour.state.character==='dog');
    await page.reload({waitUntil:'domcontentloaded'});await ready();
    assert(await read(()=>harbour.buildings.room?.isHome));await tap('#leave-button');
    await tap('#radar-north');assert((await save()).operation.north);
    await tap('#minimap');await shot('chart');
    for(const layer of ['missions','vehicles','police','home','holiday','all']){
      const button=`[data-map-filter=${layer}]`;await tap(button);
      assert.equal(await page.getAttribute(button,'aria-pressed'),'true');
    }
    const map=await page.locator('#map-canvas').boundingBox();
    const x=map.x+map.width*.54,y=map.y+map.height*.44;
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,d)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:d?[{x:x-d,y,id:0},{x:x+d,y,id:1}]:[]});
    await touch('touchStart',30);await touch('touchMove',85);await touch('touchEnd');
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+42,y+25,{steps:6});await page.mouse.up();
    assert.equal((await save()).operation.waypoint,null);
    await page.touchscreen.tap(x,y);
    const {waypoint,waypointScale}=(await save()).operation;
    assert(Array.isArray(waypoint));assert.equal(waypointScale,MAP_SCALE);
    await tap('#map-center');await shot('waypoint');await close('travel-menu');
    await page.reload({waitUntil:'domcontentloaded'});await ready();await tap('#leave-button');
    assert.deepEqual(await read(()=>harbour.state.operation.waypoint),waypoint);
    await tap('#minimap');await tap('#map-clear');
    assert.equal((await save()).operation.waypoint,null);await close('travel-menu');
    assert.deepEqual(errors,[]);
    console.log('All home stations, indoor swap, home respawn, chart and return to street passed');
  }catch(e){
    console.error(await read(()=>({mission:harbour.quests?.active,stage:harbour.quests?.stage,action:harbour.quests?.action(),wanted:harbour.state.wanted,room:harbour.buildings?.room?.door?.id})).catch(()=>null));
    await shot('failure').catch(()=>{});throw e;
  }finally{await browser.close();await server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

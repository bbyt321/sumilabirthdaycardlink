// Run with Playwright installed. Serve only the app bundle under test on a temporary loopback port.
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync,mkdirSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {extname}=require('node:path');
const apk=process.argv.filter(s=>s.endsWith('.apk')).at(-1);
const source=process.argv.includes('--source');
const updates=process.argv.includes('--updates');
const language=process.argv.includes('--language');
const out='blender_renders';
const types={'.glb':'model/gltf-binary','.js':'application/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};

async function run(){
  mkdirSync(out,{recursive:true});
  let server,origin;
  if(source){
    const vite=await import('vite');
    server=await vite.createServer({server:{host:'127.0.0.1',port:5266,watch:null,hmr:false}});
    await server.listen();
    origin=server.resolvedUrls.local[0];
  } else {
    server=createServer((req,res)=>{
      const file=req.url==='/'?'index.html':req.url.slice(1);
      if(!/^(index\.html|hk-map\.json|harbour-chart\.webp|assets\/[\w.-]+)$/.test(file)) return res.writeHead(404).end();
      try{
        const data=apk ? execFileSync('unzip',['-p',apk,'assets/public/'+file],{maxBuffer:32*1024*1024}):readFileSync('dist/'+file);
        res.writeHead(200,{'Content-Type':types[extname(file)]}).end(data);
      } catch {res.writeHead(404).end();}
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    origin=`http://127.0.0.1:${server.address().port}/`;
  }
  let browser;
  try {
    browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    const errors=[];
    async function start(touch){
      const page=await browser.newPage({viewport:touch?{width:860,height:395}:{width:1120,height:630},deviceScaleFactor:touch?1.5:1,isMobile:touch,hasTouch:touch,locale:language?'zh-HK':'en-US'});
      page.setDefaultTimeout(90000);
      const weatherUrl=await require('./weather-fixture.cjs')(page);
      page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
      page.on('console',msg=>{if(msg.type()==='error'){console.error(msg.text());errors.push(msg.text());}});
      const {pages,releasesApi}=await import('../docs/releases.js');
      page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin)&&req.url()!==weatherUrl&&
        !(updates&&[pages+'update.json',releasesApi].includes(req.url()))) errors.push(req.url());});
      if(updates){
        await page.addInitScript(()=>{window.androidBridge={};});
        const current=require('../package.json').version;
        const next=`${Number(current.split('.')[0])+1}.0.0`;
        const name=`Victoria-Harbour-Chaos-${next}.apk`;
        const url=`https://github.com/bbyt321/sumilabirthdaycardlink/releases/download/v${next}/${name}`;
        let mode='new',requests=0;
        await page.route(pages+'update.json',route=>{
          requests++;
          if(mode==='offline')return route.abort('internetdisconnected');
          return route.fulfill({json:{version:current,size:12345678},headers:{'Access-Control-Allow-Origin':'*'}});
        });
        await page.route(releasesApi,route=>{
          requests++;
          if(mode==='offline')return route.abort('internetdisconnected');
          return route.fulfill({json:mode==='new'?{tag_name:`v${next}`,assets:[{name,state:'uploaded',size:20123456,browser_download_url:url}]}:{},headers:{'Access-Control-Allow-Origin':'*'}});
        });
        await page.goto(origin);
        await page.waitForSelector('#update-modal:not(.hidden)');
        assert.equal(await page.getAttribute('#update-download','href'),url);
        assert.equal(await page.textContent('#update-current'),`Installed version ${current}`);
        assert.equal(await page.textContent('#update-size'),'20.1 MB');
        await page.screenshot({path:`${out}/update.png`});
        await page.tap('[data-close="update-modal"]');
        await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
        await page.tap('#pause-button');
        assert.equal(requests,2);
        await page.tap('#update-check-button');
        await page.waitForSelector('#update-modal:not(.hidden)');
        await page.tap('[data-close="update-modal"]');
        assert(await page.isVisible('#pause-menu'));
        mode='current';
        await page.tap('#update-check-button');
        await page.waitForFunction(()=>document.querySelector('#update-status').textContent==='Up to date');
        mode='offline';
        await page.tap('#update-check-button');
        await page.waitForFunction(()=>document.querySelector('#update-status').textContent.includes('retry'));
        await page.tap('[data-close="pause-menu"]');
        assert.equal(requests,8);
        assert.deepEqual(errors.filter(e=>!e.includes('ERR_INTERNET_DISCONNECTED')),[]);
        console.log('Android-mode update prompt, URL, Later, cooldown, manual check, current version and offline retry passed');
        return page;
      }
      await page.goto(origin);
      await page.waitForFunction(()=>document.querySelector('.is-ready')||document.querySelector('#loading-status').textContent.includes('Could not load'));
      assert.deepEqual(errors,[]);
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.is-ready')).opacity==='0');
      return page;
    }
    async function snapshot(page,name){
      const result=await page.evaluate(async()=>{
        const c=document.querySelector('#game-canvas');
        const test=document.createElement('canvas');test.width=64;test.height=32;
        const ctx=test.getContext('2d');
        await new Promise(resolve=>requestAnimationFrame(()=>{ctx.drawImage(c,0,0,64,32);resolve();}));
        const pixels=ctx.getImageData(0,0,64,32).data;
        const colors=new Set(new Uint32Array(pixels.buffer)).size;
        const g=window.harbour;
        return {colors,size:[c.width,c.height],calls:g?.renderer.info.render.calls,triangles:g?.renderer.info.render.triangles};
      });
      console.log(name,result);
      await page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});
      assert(result.colors>80,'blank game canvas');
      const blocked=await page.evaluate(()=>[...document.querySelectorAll('#hud button,#minimap,#stick-zone')].filter(el=>{
        const r=el.getBoundingClientRect();
        if(!r.width||!r.height)return false;
        const min=el.matches('.action-button,#switch-button')?52:44;
        return r.width<min||r.height<min||r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight||
          !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }).map(el=>el.id||el.dataset.control));
      assert.deepEqual(blocked,[],`Unreachable controls in ${name}`);
      if(source)assert(result.calls<100,'draw-call budget');
    }
    async function confirmCharacter(page){
      const check=await page.evaluate(()=>{
        const g=window.harbour,r=g.renderer,canvas=document.createElement('canvas');
        canvas.width=240;canvas.height=144;
        const ctx=canvas.getContext('2d');
        const pixels=()=>{
          r.render(g.scene,g.camera);
          ctx.drawImage(r.domElement,0,0,240,144);
          return ctx.getImageData(32,20,176,117).data;
        };
        const shown=pixels();g.player.visible=false;
        const hidden=pixels();g.player.visible=true;
        r.render(g.scene,g.camera);
        let count=0;
        for(let i=0;i<shown.length;i+=4)if(Math.abs(shown[i]-hidden[i])+Math.abs(shown[i+1]-hidden[i+1])+Math.abs(shown[i+2]-hidden[i+2])>24)count++;
        return {model:g.state.character,visiblePixels:count,distance:g.camera.position.distanceTo(g.player.position)};
      });
      console.log('Character visibility',check);
      assert(check.visiblePixels>120&&check.distance>.6,'companion obscured or camera clipped');
    }
    const page=await start(true);
    if(updates)return;
    if(language){
      const openSettings=async(mode,lang)=>{
        await page.tap('#pause-button');
        assert.equal(await page.inputValue('#language-mode'),mode);
        assert.equal(await page.getAttribute('html','lang'),lang);
        assert.equal(await page.textContent('#graphics-value'),lang==='en'?'Medium':'中');
      };
      const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('vhc-save')).operation);
      await openSettings('phone','zh-Hant');
      await page.selectOption('#language-mode','en');
      assert.equal((await saved()).languageMode,'en');
      await page.reload();await page.waitForSelector('#hud:not(.hidden)');
      await openSettings('en','en');
      await page.selectOption('#language-mode','phone');
      assert.equal((await saved()).language,'zh-Hant');
      assert.equal((await saved()).languageMode,'phone');
      await page.tap('[data-close=pause-menu]');
      await page.tap('#fragments-button');
      assert.match(await page.textContent('#fragment-heading'),/生日卡碎片/);
      assert.match(await page.textContent('[data-mission=bank]'),/銀行/);
      await page.screenshot({path:`${out}/operation-language.png`});
      assert.deepEqual(errors,[]);
      console.log('Fresh zh-HK install, persistent English override and return to phone language passed');
      return;
    }
    await snapshot(page,source?'development':'harbour');
    if(source)await confirmCharacter(page);
    if(process.argv.includes('--buildings')){
      if(source){
        const checks=await page.evaluate(()=>{
          const g=window.harbour,c=g.camera,initial=g.cameraYaw;
          const checks={};
          checks.default=c.fov===66&&g.cameraDistance>2;
          checks.packs=!!g.dog.getObjectByName('Backpack')&&!!g.shark.getObjectByName('Backpack');
          checks.turns=[Math.PI,1.1,-2.2,0].every(angle=>{
            g.cameraYaw=initial+angle;g.updateCamera(.016);c.updateMatrixWorld();
            const center=g.follow.anchor.clone().project(c);
            const dir=c.getWorldDirection(center.clone());
            return center.x<-.08&&center.x>-.3&&center.y<-.2&&center.y>-.55&&
              c.position.distanceTo(g.player.position)>2&&Math.abs(dir.x*Math.cos(g.cameraYaw)-dir.z*Math.sin(g.cameraYaw))<1e-6;
          });
          return checks;
        });
        console.log('Framing',checks);assert(Object.values(checks).every(Boolean));
      }
      const tap=selector=>page.tap(selector);
      await tap('#pause-button');
      await page.selectOption('#camera-view','extra');
      await tap('[data-close=pause-menu]');
      if(source)await page.waitForFunction(()=>window.harbour.camera.fov===73);
      await tap('#minimap');await tap('#map-tabs button:last-child');
      assert.equal(await page.locator('#venues button').count(),4);
      await page.screenshot({path:`${out}/buildings.png`});
      async function enter(type){
        await tap(`[data-venue=${type}]`);
        await page.waitForSelector('#interact-button:visible');
        if(type==='bank')await snapshot(page,'bank-door');
        await tap('#interact-button');
        await page.waitForSelector('body.indoors');
        await snapshot(page,type);
      }
      async function approach(){
        const stick=await page.locator('#stick-zone').boundingBox();
        await page.mouse.move(stick.x+stick.width/2,stick.y+stick.height*.15);
        await page.mouse.down();
        try{await page.waitForSelector('#interact-button:visible',{timeout:20000});}
        finally{await page.mouse.up();}
      }
      await enter('bank');await approach();
      assert.match(await page.textContent('#interact-button'),/Gold bar/);
      await tap('#interact-button');
      await page.waitForFunction(()=>document.querySelector('#bag-count').textContent==='1');
      await tap('#bag-button');
      assert.match(await page.textContent('#pack-items'),/Gold bar/);
      await page.screenshot({path:`${out}/backpack.png`});
      await tap('#pack-action');await enter('shop');await approach();
      await tap('#interact-button');
      assert.equal(await page.textContent('#pack-title'),'Exchange');
      await tap('#pack-action');
      assert.equal(await page.textContent('#pack-cash'),'HK$600');
      await tap('#pack-tabs button:last-child');
      const pulse=page.locator('#pack-items>div').filter({hasText:'Pulse blaster'}).getByRole('button');
      await pulse.scrollIntoViewIfNeeded();
      await page.screenshot({path:`${out}/exchange.png`});
      await pulse.tap();
      assert.equal(await page.textContent('#pack-cash'),'HK$0');
      assert.equal(await pulse.textContent(),'Equipped');
      await tap('[data-close=pack-menu]');await tap('#leave-button');
      assert.equal(await page.textContent('#weapon-name'),'Pulse blaster');
      assert(await page.isVisible('[data-control=fire]'));
      await tap('[data-control=fire]');
      await page.setViewportSize({width:640,height:320});
      for(const type of ['office','gallery']){
        await tap('#minimap');await tap('#map-tabs button:last-child');
        await enter(type);await approach();await tap('#interact-button');
        await tap('#leave-button');
      }
      await page.reload();await page.waitForSelector('#hud:not(.hidden)');
      assert.equal(await page.textContent('#weapon-name'),'Pulse blaster');
      assert.equal(await page.textContent('#bag-count'),'2');
      assert.equal(await page.inputValue('#camera-view'),'extra');
      assert.deepEqual(errors,[]);
      console.log('All four interiors, touch movement, loot, shop, weapon purchase, exits and reload passed');
      return;
    }
    if(process.argv.includes('--quick')){assert.deepEqual(errors,[]);return;}
    await page.tap('#minimap');
    await page.waitForSelector('#travel-menu:not(.hidden)');
    assert.equal(await page.locator('.stations button').count(),6);
    await page.screenshot({path:`${out}/travel.png`});
    await page.getByRole('button',{name:'Tsim Sha Tsui',exact:true}).tap();
    await page.waitForSelector('#travel-menu.hidden',{state:'hidden'});
    await page.tap('#minimap');
    await page.getByRole('button',{name:'Central',exact:true}).tap();
    const stick=await page.locator('#stick-zone').boundingBox();
    const before=source?await page.evaluate(()=>window.harbour.player.position.toArray()):null;
    await page.mouse.move(stick.x+stick.width*.5,stick.y+stick.height*.1);
    await page.mouse.down();
    if(source)await page.waitForFunction(([x,,z])=>{
      const p=window.harbour.player.position;
      return Math.hypot(x-p.x,z-p.z)>.1;
    },before);
    else await page.waitForFunction(()=>document.querySelector('#stick-knob').style.transform.startsWith('translate'));
    await page.mouse.up();
    await page.tap('[data-control=switch]');
    await page.waitForFunction(()=>document.querySelector('#character-name').textContent==='Ikea shark');
    await page.tap('[data-control=weapon]');
    await page.waitForFunction(()=>document.querySelector('#weapon-name').textContent==='Foam cannon');
    await page.tap('[data-control=fire]');
    await page.tap('#pause-button');
    await page.waitForSelector('#pause-menu:not(.hidden)');
    await page.tap('#graphics-button');
    assert.equal(await page.locator('#graphics-value').textContent(),'High');
    await page.tap('#unstuck-button');
    await page.tap('#theme-button');
    if(source){
      await page.evaluate(async()=>{
        const g=window.harbour;
        const {mapPosition}=await import('/map-scale.js');
        g.player.position.copy({...mapPosition(-420,-85),y:-.47});g.cameraYaw=2.51;g.cameraPitch=.065;g.player.rotation.y=1.15;g.updateCamera(1);
      });
    }
    await snapshot(page,'night');
    await page.tap('#theme-button');
    if(source){
      await page.evaluate(async()=>{
        const g=window.harbour;
        const {mapPosition}=await import('/map-scale.js');
        g.player.position.copy({...mapPosition(-676,130),y:-.47});g.cameraYaw=2.48;g.cameraPitch=.09;g.player.rotation.y=1.46;
        g.cameraDistance=1.18;g.updateCamera(1);
      });
      await snapshot(page,'swimming');
      await confirmCharacter(page);
      await page.evaluate(async()=>{
        const {mapPosition}=await import('/map-scale.js');
        const g=window.harbour;g.player.position.copy({...mapPosition(-56,-359.1),y:0});g.cameraYaw=2.71;g.cameraPitch=.14;
        g.player.rotation.y=1.78;g.cameraDistance=1.3;g.updateCamera(1);
      });
      await snapshot(page,'promenade');
      await confirmCharacter(page);
    }
    await page.setViewportSize({width:1030,height:460});
    assert.equal(await page.locator('.action-primary').isVisible(),true);
    await page.setViewportSize({width:640,height:320});
    await snapshot(page,'compact');
    if(source){
      await page.evaluate(()=>{
        const g=window.harbour;
        g.resetPlayerAtPier();g.player.position.copy(g.vehicles[0].position);g.updateCamera(1);g.updateHud();
      });
      const ride=page.locator('[data-control=ride]');
      await ride.tap();
      await page.waitForFunction(()=>document.querySelector('[data-control=ride]').textContent==='Exit');
      assert(!await page.isVisible('[data-control=fire]'));
      assert(!await page.isVisible('[data-control=jump]'));
      await snapshot(page,'driving');
      await ride.tap();
      await page.waitForFunction(()=>!window.harbour.player.userData.mounted);
      await page.waitForSelector('[data-control=jump]:visible');
      const checks=await page.evaluate(async()=>{
        const g=window.harbour;
        const {passable,isWater,layout,district,groundAt}=await import('/harbour.js');
        const {mapPoint,MAP_SCALE}=await import('/map-scale.js');
        const checks={};
        const p=g.player.position;
        const stops=layout.points;
        checks.geometry=district.blocks.length>20000&&district.roads.length>30000&&groundAt(0,0)===0;
        checks.piers=!isWater(...mapPoint([-907,326]))&&isWater(...mapPoint([-872,356]))&&!isWater(...mapPoint([-48,-398]));
        checks.buildings=!passable(...mapPoint([-1105,521]))&&!passable(...mapPoint([-48,-398]))&&passable(...stops.spawn);
        checks.vehicles=!passable(0,0,0,'car')&&!passable(...mapPoint([-907,326]),0,'boat')&&passable(0,0,0,'boat');
        checks.rides=stops.rides.every(([type,x,z])=>passable(x,z,0,type.endsWith('boat')?'boat':'car'));
        checks.stations=stops.travel.every(([,x,z])=>passable(x,z)&&!isWater(x,z));
        checks.markers=[stops.cake,...stops.rally,...stops.gifts.slice(0,-1)].every(([x,z])=>passable(x,z)&&!isWater(x,z))&&isWater(...stops.ferry);
        checks.ferryRoutes=g.routes.every((route,i)=>Math.abs(route.getLength()-[1012,1414][i]*MAP_SCALE)<1&&route.getPoints(150).every(pt=>isWater(pt.x,pt.y)));
        checks.rigs=g.dog.userData.bones.FrontLPaw.isBone&&g.shark.userData.bones.Fluke.isBone;
        g.resetPlayerAtPier();
        p.copy(g.vehicles[0].position);g.tryRide();
        checks.taxi=g.player.userData.mounted===g.vehicles[0]&&g.player.visible;
        const original=g.state.character;
        g.paused=false;g.switchCharacter();
        checks.mountedSwap=g.player.userData.mounted===g.vehicles[0]&&g.state.character!==original;
        g.switchCharacter();g.paused=true;
        g.cameraYaw=0;g.input.keys.add('w');
        for(let i=0;i<185;i++)g.updatePlayer(1/30);
        checks.waterBarrier=!isWater(p.x,p.z)&&p.z<stops.rides[0][2];
        g.input.reset();g.tryRide();
        checks.exit=g.player.visible&&!g.player.userData.mounted;
        p.copy(g.vehicles[4].position);g.tryRide();
        checks.boat=g.player.userData.mounted?.userData.isBoat===true;
        p.copy(g.ferryMarker.position);g.checkMissionTriggers();g.tryRide();
        checks.ferry=g.state.missions[0];
        g.player.userData.actionCooldown=0;g.paused=false;g.switchCharacter();g.paused=true;
        p.copy(g.cakeMarker.position);g.checkMissionTriggers();
        checks.cake=g.state.missions[1];
        for(const mark of g.rallyMarkers){
          p.copy(mark.position);g.player.userData.actionCooldown=0;g.performAction();
        }
        checks.rally=g.state.missions[2]&&g.state.rallyProgress===5;
        g.pursuit.clear();
        for(const gift of [...g.gifts].reverse()){
          p.copy(gift.position);g.checkMissionTriggers();g.toggleModal('gift-modal',false);
        }
        checks.gifts=g.state.missions[3]&&g.state.giftIds.length===5;
        checks.island=g.cake.visible&&!g.state.finale;
        p.copy(g.cake.position);g.updatePlayer(.03);g.festivals.update(.03);
        checks.legacyLetter=g.state.operation.card==='collecting'&&p.y>=3;
        g.time+=7.1;g.festivals.update(.03);
        const restored=g.loadState();
        checks.save=!restored.finale&&restored.missions.every(Boolean)&&restored.rallyProgress===5;
        checks.pooled=g.effects.pool.length===768;
        return checks;
      });
      console.log('Simulation checks',checks);
      assert(Object.values(checks).every(Boolean));
      await page.waitForSelector('#letter-modal:not(.hidden)');
      await page.tap('[data-close="letter-modal"]');
      assert(await page.evaluate(()=>window.harbour.loadState().finale));
    }
    await page.close();
    const desktop=await start(false);
    await snapshot(desktop,'wide');
    await desktop.close();
    assert.deepEqual(errors,[]);
    console.log('Movement, swap, pause, graphics, return to pier, lighting, canvas and offline asset checks passed.');
  } finally {
    await browser?.close();
    await server.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});

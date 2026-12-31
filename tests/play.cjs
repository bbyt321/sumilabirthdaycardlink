// Run with Playwright installed. Serve only the app bundle under test on a temporary loopback port.
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync,mkdirSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {extname}=require('node:path');
const apk=process.argv.find(s=>s.endsWith('.apk'));
const source=process.argv.includes('--source');
const out='blender_renders';
const types={'.glb':'model/gltf-binary','.js':'application/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp'};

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
      if(!/^(index\.html|assets\/[\w.-]+)$/.test(file)) return res.writeHead(404).end();
      try{
        const data=apk ? execFileSync('unzip',['-p',apk,'assets/public/'+file],{maxBuffer:4*1024*1024}):readFileSync('dist/'+file);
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
      const page=await browser.newPage({viewport:touch?{width:860,height:395}:{width:1120,height:630},deviceScaleFactor:touch?1.5:1,isMobile:touch,hasTouch:touch});
      page.setDefaultTimeout(90000);
      page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
      page.on('console',msg=>{if(msg.type()==='error'){console.error(msg.text());errors.push(msg.text());}});
      page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin)) errors.push(req.url());});
      await page.goto(origin);
      await page.waitForSelector('.is-ready');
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
      if(source)assert(result.calls<100,'draw-call budget');
    }
    const page=await start(true);
    await snapshot(page,source?'development':'harbour');
    if(process.argv.includes('--quick'))return;
    const stick=await page.locator('#stick-zone').boundingBox();
    const before=await page.locator('#objective-distance').textContent();
    await page.mouse.move(stick.x+stick.width*.5,stick.y+stick.height*.1);
    await page.mouse.down();
    await page.waitForFunction(old=>document.querySelector('#objective-distance').textContent!==old,before);
    await page.mouse.up();
    await page.tap('[data-control=switch]');
    await page.waitForFunction(()=>document.querySelector('#character-name').textContent==='BLÅHAJ');
    await page.tap('#pause-button');
    await page.waitForSelector('#pause-menu:not(.hidden)');
    await page.tap('#graphics-button');
    assert.equal(await page.locator('#graphics-value').textContent(),'HIGH DETAIL');
    await page.tap('#unstuck-button');
    await page.tap('#theme-button');
    if(source){
      await page.evaluate(()=>{
        const g=window.harbour;
        g.player.position.set(-70,0,44);g.cameraYaw=2.79;g.cameraPitch=.08;g.updateCamera(1);
      });
    }
    await snapshot(page,'night');
    await page.tap('#theme-button');
    if(source){
      await page.evaluate(()=>{
        const g=window.harbour;
        g.player.position.set(-134,0,139);g.cameraYaw=-1.92;g.cameraPitch=.025;g.updateCamera(1);
      });
      await snapshot(page,'promenade');
    }
    await page.setViewportSize({width:1030,height:460});
    assert.equal(await page.locator('.action-primary').isVisible(),true);
    await page.setViewportSize({width:640,height:320});
    await snapshot(page,'compact');
    if(source){
      const checks=await page.evaluate(async()=>{
        const g=window.harbour;
        const {passable,isWater}=await import('/src/harbour.js');
        const checks={};
        const p=g.player.position;
        checks.piers=!isWater(-118,110)&&isWater(-104,110)&&!isWater(140,-100);
        checks.buildings=!passable(-150,264)&&!passable(-33,-155)&&passable(-108,143);
        checks.vehicles=!passable(0,0,0,'car')&&!passable(-118,110,0,'boat')&&passable(-104,110,0,'boat');
        p.copy(g.vehicles[0].position);g.tryRide();
        checks.taxi=g.player.userData.mounted===g.vehicles[0]&&!g.player.visible;
        g.cameraYaw=0;g.input.keys.add('w');
        for(let i=0;i<185;i++)g.updatePlayer(1/30);
        checks.waterBarrier=!isWater(p.x,p.z)&&p.z<133;
        g.input.reset();g.tryRide();
        checks.exit=g.player.visible&&!g.player.userData.mounted;
        p.set(-109,0,118);g.tryRide();
        checks.boat=g.player.userData.mounted?.userData.isBoat===true;
        p.set(140,0,-87);g.checkMissionTriggers();g.tryRide();
        checks.ferry=g.state.missions[0];
        g.player.userData.actionCooldown=0;g.switchCharacter();
        p.copy(g.cakeMarker.position);g.checkMissionTriggers();
        checks.cake=g.state.missions[1];
        for(const mark of g.rallyMarkers){
          p.copy(mark.position);g.player.userData.actionCooldown=0;g.performAction();
        }
        checks.rally=g.state.missions[2]&&g.state.rallyProgress===5;
        for(const gift of g.gifts){p.copy(gift.position);g.checkMissionTriggers();}
        checks.gifts=g.state.missions[3];
        checks.finale=g.cake.visible&&g.state.finale;
        const restored=g.loadState();
        checks.save=restored.finale&&restored.missions.every(Boolean)&&restored.rallyProgress===5;
        checks.pooled=g.effects.pool.length===256;
        return checks;
      });
      console.log('Simulation checks',checks);
      assert(Object.values(checks).every(Boolean));
      await page.waitForSelector('#letter-modal:not(.hidden)');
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

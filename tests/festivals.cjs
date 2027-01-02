const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {writeFileSync,mkdirSync}=require('node:fs');

async function run(){
  const {mapPoint}=await import('../src/map-scale.js');
  const {GAME_CONFIG}=await import('../config.js');
  const gifts=GAME_CONFIG.gifts.map(({at})=>mapPoint(at));
  const mapView=([x,y,z])=>{
    const [u,v]=mapPoint([x,z]);
    return [u,y,v];
  };
  const vite=await import('vite');
  const server=await vite.createServer({server:{host:'127.0.0.1',port:5284,watch:null,hmr:false}});
  await server.listen();
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const folder='blender_renders/festivals';mkdirSync(folder,{recursive:true});
  try{
    const errors=[];
    const page=await browser.newPage({viewport:{width:880,height:408},hasTouch:true,isMobile:true});
    page.setDefaultTimeout(90000);
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
    await require('./weather-fixture.cjs')(page);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('.is-ready',{state:'attached'});
    await page.tap('#pause-button');
    assert(!await page.isVisible('#festival-preview'));
    for(let i=0;i<5;i++)await page.tap('#preview-version');
    await page.selectOption('#festival-preview','birthday');
    await page.screenshot({path:`${folder}/panel.png`});
    await page.tap('#visit-event');
    await page.tap('#photo-button');
    assert(!await page.isVisible('#hud'));
    await page.tap('#game-canvas');
    assert(await page.isVisible('#hud'));
    const locations=await page.evaluate(async gifts=>{
      const g=window.harbour;g.paused=true;
      const {passable,isWater}=await import('/harbour.js');
      const {eggs}=await import('/activities.js');
      const test=({x,z})=>[passable(x,z),isWater(x,z)];
      return {gifts:gifts.map(([x,z])=>test({x,z})),giftMarkers:g.gifts.map(({position:{x,z}})=>[x,z]),eggs:eggs.map(test),
        patrols:g.kappas.map(k=>[k.userData.role,...test(k.position)]),people:g.crowd.people.length};
    },gifts);
    assert.deepEqual(locations.giftMarkers,gifts);
    console.log('Map checks',locations);
    const views=[
      ['birthday',[-454,10,32],[-452,2,-30]],
      ['lny',[-857,3,386],[-858,6,410]],
      ['easter',[-865,2,390],[-853,1.7,397]],
      ['dragonBoat',[-744,4,88],[-756,1,99]],
      ['midAutumn',[-847,1,231],[-840,5,215]],
      ['christmas',[-1189,5,-1106],[-1189,18,-1162]],
      ['nye',[-1115,16,-1020],[-1118,29,-1194]],
      ['marquee',[-1115,16,-1020],[-1118,29,-1194]],
      ['show',[-452,5,18],[-820,120,775]],
      ['patrol',[-876,1.1,390],[-886,1.12,390]],
    ];
    for(const [name,eye,focus] of views){
      const result=await page.evaluate(async({name,eye,focus})=>{
        const g=window.harbour,f=g.festivals,p=g.player.position;
        const {hkt}=await import('/calendar.js');
        if(name==='show')f.setClock(hkt(2027,1,16,20));
        else if(name==='patrol')f.setClock(hkt(2027,6,22,14));
        else f.previewFestival(name==='marquee'?'birthday':name);
        if(name==='nye')f.setClock(hkt(2027,12,31,23,59,53));
        g.time=.31;p.set(...eye);g.player.visible=false;g.camera.position.set(...eye);g.camera.lookAt(...focus);
        g.crowd.update(.03,g.time,p);g.updateKappas(.03);g.updateWorld(.03);f.update(.03);
        g.world.update(p,g.camera,g.time,false);g.effects.update(.03,g);g.combat.update();
        g.renderer.render(g.scene,g.camera);
        const samples=document.createElement('canvas');samples.width=48;samples.height=32;
        const ctx=samples.getContext('2d');ctx.drawImage(g.canvas,0,0,48,32);
        return {calls:g.renderer.info.render.calls,triangles:g.renderer.info.render.triangles,
          pixels:new Set(new Uint32Array(ctx.getImageData(0,0,48,32).data.buffer)).size,
          image:g.canvas.toDataURL().split(',')[1]};
      },{name,eye:mapView(eye),focus:mapView(focus)});
      const {image,...metrics}=result;console.log(name,metrics);
      writeFileSync(`${folder}/${name}.png`,Buffer.from(image,'base64'));
      assert.deepEqual(errors,[]);assert(metrics.calls<100&&metrics.pixels>40,name);
    }
    const checks=await page.evaluate(async()=>{
      const g=window.harbour,f=g.festivals,p=g.player.position,c=g.combat,k=g.kappas[0],checks={};
      const {eggs,raceStart}=await import('/activities.js');
      const {isWater,passable}=await import('/harbour.js');
      const {island}=await import('/scenery.js');
      g.resetPlayerAtPier();g.state.wanted=0;g.cameraYaw=0;
      k.position.set(p.x,p.y,p.z-2);
      for(let i=0;i<3;i++){
        const before=k.userData.hp;c.select(i);g.time+=1.3;c.fire();checks['weapon'+i]=k.userData.hp<before;
      }
      checks.health=k.userData.hp===0&&g.state.wanted>0;
      g.time+=14;g.updateKappas(.03);checks.respawn=k.userData.hp===100;
      k.position.copy(p);g.updateKappas(.03);checks.damage=c.health<100;
      f.previewFestival('birthday');const hp=c.health;g.time+=3;g.updateKappas(.03);c.fire();
      checks.birthdayChase=!f.celebrating&&g.state.wanted>0;
      f.visit();
      checks.birthdayView=passable(p.x,p.z)&&isWater(p.x,p.z)&&f.floor(p.x,p.z)===null
        &&Math.hypot(p.x-island.x,p.z-island.z)>30&&f.floor(island.x,island.z)===3
        &&g.cake.position.x===island.x&&g.cake.position.z===island.z;
      f.previewFestival('lny');f.visit();
      checks.lnyView=passable(p.x,p.z)&&!isWater(p.x,p.z);
      f.previewFestival('easter');checks.ears=[g.dog,g.shark].every(m=>m.userData.accessory.name==='bunnyEars');
      for(const egg of eggs){p.set(egg.x,0,egg.z);g.player.userData.actionCooldown=0;g.state.character=egg.index%2?'dog':'shark';g.performAction();}
      checks.hunt=g.state.eggMask===255&&g.state.treats===24&&g.loadState().eggMask===0;
      f.previewFestival('christmas');checks.snow=g.effects.snow.visible&&g.shark.userData.accessory.name==='santaHat';
      f.previewFestival('dragonBoat');f.visit();p.set(raceStart.x,0,raceStart.z);f.update(.02);
      checks.start=f.race.gate===1&&f.race.boostUntil>g.time;
      const finishX=f.race.gates.at(-1).x;
      const lanes=[raceStart.z,...f.race.teams.map(({hull})=>hull.position.z)];
      checks.lane=true;
      for(let x=raceStart.x;x<=finishX;x+=.75){
        if(!lanes.every(z=>isWater(x,z,2))){checks.lane=false;break;}
      }
      for(const gate of f.race.gates.slice(1)){p.x=gate.x;g.time+=3;f.update(.02);}
      checks.finish=f.race.gate===0&&f.race.boostUntil===0;
      f.previewFestival('auto');checks.cleanup=!g.effects.snow.visible&&!f.race&&!f.hunt;
      for(const who of ['dog','shark'])f.equip(who,'winterScarf');
      checks.saved=g.loadState().equipped.shark==='winterScarf'&&g.loadState().equipped.dog==='winterScarf';
      return checks;
    });
    console.log(checks);assert(Object.values(checks).every(Boolean));assert.deepEqual(errors,[]);
    assert(locations.gifts.every(([pass,wet],i)=>pass&&wet===(i===2)));
    assert(locations.eggs.every(([pass,wet],i)=>pass&&wet===(i>=6)));
  }finally{await browser.close();await server.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});

// Deterministic close-ups of the materials, independent of live festival dates.
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const assert=require('node:assert/strict');

async function run(){
  const {MAP_SCALE}=await import('../src/map-scale.js');
  const vite=await import('vite');
  const server=await vite.createServer({server:{host:'127.0.0.1',port:5296,watch:null,hmr:false}});
  await server.listen();
  const folder='blender_renders/detail';mkdirSync(folder,{recursive:true});
  let browser;
  try{
    browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    const page=await browser.newPage({viewport:{width:960,height:480},isMobile:true,hasTouch:true});
    const errors=[];
    function report(message){errors.push(message);console.error(message);}
    page.on('pageerror',err=>report(err.message));
    page.on('console',msg=>{if(msg.type()==='error')report(msg.text());});
    await require('./weather-fixture.cjs')(page);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(()=>document.querySelector('.is-ready')||document.querySelector('#loading-status').textContent.includes('Could not load'),null,{timeout:90000});
    assert.deepEqual(errors,[]);
    await page.evaluate(async()=>{
      const g=window.harbour;g.paused=true;
      const {hkt}=await import('/calendar.js');
      g.festivals.setClock(hkt(2027,6,22,14));
      g.time=3;g.combat.bar.visible=false;
      for(const marker of g.markers)marker.visible=false;
    });
    const views=[
      ['taxi','day',[-857.8,1.56,442],[-862,.89,438],35],
      ['convertible','sunset',[-85,1.86,-442],[-81,.82,-446],38],
      ['pier','sunset',[-861,1.34,394.1],[-859.44,.62,392.21],49],
      ['patrol','day',[-872,1.12,389],[-871,1.22,386],52],
      ['samoyed','day',[-871.5,.44,390.16],[-872,.33,389],42],
      ['shark','sunset',[-675.02,.12,130.67],[-676,-.25,130],34],
      ['lamps','night',[-874,2.1,389],[-880,1.34,382],59]
    ];
    for(const [name,theme,eye,focus,fov] of views){
      for(const axis of [0,2]){
        eye[axis]+=focus[axis]*(MAP_SCALE-1);
        focus[axis]*=MAP_SCALE;
      }
      const result=await page.evaluate(({name,theme,eye,focus,fov})=>{
        const g=window.harbour, p=g.player.position;
        g.applyTheme(theme);g.camera.fov=fov;g.camera.updateProjectionMatrix();
        g.camera.position.set(...eye);g.camera.lookAt(...focus);
        p.set(focus[0],name==='shark'?-.474:0,focus[2]);
        g.player.visible=['samoyed','shark'].includes(name);
        g.dog.visible=name==='samoyed';g.shark.visible=name==='shark';
        g.player.rotation.y=name==='shark'?.27:0;
        g.contact.visible=g.dog.visible;g.contact.position.set(p.x,.008,p.z);
        g.updateWorld(0);g.world.update(p,g.camera,3,false);g.updateSun();
        g.kappas.forEach(k=>k.visible=false);
        if(name==='patrol'){
          const k=g.kappas[0];k.position.set(p.x,0,p.z);k.rotation.y=2.82;k.visible=true;
        }
        g.contact.updateNearby(g);
        g.world.wake(p,name==='shark'?.49:0,.23);
        const car=g.vehicles[0];
        const finishes=car.children[0].geometry.getAttribute('finish');
        const finishSet=new Set();
        for(let i=0;i<finishes.count;i++)finishSet.add(finishes.getX(i));
        g.renderer.render(g.scene,g.camera);
        const pixels=document.createElement('canvas');pixels.width=80;pixels.height=40;
        const ctx=pixels.getContext('2d');ctx.drawImage(g.canvas,0,0,80,40);
        return {calls:g.renderer.info.render.calls,vehicleDraws:car.children.length,finishes:finishSet.size,
          colors:new Set(new Uint32Array(ctx.getImageData(0,0,80,40).data.buffer)).size,
          image:g.canvas.toDataURL().split(',')[1]};
      },{name,theme,eye,focus,fov});
      const {image,...stats}=result;console.log(name,stats);
      writeFileSync(`${folder}/${name}.png`,Buffer.from(image,'base64'));
      assert.deepEqual(errors,[]);assert.equal(stats.vehicleDraws,1);
      assert(stats.finishes>=5&&stats.calls<100&&stats.colors>100,name);
    }
  }finally{await browser?.close();await server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

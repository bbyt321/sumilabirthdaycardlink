// Use real spawn positions and the gameplay camera on the balanced touch profile.
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const assert=require('node:assert/strict');

async function run(){
  const {layout}=await import('../src/layout.js');
  const stops=layout.points.travel;
  const vite=await import('vite');
  const server=await vite.createServer({server:{host:'127.0.0.1',port:5294,watch:null,hmr:false}});
  await server.listen();
  const out='blender_renders/harbour-views';
  mkdirSync(out,{recursive:true});
  let browser;
  try {
    browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    const page=await browser.newPage({viewport:{width:860,height:395},deviceScaleFactor:1.5,isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    await require('./weather-fixture.cjs')(page);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('.is-ready',{state:'attached',timeout:120000});
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.is-ready')).opacity==='0');
    assert.deepEqual(errors,[]);
    await page.evaluate(async()=>{
      const g=window.harbour;
      g.paused=true;
      const {hkt}=await import('/calendar.js');
      g.festivals.setClock(hkt(2027,6,22,14));
      g.time=3;
    });
    for(const [index,name] of [[0,'central'],[1,'tst'],[2,'wan-chai']]){
      for(const theme of ['day','sunset','night']){
        const result=await page.evaluate(({stop,theme})=>{
          const g=window.harbour;
          g.resetPlayerAtPier(stop);
          const p=g.player.position;
          g.applyTheme(theme);
          g.updateWorld(0);g.updateKappas(0);g.crowd.update(0,g.time,p);
          g.contact.updateNearby(g);g.buildings.update();g.updateCamera(1);
          g.world.update(p,g.camera,g.time,false);g.updateSun();
          const walls=g.scene.children.filter(m=>m.material?.name==='Harbour_media');
          const c=document.createElement('canvas');
          c.width=innerWidth;c.height=innerHeight;
          const ctx=c.getContext('2d',{willReadFrequently:true});
          function draw(visible){
            for(const mesh of walls)mesh.visible=visible;
            g.renderer.render(g.scene,g.camera);
            ctx.drawImage(g.canvas,0,0,c.width,c.height);
            return ctx.getImageData(0,0,c.width,c.height).data;
          }
          const b=draw(false),a=draw(true);
          let lit=0,strong=0;
          for(let i=0;i<a.length;i+=4){
            const diff=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
            if(diff>60)lit++;
            if(diff>160)strong++;
          }
          const {calls,triangles}=g.renderer.info.render;
          return {calls,triangles,lit,strong,fov:g.camera.fov,image:g.canvas.toDataURL().split(',')[1]};
        },{stop:stops[index],theme});
        const {image,...stats}=result;
        console.log(name,theme,stats);
        writeFileSync(`${out}/${name}-${theme}.png`,Buffer.from(image,'base64'));
        assert.deepEqual(errors,[]);
        assert.equal(stats.fov,66);
        assert(stats.lit>640 && stats.strong>355,`${name} ${theme} displays lost contrast`);
        assert(stats.calls<100);
      }
    }
    const client=await page.context().newCDPSession(page);
    const touch=(type,points)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((x,id)=>({x,y:190,id}))});
    for(const [i,name] of [[1,'tst'],[2,'wan-chai']]){
      await page.evaluate(stop=>{
        const g=window.harbour;g.resetPlayerAtPier(stop);g.updateWorld(0);g.updateKappas(0);
        g.crowd.update(0,g.time,g.player.position);g.buildings.update();
        g.contact.updateNearby(g);g.updateSun();
      },stops[i]);
      await page.tap('#photo-button');
      await touch('touchStart',[380,480]);
      await touch('touchMove',[180,680]);
      await touch('touchEnd',[]);
      const zoom=await page.evaluate(()=>{
        const g=window.harbour;
        g.updateCamera(1);g.world.update(g.player.position,g.camera,g.time,false);
        g.renderer.render(g.scene,g.camera);
        return {value:g.camera.zoom,image:g.canvas.toDataURL().split(',')[1]};
      });
      assert(Math.abs(zoom.value-5)<.1,'pinching did not change the lens');
      writeFileSync(`${out}/${name}-zoom.png`,Buffer.from(zoom.image,'base64'));
      await page.tap('#game-canvas');
      assert(await page.evaluate(()=>{
        const g=window.harbour;g.updateCamera(1);
        return g.camera.zoom===1 && g.camera.fov===66 && !document.body.classList.contains('photo-mode');
      }));
      console.log(`${name} pinch zoom and return to wide passed`);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser?.close();await server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

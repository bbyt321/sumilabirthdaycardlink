const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');

async function run(){
  const {MAP_SCALE}=await import('../src/map-scale.js');
  const scaled=([x,y,z])=>[x*MAP_SCALE,y,z*MAP_SCALE];
  const vite=await import('vite');
  const server=await vite.createServer({server:{host:'127.0.0.1',port:5293,watch:null,hmr:false}});
  await server.listen();
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:768}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    await require('./weather-fixture.cjs')(page);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('.is-ready',{state:'attached',timeout:90000});
    assert.deepEqual(errors,[]);
    const views=[
      ['east','night',[898,12,-560],[785,36,-798],47],
      ['mplus','sunset',[-1112,9,-1052],[-1118,36,-1194],38],
      ['dockside','day',[433,5,-300],[479,29,-430],46],
      ['wan-chai','night',[550,8,370],[458,115,1100],42],
      ['central','sunset',[-462,24,-124],[-866,101,723],43],
      ['promenade-light','day',[190,12,-258],[480,32,-452],40],
      ['island','night',[-367,5,-60],[-873,96,594],46],
      ['glass','day',[740,60,900],[707,127,1053],42]
    ];
    for(const [name,theme,eye,focus,fov] of views){
      const result=await page.evaluate(({theme,eye,focus,fov})=>{
        const g=window.harbour;
        g.paused=true;
        g.festivals.setClock(Date.parse('2027-06-22T12:00:00+08:00'));
        g.applyTheme(theme);
        g.camera.fov=fov;
        g.camera.updateProjectionMatrix();
        g.camera.position.set(...eye);
        g.camera.lookAt(...focus);
        g.player.visible=false;
        const media=g.scene.children.filter(m=>m.material?.name==='Harbour_media');
        function draw(t){
          g.world.update(g.camera.position,g.camera,t,false);
          g.renderer.render(g.scene,g.camera);
        }
        function pixels(){
          const c=document.createElement('canvas');c.width=512;c.height=288;
          const ctx=c.getContext('2d');ctx.drawImage(g.canvas,0,0,512,288);
          return ctx.getImageData(0,0,512,288).data;
        }
        draw(1);
        const image=g.canvas.toDataURL('image/png').split(',')[1];
        const {calls,triangles}=g.renderer.info.render;
        const a=pixels();
        media.forEach(m=>m.visible=false);
        draw(1);
        const b=pixels();
        let changed=0;
        for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>36)changed++;
        media.forEach(m=>m.visible=true);
        return {image,changed,calls,triangles,walls:media.reduce((n,m)=>n+m.geometry.index.count/6,0)};
      },{theme,eye:scaled(eye),focus:scaled(focus),fov});
      const {image,...metrics}=result;
      console.log(name,metrics);
      writeFileSync(`blender_renders/${name}.png`,Buffer.from(image,'base64'));
      assert.deepEqual(errors,[]);
      assert.equal(metrics.walls,28);
      assert(metrics.changed>(name==='mplus'?9000:50)&&metrics.calls<100,name);
    }
  }finally{await browser.close();await server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

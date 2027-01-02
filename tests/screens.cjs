// Exercise the actual wall materials on a touch viewport, including the
// transition from a full countdown to the distant, abbreviated variant.
const {chromium}=require('playwright');
const {mkdirSync,writeFileSync}=require('node:fs');
const assert=require('node:assert/strict');

async function run(){
  const out='blender_renders/screens';
  mkdirSync(out,{recursive:true});
  const vite=await import('vite');
  const server=await vite.createServer({server:{host:'127.0.0.1',port:5295,watch:null,hmr:false}});
  await server.listen();
  let browser;
  try{
    browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    const page=await browser.newPage({viewport:{width:900,height:414},deviceScaleFactor:1.5,isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
    await require('./weather-fixture.cjs')(page);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('.is-ready',{state:'attached',timeout:120000});
    const counts=await page.evaluate(async()=>{
      const g=window.harbour;
      g.paused=true;g.player.visible=false;
      const Vector3=g.camera.position.constructor;
      const {hkt}=await import('/calendar.js');
      const panels=[];
      for(const m of g.scene.children.filter(m=>m.material?.name==='Harbour_media')){
        const {index,attributes:{normal,position,displayAspect}}=m.geometry;
        m.geometry.computeBoundingBox();
        for(let j=0;j<index.count;j+=6){
          const box=m.geometry.boundingBox.clone().makeEmpty();
          for(let k=0;k<6;k++)box.expandByPoint(new Vector3().fromBufferAttribute(position,index.getX(j+k)));
          const i=index.getX(j),aspect=displayAspect.getX(i);
          const kind=aspect<.5?'tower':aspect>2.6?'panorama':'wall';
          panels.push({kind,aspect,height:box.max.y-box.min.y,center:box.getCenter(new Vector3()),
            normal:new Vector3().fromBufferAttribute(normal,i)});
        }
      }
      const previous=document.createElement('canvas');
      previous.width=450;previous.height=207;
      const ctx=previous.getContext('2d',{willReadFrequently:true});
      let last;
      window.screenFrame=(kind,language,month,day,second,far)=>{
        g.state.operation.language=language;
        g.festivals.setClock(hkt(2027,month,day,20,32,second));
        g.applyTheme('night');
        const panel=panels.filter(p=>p.kind===kind).sort((a,b)=>b.height-a.height)[0];
        const {height,aspect,normal,center}=panel;
        const camera=g.camera;
        camera.fov=far?60:42;camera.updateProjectionMatrix();
        const dist=far?975:Math.max(height,height*aspect/camera.aspect)*1.76;
        camera.position.copy(center).addScaledVector(normal,dist);camera.lookAt(center);
        g.world.update(camera.position,camera,1,false);
        g.renderer.render(g.scene,camera);
        ctx.drawImage(g.canvas,0,0,450,207);
        const pixels=ctx.getImageData(0,0,450,207).data;
        let bright=0,changed=0;
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i]>210&&pixels[i+1]>200&&pixels[i+2]>195)bright++;
          if(last&&Math.abs(last[i]-pixels[i])>55)changed++;
        }
        last=pixels;
        return {bright,changed,calls:g.renderer.info.render.calls,image:g.canvas.toDataURL().split(',')[1]};
      };
      return ['wall','panorama','tower'].map(kind=>panels.filter(p=>p.kind===kind).length);
    });
    assert.deepEqual(counts,[21,1,6]);
    for(const [name,...args] of [
      ['birthday','wall','en',1,8,14],['tick','wall','en',1,8,15],['chinese','wall','zh-Hant',1,8,15],
      ['panorama','panorama','en',1,8,15],['tower','tower','en',1,8,15],['distant','wall','en',1,8,15,true],
      ['before','wall','en',6,22,14],['after','wall','en',6,22,15]
    ]){
      const {image,...stats}=await page.evaluate(values=>window.screenFrame(...values),args);
      writeFileSync(`${out}/${name}.png`,Buffer.from(image,'base64'));
      console.log(name,stats);
      assert.deepEqual(errors,[]);
      assert(stats.calls<100&&stats.bright>(name==='distant'?0:45),name);
      if(name==='tick'||name==='chinese'||name==='after')assert(stats.changed>20,name);
    }
  }finally{await browser?.close();await server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

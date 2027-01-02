import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import islandUrl from '../assets/models/hk_island_landmarks.glb?url';
import kowloonUrl from '../assets/models/kowloon_landmarks.glb?url';
import kitUrl from '../assets/models/street_kit.glb?url';
import noiseUrl from '../assets/models/ripples.webp?url';
import {layout} from './layout.js';
import {MAP_SCALE} from './map-scale.js';
import { atmosphere } from './weather.js';
import {actorPaint,finishPaint,loadDetails} from './finishes.js';
import {reflectionShader} from './reflections.js';
import {facadeShow} from './illumination.js';
import {screenShader} from './screen-art.js';
import {district} from './districts.js';

export {layout};
import {indexMap,groundAt,streetSurface} from './districts.js';
export {isWater,stopCamera,passable,groundAt,district} from './districts.js';

export async function loadHarbour(scene) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [island,kowloon,kit,noise,detail] = await Promise.all([
    loader.loadAsync(islandUrl),loader.loadAsync(kowloonUrl),loader.loadAsync(kitUrl),
    new THREE.TextureLoader().loadAsync(noiseUrl),loadDetails(),indexMap()
  ]);
  const roofs=district.roofParts.map(([,height,outline])=>[height,outline]);
  const weather = atmosphere(scene,noise,district.blocks.concat(roofs));
  finishPaint(actorPaint,weather,detail.wear);
  const lights=facadeShow(scene,district.landmarks);
  const chunks=[];
  const mats = new Map();
  const lampPower={value:0}, clock={value:0}, ledPower={value:1};
  function material(original) {
    const key = original.name.replace('Harbour_', '');
    if (!mats.has(key)) {
      if (original.map) original.map.anisotropy = 4;
      if (key==='glass') {
        original.emissive.set(0xffffff);
        original.emissiveMap.anisotropy=4;
        original.onBeforeCompile=s=>{
          Object.assign(s.uniforms,weather.uniforms,lights.uniforms,{wearMap:{value:detail.wear}});
          s.vertexShader='varying vec3 facadePos;\n'+s.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nfacadePos=position;');
          s.fragmentShader=reflectionShader+`varying vec3 facadePos; uniform sampler2D wearMap;
            uniform float festivalPulse,festivalWarm;\n`+s.fragmentShader
            .replace('#include <roughnessmap_fragment>', `
              float pane=smoothstep(.016,.095,sampledDiffuseColor.b-sampledDiffuseColor.r);
              vec2 along=vec2(facadePos.x+facadePos.z*.71,facadePos.y);
              float patina=texture2D(wearMap,along*vec2(.046,.014)).b;
              float roughnessFactor=mix(.82,.19+.13*patina,pane);
              diffuseColor.rgb*=(.81+.33*patina)*mix(.68,1.,smoothstep(0.,33.,facadePos.y));
              diffuseColor.rgb*=1.-.32*pane;
            `)
            .replace('#include <emissivemap_fragment>', `
              #include <emissivemap_fragment>
              vec3 viewDir=normalize(vViewPosition);
              float grazing=1.-clamp(abs(dot(viewDir,normal)),0.,1.);
              vec3 ray=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
              float occupancy=texture2D(wearMap,(floor(along/vec2(5.,3.7))+.5)/128.).b;
              totalEmissiveRadiance*=mix(.14,1.1,smoothstep(.27,.75,occupancy));
              totalEmissiveRadiance*=mix(vec3(.62,.83,1.),vec3(1.,.72,.46),smoothstep(.36,.63,patina));
              totalEmissiveRadiance+=harbourReflection(ray,.032,.1)*pane*(.135+.53*grazing*grazing);
              totalEmissiveRadiance*=mix(vec3(1.),vec3(1.38,.72,.38),festivalWarm);
              float stripe=step(.79,fract(vMapUv.y*4.+festivalPulse*.5));
              totalEmissiveRadiance+=festivalPulse*stripe*pane*mix(vec3(.1,.6,.9),vec3(1.,.15,.32),fract(vMapUv.x*2.));
            `);
        };
      }
      if (key==='media') {
        // Blender UVs identify the original display tile. All 28 surfaces now
        // share one live texture, including the displays seen from home.
        const screen=new THREE.MeshBasicMaterial({name:original.name,map:lights.texture,
          toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
        const ledHeight={value:0};
        screen.onBeforeRender=renderer=>{ledHeight.value=renderer.domElement.height;};
        screen.onBeforeCompile=s=>{
          s.uniforms.ledTime=clock;
          s.uniforms.ledPower=ledPower;
          s.uniforms.ledHeight=ledHeight;
          // All four vertices use the same projected panel size, so zooming
          // switches the entire sign at once without overlaying two messages.
          s.vertexShader=`attribute float displayAspect; attribute vec4 displayPanel;
            uniform float ledHeight; varying vec2 wallLayout;\n`+s.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            vec3 centerEye=(modelViewMatrix*vec4(displayPanel.xyz,1.)).xyz;
            float h=displayPanel.w*projectionMatrix[1][1]*.5*ledHeight/max(.01,-centerEye.z);
            float w=h*displayAspect*abs(dot(normalize(normalMatrix*normal),normalize(centerEye)));
            float span=displayAspect<.5?min(w*5.,h):min(w,h*(displayAspect>2.6?3.7:1.5));
            wallLayout=vec2(displayAspect,step(84.,span));
          `);
          s.fragmentShader=screenShader+'varying vec2 wallLayout; uniform float ledTime,ledPower;\n'+s.fragmentShader.replace('#include <map_fragment>', `
            vec2 tile=floor(vMapUv*vec2(2.,4.));
            vec2 p=(fract(vMapUv*vec2(2.,4.))*vec2(768.,384.)-16.)/vec2(736.,352.);
            vec3 ink=screenInk(map,p,tile.x,wallLayout.x,wallLayout.y>.5);
            float t=ledTime*.13+dot(tile,vec2(.38,.67));
            float footprint=fwidth(p.y);
            float stripe=abs(fract(p.x*.6+p.y*.16-t)-.5);
            float sweep=1.-smoothstep(.01,.13,stripe);
            float closeUp=1.-smoothstep(.0015,.003,footprint);
            float lines=1.-closeUp*.11*step(.74,fract(p.y*148.));
            diffuseColor.rgb=ink*ledPower*lines*(1.+.16*sweep);
          `).replace('#include <fog_fragment>',`
            float haze=smoothstep(500.,4100.,vFogDepth);
            gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.24*haze+ .76*smoothstep(2700.,3650.,vFogDepth));
          `);
        };
        mats.set(key,screen);
        return screen;
      }
      if (key==='glow') {
        original.emissive.set(0xffffff);
        original.onBeforeCompile = s=>{
          s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;');
        };
      }
      mats.set(key,original);
    }
    return mats.get(key);
  }
  // The islands are batched independently so the shore behind the camera can be culled.
  for (const bank of [island,kowloon]) {
    const batches = new Map();
    // Bake the horizontal transform into the existing world-space vertices so
    // culling, reflections, street masks and the map all see the same geometry.
    bank.scene.scale.set(MAP_SCALE,1,MAP_SCALE);
    bank.scene.updateMatrixWorld();
    bank.scene.traverse(child => {
      if (!child.isMesh) return;
      const m=material(child.material);
      const name=child.name;
      if(/^GEO-(High|Low)_/.test(name)){
        const geo=child.geometry.applyMatrix4(child.matrixWorld);
        geo.computeBoundingBox();
        const mesh=new THREE.Mesh(geo,m);
        mesh.matrixAutoUpdate=false;
        scene.add(mesh);
        chunks.push({mesh,box:geo.boundingBox,tall:name.startsWith('GEO-High')});
        return;
      }
      // Static scenery is opaque. glTF may store vertex colours as RGB or RGBA.
      const geo=child.geometry,attr=geo.attributes.color;
      const count=geo.attributes.position.count;
      const rgb=new THREE.Uint8BufferAttribute(new Uint8Array(count*3),3,true);
      if(attr)for(let i=0;i<count;i++)rgb.setXYZ(i,attr.getX(i),attr.getY(i),attr.getZ(i));
      else rgb.array.fill(255);
      geo.setAttribute('color',rgb);
      if (!batches.has(m)) batches.set(m,[]);
      batches.get(m).push(child.geometry.applyMatrix4(child.matrixWorld));
    });
    for (const [m,geos] of batches) {
      const mesh = new THREE.Mesh(geos.length>1 ? mergeGeometries(geos) : geos[0],m);
      if(m.name==='Harbour_media')weather.addDisplays(mesh.geometry);
      mesh.castShadow = m.name==='Harbour_paint';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate=false;
      scene.add(mesh);
    }
  }
  const wet={value:0};
  const updateStreets=streetSurface(mats.get('stone'),detail,lampPower,wet);
  const streetPaint=mats.get('paint').clone();
  finishPaint(streetPaint,weather,detail.wear);
  const props=[];
  for (const obj of kit.scene.children) {
    const name=obj.name.slice(4);
    const list=layout.props[name]||[];
    const matrix = new THREE.Matrix4();
    const transforms=list.map(([x,z,a,s])=>matrix.makeRotationY(a).scale(new THREE.Vector3(s*MAP_SCALE,s,s*MAP_SCALE)).setPosition(x,groundAt(x,z),z).clone());
    obj.traverse(src=>{
      if (!src.isMesh) return;
      const base=material(src.material);
      const m=base===mats.get('paint')&&name!=='Palm'&&name!=='Garden'?streetPaint:base;
      const mesh = new THREE.InstancedMesh(src.geometry,m,list.length);
      if (name==='Palm') {
        mesh.material=m.clone();
        mesh.material.side=THREE.DoubleSide;
      }
      mesh.castShadow=name!=='Garden';
      mesh.receiveShadow=true;
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      props.push({mesh,list,transforms,name});
    });
  }
  let lastX=Infinity,lastZ=Infinity,lastDetail;
  return {
    wake:weather.wake,
    get displayTexture(){return lights.texture;},
    precipitation(amount,wetness){weather.uniforms.squall.value=amount;wet.value=wetness;},
    festival(state,time){lights.message(state,time);weather.festival(state.festival);},
    show(time,beat,twilight){lights.update(time,beat);weather.twilight(twilight);},
    setTheme(theme,palette) {
      weather.setTheme(theme,palette);
      const night=theme==='night', golden=theme==='sunset';
      const n=palette.night??Number(night),s=palette.golden??Number(golden);
      lampPower.value=n*1.36+s*.35;
      ledPower.value=1.26+.79*n+.37*s;
      mats.get('glass').emissiveIntensity=.01+n*1.31+s*.25;
      mats.get('glow').emissiveIntensity=.38+n*2.32+s*.92;
      mats.get('signs').emissiveIntensity=.38+n*1.82;
    },
    update(player,camera,time,high) {
      weather.update(camera,time);
      clock.value=time;
      const {x,z}=player;
      if (Math.abs(x-lastX)+Math.abs(z-lastZ)<5 && high===lastDetail) return;
      lastX=x; lastZ=z; lastDetail=high;
      updateStreets(x,z);
      for(const {mesh,box,tall} of chunks){
        const dx=Math.max(0,box.min.x-x,x-box.max.x),dz=Math.max(0,box.min.z-z,z-box.max.z);
        const reach=(tall?3660:1390)*MAP_SCALE*(high?1.15:1);
        mesh.visible=dx*dx+dz*dz<reach*reach;
        mesh.castShadow=dx*dx+dz*dz<3600;
      }
      for (const {mesh,list,transforms,name} of props) {
        const radius=(name==='Palm'?145:name==='Garden'?55:name==='Buoy'?650:92)*MAP_SCALE*(high?1.4:1);
        let n=0;
        for (let i=0;i<list.length;i++) {
          if ((list[i][0]-x)**2+(list[i][1]-z)**2 < radius*radius) mesh.setMatrixAt(n++,transforms[i]);
        }
        mesh.count=n;
        mesh.visible=n>0;
        mesh.instanceMatrix.clearUpdateRanges();
        if(n)mesh.instanceMatrix.addUpdateRange(0,n*16);
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  };
}

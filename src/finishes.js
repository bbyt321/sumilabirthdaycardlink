import * as THREE from 'three';
import graniteUrl from '../assets/models/granite.webp?url';
import asphaltUrl from '../assets/models/asphalt.webp?url';
import wearUrl from '../assets/models/wear.webp?url';
import {reflectionShader} from './reflections.js';

export async function loadDetails(){
  const loader=new THREE.TextureLoader();
  const [granite,asphalt,wear]=await Promise.all([graniteUrl,asphaltUrl,wearUrl].map(async url=>{
    const map=await loader.loadAsync(url);
    map.colorSpace=THREE.NoColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.flipY=false;
    map.anisotropy=2;
    return map;
  }));
  return {granite,asphalt,wear};
}

export const actorPaint=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide});

// Wear coordinates are local to a rigid part so marks stay put when it moves.
// Baked finish values allow chrome, lacquer and lamps in one merged draw.
export function finishPaint(material,weather,wear){
  const actor=material===actorPaint;
  material.customProgramCacheKey=()=>actor?'actor-finish':'street-finish';
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,weather.uniforms,{wearMap:{value:wear}});
    const varyings='varying vec3 finishCoord; varying vec3 finishValues;\n';
    s.vertexShader=varyings+(actor?'attribute vec3 finish;\n':'')+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      finishCoord=vec3(position.x+position.z*.71,position.y-position.z*.83+position.x*.12,position.y);
      finishValues=${actor?'finish':'vec3(.54,.31,0.)'};
    `);
    s.fragmentShader=varyings+'uniform sampler2D wearMap;\n'+reflectionShader+s.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        vec4 wear=texture2D(wearMap,finishCoord.xy*.78);
        float metal=finishValues.y;
        float painted=smoothstep(.065,.18,metal);
        float wood=${actor?'0.':'step(diffuseColor.g*1.65,diffuseColor.r)*step(diffuseColor.b*1.25,diffuseColor.g)'};
        float exposure=${actor?'1.-.86*smoothstep(.38,.98,finishCoord.z)':'1.'};
        float marks=painted*(1.-wood)*exposure*clamp(.48*wear.r+.35*wear.g,0.,1.);
        diffuseColor.rgb*=1.+painted*(wear.b-.5)*.51+wood*(wear.a-.5)*.88;
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.22,.097,.045),vec3(.55,.59,.61),wear.r),marks);
        float roughnessFactor=clamp(finishValues.x+painted*(wear.b-.5)*.24+.2*wood-.16*marks,.12,.97);
      `).replace('#include <metalnessmap_fragment>',`
        float metalnessFactor=mix(metal,.025,wood);
      `).replace('#include <emissivemap_fragment>',`
        vec3 v=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-v,normal),viewMatrix);
        float fresnel=pow(1.-clamp(dot(normal,v),0.,1.),4.);
        float gloss=1.-roughnessFactor;
        totalEmissiveRadiance+=harbourReflection(ray,.024,.32)*gloss*gloss*(.18+metalnessFactor+.52*fresnel);
        totalEmissiveRadiance+=diffuseColor.rgb*finishValues.z*(.5+night*2.);
      `);
  };
}

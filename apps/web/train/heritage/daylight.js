import * as T from 'three';

// A small, linear HDR panorama of the limestone valley. Three prefilters
// this once as a PMREM. Moving the light rotates the specular lobes without
// rendering six extra views of the city or changing the visible sky.
function valleyMap() {
  const width=256,height=128, data=new Uint16Array(width*height*4);
  const half=T.DataUtils.toHalfFloat;
  for(let y=0;y<height;y++){
    const elevation=((y+.5)/height-.5)*Math.PI, h=Math.sin(elevation);
    for(let x=0;x<width;x++){
      const az=((x+.5)/width-.5)*Math.PI*2;
      const crest=.12+.047*Math.sin(az*9)+.036*Math.cos(az*17)+.015*Math.sin(az*58);
      const sky=h>crest;
      const cloud=sky?Math.max(0,Math.sin(az*5+h*9)+.46*Math.sin(az*14-h*6))*.31:0;
      const glint=sky?Math.pow(Math.max(0,.84*Math.cos(az)*Math.cos(elevation)+.54*h),86)*16:0;
      const wall=h>-.28 && h<crest && Math.sin(10*az)>.18;
      const i=4*(y*width+x);
      data[i]=half(sky?1.04-.79*h+cloud+glint:wall?.58:.16+.045*h);
      data[i+1]=half(sky?1.2-.66*h+cloud+glint*.8:wall?.42:.14+.06*h);
      data[i+2]=half(sky?1.47-.48*h+cloud+glint*.55:wall?.26:.09+.04*h);
      data[i+3]=half(1);
    }
  }
  const map=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType);
  map.mapping=T.EquirectangularReflectionMapping;
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

export function dawnLight() {
  const finishes=[];
  let map;
  return {
    bind(material,gain) { finishes.push({material,gain}); },
    unbind(material) {
      const i=finishes.findIndex(f=>f.material===material);
      if(i>=0) finishes.splice(i,1);
      material.envMap=null;
    },
    update(weight,atmosphere,active) {
      const {solar,night,storm}=atmosphere;
      const power=weight*(1-.85*night.value)*(1-.56*storm.value);
      const azimuth=Math.atan2(solar.value.z,solar.value.x);
      // Keep the same HDR program across regional boundaries, including
      // on the coach. Zero intensity removes the local bounce outside.
      const env=active ? (map??=valleyMap()) : null;
      for(const {material,gain} of finishes) {
        if(material.envMap!==env) {
          material.envMap=env;
          material.needsUpdate=true;
        }
        material.envMapIntensity=gain*power;
        material.envMapRotation.y=-azimuth;
      }
    },
    dispose() {
      for(const {material} of finishes) material.envMap=null;
      map?.dispose();
    }
  };
}

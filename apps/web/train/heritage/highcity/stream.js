import {districtLoader} from '../../district-loader.js';

const retryDelays=[1500,5000];

function releaseAsset(root){
  const resources=new Set();
  root.traverse(o=>{
    if(!o.isMesh)return;
    for(const item of [o.geometry,o.material,o.material.map,o.material.normalMap])if(item)resources.add(item);
  });
  for(const item of resources)item.dispose();
}

export function streamModels(groups,stats,install,resolve){
  const queue=Array.from(groups,([name,rows])=>({name,rows,attempt:0,after:0}));
  const active=new Set(),assets=[],failed=new Set();
  let loader,limit,disposed=false;
  stats.highCity='loading';
  stats.highCityDecoder=null;
  stats.highCityModels=0;
  stats.highCityTotal=queue.length;
  stats.highCityFailed=[];
  districtLoader().then(result=>{
    if(disposed)return;
    stats.highCityDecoder=result.accelerated?'WASM':'JS';
    limit=result.accelerated?4:2;
    loader=result.loader;
  }).catch(err=>{
    if(disposed)return;
    stats.highCity='failed';
    console.error('王都模型解码器加载失败',err);
  });

  async function load(job){
    const {name,rows}=job;
    const request=new AbortController();
    active.add(request);
    const timeout=setTimeout(()=>request.abort(),30000);
    let asset;
    try{
      // Each GLB is self-contained. Limit the download, including its body,
      // so a stalled connection cannot occupy a slot for the entire visit.
      const url=resolve?.(name)??new URL(`./${name}.glb`,import.meta.url);
      const response=await fetch(url,{signal:request.signal,cache:job.attempt?'reload':'default'});
      if(!response.ok)throw Error('HTTP '+response.status);
      const bytes=await response.arrayBuffer();
      clearTimeout(timeout);
      if(disposed)return;
      asset=(await loader.parseAsync(bytes,'')).scene;
      if(disposed){releaseAsset(asset);return;}
      install(name,asset,rows);
      assets.push(asset);
      stats.highCityModels=assets.length;
      failed.delete(name);
    }catch(err){
      if(asset)releaseAsset(asset);
      if(disposed)return;
      failed.add(name);
      if(job.attempt<retryDelays.length){
        job.after=performance.now()+retryDelays[job.attempt++];
        queue.push(job);
      }
      console.warn('王都模型加载失败',name,err);
    }finally{
      clearTimeout(timeout);
      active.delete(request);
      if(!disposed){
        stats.highCityFailed=[...failed];
        if(!active.size && !queue.length)
          stats.highCity=!failed.size?'ready':assets.length?'partial':'failed';
      }
    }
  }
  return {
    pump(){
      if(!loader || !queue.length)return;
      const now=performance.now();
      while(active.size<limit){
        const i=queue.findIndex(job=>job.after<=now);
        if(i<0)break;
        load(queue.splice(i,1)[0]);
      }
    },
    dispose(){
      disposed=true;
      for(const request of active)request.abort();
      for(const asset of assets)releaseAsset(asset);
      stats.highCity='unloaded';
      stats.highCityModels=0;
      stats.highCityFailed=[];
    }
  };
}

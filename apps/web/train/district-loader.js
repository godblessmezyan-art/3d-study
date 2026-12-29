import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

// Some embedded browsers expose WebGL but disable WebAssembly. Only download
// the slower JS decoder if the WASM module is missing or fails to start.
const wasm=MeshoptDecoder.supported && MeshoptDecoder.ready.then(()=>MeshoptDecoder,()=>null);

export async function districtLoader(){
  const decoder=await wasm || (await import('meshoptimizer/meshopt_decoder_reference.js')).MeshoptDecoder;
  return {loader:new GLTFLoader().setMeshoptDecoder(decoder),accelerated:decoder===MeshoptDecoder};
}

export async function loadDistrict(url){
  const {loader}=await districtLoader();
  return loader.loadAsync(url);
}

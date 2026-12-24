// Optional offline build (Node + sharp). Inputs are Poly Haven 1K JPG maps.
// Pack roughness with sRGB colour, preserving linear alpha. Store normal XY
// and height in a separate 4:4:4 data texture to avoid subsampled gradients.
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';

const sharp=createRequire(import.meta.url)('sharp');
const source=resolve(process.argv[2]);
const out=resolve(import.meta.dirname,'../apps/web/train/geology');
for (const [asset,size] of [
  ['rock_face_03',1024],['cliff_side',640],['grass_ground',1024],
  ['dry_river_pebbles',640],['grass_path_2',512]
]) {
  const read=role=>sharp(join(source,asset+'_'+role+'.jpg')).resize(size).removeAlpha().raw().toBuffer();
  const [rgb,normals,rough,height]=await Promise.all(['Diffuse','nor_gl','Rough','Displacement'].map(read));
  const color=Buffer.alloc(size*size*4);
  for(let i=0;i<size*size;i++){
    color.set(rgb.subarray(3*i,3*i+3),4*i);
    // Roughness varies little within a scan. Quantize to keep alpha compact.
    color[4*i+3]=Math.min(255,Math.max(64,Math.round(rough[3*i]/16)*16));
    normals[3*i+2]=height[3*i];
  }
  const raw=channels=>({raw:{width:size,height:size,channels}});
  const base=await sharp(color,raw(4)).webp({quality:87,effort:5}).toFile(join(out,asset+'.webp'));
  const detail=await sharp(normals,raw(3)).jpeg({quality:86,chromaSubsampling:'4:4:4'}).toFile(join(out,asset+'_xyh.jpg'));
  console.log(asset,size,base.size+detail.size);
}

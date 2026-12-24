// Adapted from ZyFou/ProceduralTerrains (MIT), surface V2 and pbrHeightMix.
// See terrain-licenses.txt. All colours here are linear, including the
// biome palette. Alpha is roughness; XYH is normal.xy and relative height.
uniform sampler2D cragColor, cragXYH, bedColor, bedXYH;
uniform sampler2D grassColor, grassXYH, soilColor, soilXYH;
uniform sampler2D riverColor, riverXYH, mossColor, geologicalNoise;
uniform vec2 terrainOrigin;
uniform float geologyReady, valley, terrainLow, seaLevel;
uniform vec3 patrol[2];
struct Sample {
  vec3 tint;
  vec3 perturb;
  float rough;
  float height;
};

Sample blendLayers(Sample a, Sample b, float k) {
  return Sample(mix(a.tint,b.tint,k),mix(a.perturb,b.perturb,k),
                mix(a.rough,b.rough,k),mix(a.height,b.height,k));
}

// Height affects the boundary only. Keep the surveyed weights at either end.
float heightWeight(float a, float b, float k, float contrast) {
  float h = max(a+1.-k,b+k)-contrast;
  float wa = max(0.,a+1.-k-h)*(1.-k);
  float wb = max(0.,b+k-h)*k;
  return wb/max(wa+wb,.0001);
}

Sample layer(sampler2D base, sampler2D relief, vec2 uv, vec2 dx, vec2 dy, float mean) {
  vec4 texel = textureGrad(base,uv,dx,dy);
  vec3 xyh = textureGrad(relief,uv,dx,dy).rgb;
  vec3 color = texel.rgb / mean;
  // Neutralise the scan's overall hue without losing the mineral flecks.
  vec3 tint = mix(vec3(dot(color,vec3(.25,.65,.10))),color,.27);
  return Sample(clamp(tint,.08,2.7), vec3(xyh.r-.5,0.,xyh.g-.5),texel.a,xyh.b);
}

// Two scales of bedding plus vertical runoff, after terrainSurfaceV2GLSL.
// The noise texture has 256 cells per repeat. Evaluate all derivatives in
// uniform control flow so a material boundary cannot select the wrong mip.
Sample surfaceAt(vec3 p, vec3 n, float dist, vec3 palette) {
  vec3 w = n*n; w *= w;
  w /= dot(w,vec3(1.));
  // Mip 2 gives 64 m cells with the same 4096 m wrap as terrainOrigin.
  vec3 broad = (textureLod(geologicalNoise,p.xz/4096.,2.).rgb-.5)*3.5;
  vec3 warp = texture2D(geologicalNoise,p.xz/4096.).rgb-.5;
  vec3 fine = texture2D(geologicalNoise,p.xz/1024.).rgb-.5;
  vec2 turf = (p.xz+warp.xz*2.6+fine.xz*.48)/4.;
  vec2 du = dFdx(turf), dv = dFdy(turf);
  vec3 q = (p+warp*3.7+fine*.42)/32.;
  vec3 dx = dFdx(q), dy = dFdy(q);
  float folded = p.y+warp.g*3.6+fine.r*.61;
  vec3 beds = vec3(p.x+warp.z*4.,folded*1.6,p.z+warp.x*4.)/64.;
  vec3 bx = dFdx(beds), by = dFdy(beds);
  vec3 moss = texture2D(mossColor,p.xz/128.+warp.xz*.13+fine.xy*.015).rgb;
  // A second, rotated footprint carries metre-scale texture above the grass
  // culling distance. Integer frequencies keep the floating origin seamless.
  float heath = texture2D(mossColor,mat2(97.,-58.,58.,97.)*p.xz/4096.+warp.zx*.22).g;
  float patches = clamp((moss.g-.123)*2.6+warp.g*.27+fine.g*.16,-.4,.44);
  float shoreHeight = p.y-seaLevel+fine.r*.34+warp.z*.21;
  float shore = 1.-smoothstep(.33,2.15,shoreHeight+patches);
  float grit = vDeposits.x;
  float slope = 1.-n.y;
  float exposure = smoothstep(.105,.44,slope-patches*.39+grit*.15);
  exposure = max(exposure,smoothstep(78.,158.,p.y)*.77);
  float track = smoothstep(.2,.6,vTrack);
  float closeUp = 1.-smoothstep(12.,mix(94.,45.,terrainLow),dist);
  float green = smoothstep(.73,1.27,palette.g/max(.018,palette.r))
                *(1.-smoothstep(.65,1.,palette.b/max(.015,palette.g)));
  float vegetationField = .47+broad.g*.62+warp.b*.30+patches*.52;
  float bare = (1.-smoothstep(.27,.40,vegetationField))*green;
  float scree = smoothstep(.055,.28,slope-patches*.24)*.56;
  float shingle = max(max(shore,scree),grit*.47)*(1.-track);
  float moisture = smoothstep(-.23,.26,patches+fine.r*.43+broad.g*.43);
  float wet = 1.-smoothstep(.06,.81,shoreHeight+patches*.51);

  // Preserve colour masses beyond blade and tree LODs. Only recolour green
  // ground; salt flats, desert, ash and ice keep their regional palettes.
  vec3 meadow = mix(vec3(1.22,1.02,.79),vec3(.60,.78,.82),moisture);
  meadow = mix(meadow,vec3(1.22,.87,.94),bare*.57);
  float field = green*(1.-track)*(1.-shingle);
  vec3 ground = mix(vec3(1.),meadow,field);
  ground *= 1.+clamp(patches*1.13+fine.b*.25+warp.g*.24,-.43,.39);
  ground *= 1.+clamp((heath-.122)*4.2,-.32,.5)*field;
  ground *= 1.-.11*valley*moisture*field;
  Sample land = Sample(ground,vec3(0.),.87,.5);
  if (exposure<1. && closeUp>0.) {
    Sample dirt = layer(soilColor,soilXYH,turf,du,dv,.237);
    float growth = (1.-track)*green*(1.-bare*.67);
    if (growth>0. && terrainLow<.5) {
      Sample grass = layer(grassColor,grassXYH,turf*1.5,du*1.5,dv*1.5,.119);
      grass.height += .16;
      grass.tint = max(vec3(.21),1.+(grass.tint-1.)*1.42);
      dirt = blendLayers(dirt,grass,heightWeight(dirt.height,grass.height,growth,.48));
    }
    if (shingle>0.) {
      Sample stones = layer(riverColor,riverXYH,turf*3.,du*3.,dv*3.,.172);
      stones.tint = mix(stones.tint,vec3(1.),.35);
      stones.height -= .10;
      dirt = blendLayers(dirt,stones,heightWeight(dirt.height,stones.height,shingle,.39));
    }
    dirt.tint *= ground;
    land = blendLayers(land,dirt,closeUp);
  }

  float level = folded+warp.x*2.8;
  float band = texture2D(geologicalNoise,vec2(level/2048.,.31)).r*.55
             + texture2D(geologicalNoise,vec2(level/512.,.77)).g*.45;
  float streak = texture2D(geologicalNoise,(p.xz+vec2(p.y*.10))/2048.).g;
  if (exposure>0.) {
    Sample x = layer(cragColor,cragXYH,q.zy,dx.zy,dy.zy,.159);
    Sample y = layer(cragColor,cragXYH,q.xz,dx.xz,dy.xz,.159);
    Sample z = layer(cragColor,cragXYH,q.xy,dx.xy,dy.xy,.159);
    // Map tangent slopes into world axes, then strip the geometric normal.
    Sample stone = Sample(x.tint*w.x+y.tint*w.y+z.tint*w.z,
      x.perturb.yzx*w.x+y.perturb*w.y+z.perturb.xzy*w.z,
      dot(w,vec3(x.rough,y.rough,z.rough)),dot(w,vec3(x.height,y.height,z.height)));
    float alpine = smoothstep(98.,246.,p.y);
    float bedding = (.73-.35*alpine)*smoothstep(.09,.49,slope);
    if (bedding>0. && terrainLow<.5) {
      Sample a = layer(bedColor,bedXYH,beds.zy,bx.zy,by.zy,.107);
      Sample b = layer(bedColor,bedXYH,beds.xy,bx.xy,by.xy,.107);
      a.perturb = a.perturb.yzx;
      b.perturb = b.perturb.xzy;
      Sample strata = blendLayers(a,b,w.z/max(.0001,w.x+w.z));
      strata.tint = vec3(dot(strata.tint,vec3(.25,.65,.10)));
      stone = blendLayers(stone,strata,heightWeight(stone.height,strata.height,bedding,.62)*.68);
    }
    float blocky = (1.-bedding)*(1.-bedding);
    float tone = clamp(.5+(band-.5)*1.25*bedding+warp.g*.40+(stone.height-.58)*.55*blocky,.10,1.);
    vec3 mineral = mix(vec3(.45,.53,.65),vec3(1.48,1.5,1.41),tone);
    mineral *= mix(1.,mix(.74,1.13,streak),smoothstep(.25,.60,slope));
    mineral *= mix(vec3(1.),vec3(.83,.97,1.15),alpine);
    stone.tint *= mineral*(.60+.79*stone.height);
    stone.perturb *= 1.64;
    land = blendLayers(land,stone,heightWeight(land.height,stone.height,exposure,.65));
  }

  float snowEdge = vDeposits.y+(band-.5)*.72+(.55-land.height)*1.72;
  float snow = smoothstep(.24,.64,snowEdge)*smoothstep(0.,.24,vDeposits.y);
  land.tint *= 1.-vDeposits.y*(1.-snow)*.74;
  land.tint = mix(land.tint,vec3(1.,1.04,1.1),snow*.91)*(1.-wet*.43);
  land.perturb -= n*dot(land.perturb,n);
  land.perturb *= 2.28*(1.-snow*.69)*(1.-.72*smoothstep(260.,800.,dist));
  land.rough = mix(land.rough,.29,wet);
  return land;
}

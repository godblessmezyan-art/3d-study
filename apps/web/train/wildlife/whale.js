import * as T from 'three';

// Sweep a tapered foil along each flipper. The trailing edge is scalloped
// while the leading edge carries a chain of rounded tubercles.
export function foil(side,fluke=false) {
  const p=[],rgb=[],faces=[], steps=46,n=12;
  const azure=new T.Color(0x296180), silver=new T.Color(0xbfdedf), color=new T.Color();
  for(let i=0;i<=steps;i++) {
    const u=i/steps, wave=Math.sin(Math.PI*u);
    const center=fluke ? -.23-1.36*u**1.53 : .21-2.57*u**1.72;
    const chord=fluke ? .51+.22*wave-.47*u*u : .738-.27*u+.09*wave-.41*u**4;
    const heart=fluke ? .09*wave+.13*u**3 : .37*Math.sin(u*4.5)+.26*u;
    for(let j=0;j<n;j++) {
      const a=j*Math.PI*2/n,x=Math.cos(a),y=Math.sin(a);
      const scallop=wave*Math.pow(Math.abs(x),4)*(.047*Math.cos(17*Math.PI*u)+.017*Math.sin(39*Math.PI*u));
      p.push(center+x*chord+scallop,heart+y*(.025+.21*(1-u)**1.45),side*(fluke?2.91:3.69)*u);
      const pale=T.MathUtils.smoothstep(-y+.157*Math.sin(19*u)+.26*x,.08,.84);
      color.copy(azure).lerp(silver,Math.max(pale,T.MathUtils.smoothstep(u,.8,.97)*.65));
      color.multiplyScalar(.87+.14*x+.12*Math.cos(11*u));
      rgb.push(color.r,color.g,color.b);
      if(i<steps) {
        const k=i*n+j,b=i*n+(j+1)%n;
        if(side>0) faces.push(k,b,k+n,k+n,b,b+n);
        else faces.push(k,k+n,b,k+n,b+n,b);
      }
    }
  }
  // Close both roots and tips. The central notch remains covered while
  // the two flukes pivot around the caudal peduncle.
  for(let j=1;j<n-1;j++) {
    const end=n*steps;
    if(side>0) faces.push(0,j+1,j,end,end+j,end+j+1);
    else faces.push(0,j,j+1,end,end+j+1,end+j);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(faces);g.computeVertexNormals();
  return g;
}

// Coordinates are local to the rotating body part. Pigment, faint scars and
// luminous flecks do not swim over the animal when the world is rebased.
export function whaleSkin(mesh,clock) {
  mesh.material.roughness=.47;
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.song=clock;
    shader.vertexShader='varying vec3 vSkinPoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vSkinPoint=position;
      `);
    shader.fragmentShader=`varying vec3 vSkinPoint;
      uniform float song;
      float mottle(vec3 p) {
        vec3 q=sin(p+2.1*cos(p.yzx*.731)+1.5*sin(p.zxy*1.137));
        return .5+.166*(q.x+q.y+q.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 skin=vSkinPoint*vec3(1.,1.42,1.31);
      float visibility=1.-smoothstep(.006,.071,length(fwidth(skin)));
      float cloud=mottle(skin*3.4);
      float grain=mix(.5,mottle(skin*17.+cloud*3.),visibility);
      float freckles=mottle(skin*17.+cloud);
      float moon=smoothstep(.88,.98,freckles)*smoothstep(.1,.7,cloud)*visibility;
      float fleck=smoothstep(.75,.97,mottle(skin*53.))*visibility;
      float flank=1.-smoothstep(.25,.83,abs(skin.y-.47+.24*sin(skin.x*1.91)));
      float crest=smoothstep(.79,.99,mottle(skin*4.1+grain*.14));
      float light=(moon*.42+crest*flank*.57)*(.86+.14*cos(song*1.41+skin.x*1.3));
      diffuseColor.rgb*=.61+.46*cloud+.26*grain;
      diffuseColor.rgb+=vec3(.31,.51,.54)*(fleck*.11+crest*.33+moon*.31);
      totalEmissiveRadiance+=light*vec3(.18,.73,.84);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.37+.23*grain-.12*cloud,.24,.7);
    `);
  };
}

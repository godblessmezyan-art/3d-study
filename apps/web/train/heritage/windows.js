// Positions in the facade shader are already in metres. Transform the
// view vector into the same frame, including the two end walls. The eye
// and model translation are in the same rebased world coordinates.
export const windowView=`
  vec3 toEye=cameraPosition-modelMatrix[3].xyz-worldM;
  vec3 axes=vec3(dot(toEye,instanceMatrix[0].xyz)/scaleM.x,toEye.y,
                 dot(toEye,instanceMatrix[2].xyz)/scaleM.z);
  windowEye=vec3(endGable?axes.zy:axes.xy,dot(axes,normal));
`;

// Trace one ray to the first room wall. Decorations use coordinates on
// the hit surface. Curtains hang a few centimetres behind the mullions.
export const windowRooms=`
  vec2 opening=extent.xy/bays;
  vec2 glassXY=(p-vec2(0.,.065))*opening;
  float detail=1.-smoothstep(.02,.085,aa);
  float trim=min(.4,aa*1.32);
  float jamb=1.-smoothstep(.03-trim,.045+trim,abs(reveal));
  float lintel=1.-smoothstep(.015,.098,abs(p.y-.368));
  float returnEdge=smoothstep(.365,.49,abs(p.x));
  float eaves=smoothstep(extent.y-.94,extent.y-.18,bay.y);
  float sillShadow=(1.-smoothstep(.01,.135,abs(p.y+.285)))*
    (1.-smoothstep(.24,.35,g.x));
  diffuseColor.rgb*=1.-.29*eaves-fade*(.18*jamb+.11*lintel+.07*returnEdge+.24*sillShadow);
  totalEmissiveRadiance=vec3(0.);
  if(pane>.001 && fade>0.) {
    float warm=fract(age*3.41+paint);
    float lit=smoothstep(.34,.48,age);
    vec3 tint=mix(vec3(1.,.63,.34),vec3(.96,1.23,1.77),warm);
    vec3 glow=emissive*tint*lit*shade*pane*fade*(.74+.51*warm);
    vec3 skyGlass=mix(vec3(.014,.035,.051),vec3(.165,.34,.455),
      smoothstep(-.21,.24,p.y)*(.54+.46*age));
    if(detail<.001) {
      diffuseColor.rgb=mix(diffuseColor.rgb,skyGlass*shade,pane*fade);
      totalEmissiveRadiance=glow*.63;
    } else {
      vec2 slope=-windowEye.xy/max(.02,windowEye.z);
      vec2 halfRoom=vec2(opening.x*.495,1.74);
      vec2 start=glassXY+vec2(0.,.244);
      vec2 hit=(halfRoom-sign(slope)*start)/max(abs(slope),vec2(.0001));
      float endWall=2.35+.58*age;
      float travel=min(endWall,min(hit.x,hit.y));
      vec2 finish=start+slope*travel;
      vec2 wall=vec2(hit.x<travel+.0001 ? travel*.77-1.1 : finish.x,finish.y);
      float seam=abs(finish.x)/halfRoom.x;
      float ceiling=smoothstep(1.67,1.74,finish.y);
      float bevel=max(.016,aa*opening.y);
      // Limewashed walls, dark wood panelling and exposed oak beams.
      float board=1.-smoothstep(-.43-bevel,-.43+bevel,wall.y);
      float beams=1.-smoothstep(.061,.061+bevel,abs(fract(finish.x*.88+.5)-.5));
      float wood=max(board,ceiling*(.42+.58*beams));
      float side=1.-.29*smoothstep(.86,1.,seam);
      float indirect=.65+.35*smoothstep(.02,1.3,travel);
      float lamp=exp(-1.62*length(wall-vec2(.74-age,.49)));
      float panel=max(abs(wall.x+.39-age*.75)-.56,abs(wall.y-.23)-.452);
      float rim=1.-smoothstep(.024,.024+bevel,abs(panel));
      float canvas=1.-smoothstep(-bevel,bevel,panel);
      float skyline=.17+.087*cos(wall.x*8.3+paint*7.);
      float pigment=.49+.28*smoothstep(skyline-bevel,skyline+bevel,wall.y);
      float picture=mix(1.,pigment,canvas)-.36*rim;
      float room=side*indirect*(1.-.66*wood)*mix(1.,picture,detail*(1.-ceiling));
      // Move the embroidered drapes independently of the back wall.
      vec2 curtain=p+slope*min(.104,travel)/opening;
      float gather=.085+.087*age+.047*cos(curtain.y*8.-.28);
      float folds=.72+.26*cos(curtain.x*122.+age*14.+curtain.y*2.);
      float veil=smoothstep(-aa,aa,abs(curtain.x)-gather)*smoothstep(.13,.31,age)*detail;
      vec3 fabric=mix(vec3(.52,.21,.105),vec3(.68,.535,.32),warm)*folds;
      vec3 wallTint=mix(vec3(.41,.26,.135),vec3(.55,.435,.29),warm);
      vec3 interior=mix(wallTint*room,fabric,veil);
      float fresnel=pow(1.-clamp(windowEye.z/length(windowEye),0.,1.),3.);
      float facing=.46+.36*fresnel;
      vec3 glazingColor=mix(skyGlass,mix(interior*.43,skyGlass,facing),detail);
      diffuseColor.rgb=mix(diffuseColor.rgb,glazingColor*shade,pane*fade);
      float bounce=mix(room*(.61+.88*lamp),folds*.54,veil);
      totalEmissiveRadiance=glow*mix(.63,bounce,detail);
    }
  }
`;

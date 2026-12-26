// Close masonry and joinery for the eastern approach.
const {sin,cos,PI}=Math;
const chalk=0xf0e6cf, limestone=0xdac6a9, umber=0x93765b, bronze=0x83623e;
const lead=0x342f32, oak=0x653921, walnut=0x402516;
const glass=[0x214872,0x922d3f,0x377a7a,0xc48332];

// A stepped heraldic panel fixed to the gate or palace lintel.
export function crest(at,x,y,size){
  const gold=0xeab75a;
  at('rib',0x203849,x,y,0,.45,3.74*size,4.45*size);
  at('gem',gold,x+.37,y,0,.24,2.46*size,.77*size);
  for(const side of [-1,1]){
    at('gem',gold,x+.35,y-.2*size,side*1.18*size,.18,1.18*size,.38*size,0,side*.27);
    at('rib',gold,x+.28,y+side*1.84*size,0,.17,.16,4.77*size);
  }
}

// Five independently recessed lights, carried by stone piers. Keep the
// glass at both LODs so the night silhouette survives an aerial approach.
export function choirGlass(east,far){
  east('limestone',limestone,33.25,39.35,0,1.25,23.2,24.1);
  east('limestone',chalk,34,28.92,0,2.24,.68,24.2);
  for(let i=-2;i<=2;i++){
    const z=4.48*i,h=20.55-Math.abs(i)*2.87;
    if(!far)east('reveal',lead,34.02,29.26,z,4.26,h+.46,1,PI/2);
    east('choir',i===0?0x35748d:i%2?0x27528c:0x2b626c,far?34.5:34.16,29.6,z,3.61,h-.48,1,PI/2);
    if(far)continue;
    for(const s of [-1,1]){
      east('rib',lead,34.34,29.63+h*.398,z+s*.64,.15,h*.79,.132);
      const a=34.44;
      for(let j=0;j<5;j++){
        const y=30.44+h*(.136*j+.04);
        east('gem',glass[(j+Math.abs(i)+1)%4],a,y,z+s*1.17,.156,h*.058,.45);
      }
      // Tapered stone hoods follow the pointed head of each lancet.
      const height=h*.31,angle=Math.atan2(2.13,height);
      east('limestone',chalk,34.52,29.9+h*.845,z+s*1.065,.85,Math.hypot(height,2.13)+.27,.27,0,-s*angle);
    }
    for(let j=1;j<=5;j++){
      const y=29.61+h*j*.135;
      east('rib',bronze,34.38,y,z,.19,.13,3.62);
      east('gem',j%2?0xe09e45:0xbd5260,34.5,y-.64,z,.13,h*.056,.48);
    }
    east('gem',0xeab75a,34.52,29.27+h*.823,z,.21,h*.105,.56);
  }
  for(let i=0;i<6;i++){
    const z=(i-2.5)*4.48,h=20.33-2.32*(Math.abs(i-2.5)-.5);
    east('limestone',chalk,34.42,29+h/2,z,1.22,h,.57);
    if(!far){
      for(const dy of [0,1,h-1])east('limestone',limestone,34.48,29.47+dy,z,1.56,.43,.86);
      east('needle',chalk,34.44,29.61+h,z,.49,2.21,.49);
    }
  }
}

export function dressPortal(east) {
  function ledge(x,y,z,depth,height,width,tint=limestone){
    east('limestone',tint,x,y,z,depth,height,width);
  }
  function bar(x,y,z,depth,height,width,tint,angle=0){
    east('rib',tint,x,y,z,depth,height,width,0,angle);
  }
  function boss(x,y,z,r,tint){
    east('gem',tint,x,y,z,.73*r,r,r);
  }

  // Two person-sized wicket doors give the monumental timber leaves a
  // second scale. Inset fields, strap hinges, nail heads and bronze pulls.
  function wicket(z,side){
    bar(36.64,5.47,z,.49,4.51,2.74,walnut);
    for(const edge of [-1,1]) {
      bar(36.892,5.43,z+edge*1.211,.212,4.36,.212,oak);
      bar(36.955,5.43,z+edge*1.353,.151,4.36,.096,bronze);
    }
    for(const y of [3.49,4.97,6.17,7.55]) bar(36.89,y,z,.187,.152,2.39,oak);
    for(const [y,h] of [[4.22,1.25],[5.56,.96],[6.862,1.15]]) {
      for(const j of [-1,1]){
        const u=z+j*.547;
        bar(36.934,y,u,.106,h,.991,0x4d2b1a);
        bar(36.989,y,u,.105,h-.203,.785,oak);
        boss(37.047,y,u,.114,bronze);
      }
    }
    for(const y of [3.81,7.15]){
      bar(37.058,y,z+side*.516,.089,.134,1.62,lead);
      for(let j=0;j<4;j++) boss(37.139,y,z+side*(1.13-j*.384),.071,bronze);
    }
    bar(37.16,4.525,z-side*.842,.154,.44,.112,bronze);
    boss(37.156,4.707,z-side*.842,.09,bronze);
    for(const [y,w,h,tint] of [[7.736,3.05,.144,oak],[7.851,3.32,.122,bronze]])
      bar(36.782,y,z,.831,h,w,tint);
  }

  // Carved blind niches integrated into the outer buttresses. Their
  // deep projecting sides cast shadows onto the recessed central stones.
  function shrine(z,y) {
    ledge(39.42,y+3.77,z,.61,7.56,2.52,umber);
    east('reveal',0x423738,39.746,y+.33,z,1.95,6.87,1,PI/2);
    for(const side of [-1,1]){
      const u=z+side*1.082;
      east('drum',chalk,39.847,y+3.391,u,.216,6.31,.216);
      for(const t of [.359,6.423]) ledge(39.821,y+t,u,.684,.266,.575,chalk);
      east('limestone',chalk,39.831,y+7.39,z+side*.608,.69,2.402,.292,0,-side*.57);
      east('needle',limestone,39.841,y+7.12,u,.263,1.27,.263);
    }
    for(const [t,w,h] of [[.054,3.05,.41],[.276,2.8,.165],[8.44,.648,.224]])
      ledge(39.655,y+t,z,1.412,h,w,chalk);
    east('needle',chalk,39.831,y+8.903,z,.241,.753,.241);
    // Tapered alabaster torch rising from a fluted bracket.
    east('drum',limestone,39.879,y+1.12,z,.595,1.47,.595);
    for(const [t,r] of [[1.92,.656],[2.12,.724],[4.11,.319],[4.372,.552]])
      east('drum',chalk,39.882,y+t,z,r,.245,r);
    east('drum',limestone,39.875,y+3.119,z,.253,1.899,.253);
    east('gem',bronze,39.981,y+5.226,z,.357,.862,.479);
    for(const side of [-1,1])
      east('gem',chalk,39.945,y+5.036,z+side*.348,.234,.596,.239,0,side*.43);
  }

  for(const side of [-1,1]) {
    wicket(side*2.828,side);
    const z=side*12;
    for(const [y,h,d,w,c] of [[4.1,2.06,3.19,3.29,umber],[5.18,.42,3.46,3.58,chalk],
      [5.61,.54,3.04,3.03,limestone],[15.57,.512,3.69,3.71,chalk],
      [16.09,.63,3.32,3.32,umber],[16.66,.54,3.815,3.816,chalk],
      [27.63,.446,3.53,3.536,limestone],[28.136,.615,3.72,3.727,chalk],
      [34.377,.738,3.24,3.25,umber],[34.942,.413,3.75,3.75,chalk]])
      ledge(38.147,y,z,d,h,w,c);
    shrine(z,6.29);
    shrine(z,17.34);
    for(const edge of [-1,1]) {
      east('drum',chalk,39.268,31.45,z+edge*.743,.239,6.16,.239);
      east('needle',chalk,39.275,35.808,z+edge*.743,.374,1.473,.374);
    }
    for(let i=0;i<4;i++){
      const x=36.1+i*.64, u=side*(7+i);
      for(const [y,h,r,c] of [[3.56,1.153,.824,umber],[4.231,.19,.887,chalk],
        [4.5,.244,.791,limestone],[15.96,.294,.816,limestone],[16.298,.353,.887,umber],
        [16.692,.319,.944,chalk]])
        east('drum',c,x,y,u,r,h,r);
      for(const edge of [-1,1]) east('drum',chalk,x+.622,10.226,u+edge*.192,.112,11.452,.112);
    }
    // Panelled rails and recessed bosses framing the centre leaves.
    for(const u of [4.243,5.832]) bar(36.521,12.005,u*side,.411,12.916,.187,oak);
    for(const y of [9.21,14.12,17.51]) {
      bar(36.496,y,side*5.018,.366,2.319,1.37,walnut);
      bar(36.697,y,side*5.018,.13,2.046,1.136,oak);
      east('gem',bronze,36.781,y,side*5.018,.182,.736,.371);
    }
  }

  // The original archivolts spring 17 metres above the square. Separate
  // dressed blocks run tangent to the outer curve, with a proud keystone.
  for(let i=-15;i<=15;i++){
    const a=i*PI/31, y=17+10.36*cos(a), z=10.36*sin(a);
    east('limestone',i%2?chalk:limestone,38.872,y,z,i?.894:1.437,i?1.413:2.01,1.004,0,a);
    bar(39.35,17+10.876*cos(a),10.876*sin(a),.342,.19,1.1,chalk,a);
    if(!(i%2)) boss(i?39.347:39.717,y,z,i?.245:.47,i?umber:bronze);
  }

  // A three-course string and closely spaced corbels separate the
  // window from the row of six lancets in the steep gable.
  for(const [y,h,d,w,c] of [[51.12,.224,2.077,29.3,umber],[51.781,.217,2.457,30.42,chalk],
    [52.119,.497,2.588,30.56,limestone],[52.543,.368,2.909,30.926,chalk]])
    ledge(34.239,y,0,d+.572,h,w,c);
  for(let j=-17;j<=17;j++) ledge(35.127,51.469,j*.831,1.031,.482,.41,chalk);
  for(const side of [-1,1]) for(let i=0;i<3;i++){
    const z=side*(1.45+i*3.27), h=12.45-i*3.26;
    for(const edge of [-1,1]){
      const u=z+edge*.394;
      for(let j=1;j<=3;j++)
        east('gem',glass[(i+j)%4],35.497,53.113+h*j*.169,u,.058,h*.068,.214);
    }
  }
}

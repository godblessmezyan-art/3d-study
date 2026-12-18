// Close masonry and joinery for the eastern approach. These pieces use
// the cathedral's existing local frame and leave its solar wheel intact.
const {sin,cos,PI}=Math;
const chalk=0xf0e6cf, limestone=0xdac6a9, umber=0x93765b, bronze=0x83623e;
const lead=0x342f32, oak=0x653921, walnut=0x402516;
const glass=[0x214872,0x922d3f,0x377a7a,0xc48332];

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
  // second scale. Inset fields, strap hinges, nail heads and hand rings.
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
    east('oriel',bronze,37.16,4.525,z-side*.842,.16,.19,.72,PI/2);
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
    // Panelled rails and recessed bosses framing the centre medallion.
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

  // Radial coloured glass separated by raised lead cames. Preserve
  // the original wheel, rays, gold petal frames and their night lighting.
  for(let i=0;i<16;i++){
    const a=PI*(i+.5)/8, u=cos(a),v=sin(a);
    for(const [r,w,h] of [[3.793,.597,.947],[5.429,.719,1.138],[7.049,.578,.944],[9.226,1.049,.632]])
      east('gem',glass[(i+Math.floor(r))%4],34.119,39+r*u,r*v,.389,h,w,0,a);
    for(const r of [4.59,6.264]) bar(34.514,39+r*u,r*v,.167,.112,1.788,lead,a);
    east('gem',glass[i%4],34.026,39+1.61*u,1.61*v,.365,.709,.287,0,a);
    for(const offset of [-PI/32,PI/32]){
      const b=a+offset;
      east('limestone',i%2?limestone:chalk,34.013,39+11.442*cos(b),11.442*sin(b),2.214,.959,2.162,0,b);
    }
    boss(35.149,39+11.426*u,11.426*v,.313,umber);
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

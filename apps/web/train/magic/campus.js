// A raised stone deck over the shore. No changes to height samples or saves.
export const academy={key:'academy',name:'苍穹魔法学院',x:500,z:-480,y:16,height:37,
  stop:{x:496.25,z:-439,yaw:0}};
export const onDeck=(x,z,m=0)=>Math.abs(x-academy.x)<=32+m&&z>=academy.z-27-m&&z<=academy.z+57+m;
export const stations={
  mentor:[-3,10,'导师 · 塞蕾娜','二阶时，在「成长」中选择战士侧或法师侧。回到我身边，随时可以改誓、重分属性。'],
  library:[-15,-9,'星穹图书馆','研读典籍，解锁高阶法术。'],
  lab:[15,-9,'元素研究室','研究元素附着与八种反应。'],
  range:[-15,9,'西翼训练场','在阵内挥动武器或施放战斗法术，每次修习获 4 经验。施法还能提升熟练度与亲和。'],
  trial:[15,9,'六芒试炼厅','在 24 秒内依次施放指定元素的攻击法术。'],
  gate:[0,-11,'传送大厅','选择院内的传送目的地。']
};
export function stationAt(p){
  if(p?.mode!=='field'||!p.grounded||Math.abs(p.y-academy.y-1.65)>.35)return;
  for(const [id,[x,z]] of Object.entries(stations))
    if(Math.hypot(p.x-academy.x-x,p.z-academy.z-z)<3.7)return id;
}
export function campusWall(x,z,margin=0) {
  if(!onDeck(x,z,margin+1))return false;
  const u=x-academy.x,v=z-academy.z,a=Math.abs(u),b=Math.abs(v),pad=.65+margin;
  if(a>31.4-margin||v< -26.4+margin||v>56.4-margin)return true;
  if(b<18+pad && (Math.abs(a-24)<pad || Math.abs(a-7)<pad&&Math.abs(b-9)>2.25-pad))return true;
  if(a<24+pad && (Math.abs(b-18)<pad && (v<0||a>3-pad) || b<pad && a>7))return true;
  if(Math.hypot(a-24,b-18)<3.25+margin || Math.hypot(u+3,v-10)<.73+margin)return true;
  if(a>8&&a<24&&(b>15.6-margin&&b<18||a>21.6-margin&&b<17))return true;
  if(Math.hypot(a-5,b-4)<.95+margin)return true;
  if(v>19){
    if(Math.abs(a-4.455)<.82+margin&&[21,25].some(j=>Math.abs(v-j)<.82+margin))return true;
    if(Math.abs(v-24)<1.04+margin&&[9,11.9,14.8].some(i=>Math.abs(a-i)<1.04+margin))return true;
    return a>18.85-margin&&a<29.15+margin&&v>22-margin&&v<53+margin&&Math.abs(a-24)>2.86-margin;
  }
  return Math.abs(b-9)<.82+margin&&Math.abs(Math.abs(a-15)-3.6)<.82+margin;
}

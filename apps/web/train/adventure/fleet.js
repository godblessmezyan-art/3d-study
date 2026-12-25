// Ground travel is personal, even when the train belongs to another pilot.
const rides=[
  {id:'bike',name:'魔导摩托',type:'疾驰型',speed:22,boost:36,jump:6.4,margin:.17,
    description:'双轮符环在路面上蓄起风压。沿驿道长途疾驰，松开方向即可停车。'},
  {id:'mech',name:'巨像机甲',type:'重装型',speed:15,boost:24,jump:10.5,margin:.54,
    description:'双腿的魔导活塞能将重甲送上三米高空，适合在起伏的山野间探路。'},
].map(v=>({...v,available:true,unlock:0,ground:true}));
export const groundVehicle=id=>rides.find(v=>v.id===id);

// Models own their variants. A teaser has no unlock rule and no usable variant.
export const vehicles=[
  {id:'train',name:'苍穹列车',type:'空中列车',available:true,unlock:0,paints:[
    {id:'jade',name:'翡翠原装',metres:0,color:0x0a3935,swatch:'#217769'},
    {id:'ruby',name:'绯霞之翼',metres:1000,color:0x922f35,swatch:'#be4851'},
    {id:'indigo',name:'午夜星河',metres:5000,color:0x313d82,swatch:'#687acc'},
  ]},
  {id:'ufo',name:'UFO',type:'未知飞行物',available:false},
  ...rides,
];
export const trainPaint=id=>vehicles[0].paints.find(p=>p.id===id);
export const formatDistance=m=>m<1000?Math.floor(m)+' m':(Math.floor(m/10)/100).toFixed(2)+' km';

export function createFleet(saved,save,catalog=vehicles) {
  const data={metres:0,owned:[],active:'train',paint:'jade',ground:'bike'};
  if(Number.isFinite(saved?.metres) && saved.metres>=0 && saved.metres<=1e12)data.metres=saved.metres;
  const find=id=>catalog.find(v=>v.id===id);
  const owns=v=>!!v?.available && data.owned.includes(v.id);
  const unlocked=(v,p)=>owns(v) && v.paints?.includes(p) && data.metres>=p.metres;
  // Optional distances grant vehicles automatically. Other available models
  // can be awarded by id. Never restore a teaser, even from an edited save.
  function collect(id,persist=true) {
    const v=find(id);
    if(!v?.available || owns(v) || (v.unlock!=null && data.metres<v.unlock))return false;
    data.owned.push(v.id);
    if(persist)save();
    return true;
  }
  for(const v of catalog) {
    if(v.unlock!=null || (Array.isArray(saved?.owned) && saved.owned.includes(v.id)))collect(v.id,false);
  }
  function equip(model,paint,persist=true) {
    const v=find(model);
    if(!owns(v))return false;
    if(v.ground) {
      if(paint!=null)return false;
      data.ground=model;
      if(persist)save();
      return true;
    }
    const p=paint==null?v.paints?.[0]:v.paints?.find(p=>p.id===paint);
    if(v.paints?.length && !unlocked(v,p))return false;
    if(paint!=null && !p)return false;
    data.active=model;
    data.paint=p?.id??null;
    if(persist)save();
    return true;
  }
  if(!find(saved?.active)?.ground)equip(saved?.active,saved?.paint,false);
  if(find(saved?.ground)?.ground)equip(saved.ground,null,false);

  // Count only continuous intervals aboard the same pilot's train.
  let previous,source;
  function record(odometer,owner,onboard) {
    const distance=odometer-previous;
    const continuous=owner===source && onboard && Number.isFinite(odometer);
    previous=onboard?odometer:undefined;
    source=owner;
    if(!continuous || !(distance>0 && distance<=120))return;
    const start=data.metres;
    data.metres=Math.min(1e12,start+distance);
    // Scanning the small register once per whole metre is sufficient for
    // integer milestones. Keep the fractional progress in the save.
    if(Math.floor(start)===Math.floor(data.metres))return;
    const earned=[];
    for(const v of catalog) {
      if(v.unlock>start && v.unlock<=data.metres && collect(v.id,false))earned.push(v.name);
      if(owns(v))for(const p of v.paints||[]) {
        if(p.metres>start && p.metres<=data.metres)earned.push(p.name);
      }
    }
    if(earned.length) {
      save();
      return earned.join('、');
    }
  }
  return {data,owns,unlocked,collect:id=>collect(id),equip:(model,paint)=>equip(model,paint),record};
}

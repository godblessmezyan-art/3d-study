import {localPoint} from './wards.js';

const {sin,cos,PI,atan2}=Math;
const town={x:0,z:0,a:0};
const greetings=[
  '',
  '这匹布染了三回，等日头再高点，蓝色就透出来了。',
  '风车刚磨完今早的面粉，顺着麦香就能找到烤炉。',
  '金穹宫的卫队每天沿柱廊换岗。要看金顶，从广场这头看最清楚。',
  '我家的小铺就在西门里面，门口挂着一只铜壶。',
  '我刚从钟楼下的书摊借了一本游记，讲的是云上庭。',
  '花农天没亮就进了北门，今天的花还带着露水。'
];
const offers=[null,ware=>'这是用本地染料做的'+ware+'，拿到日光底下看看纹路吧。',
  ware=>'尝尝今早送来的'+ware+'吧，带在路上也方便。',null,
  ware=>'这只'+ware+'刚从工坊送来，边沿还是我亲手磨的。',
  ware=>'这册'+ware+'刚刚装好书脊，翻页时轻一点。',ware=>'这束'+ware+'是清早摘的，还带着露水呢。'];
const nightWatch='夜里沿着灯柱走，穿过内城的日门就是空港。';

// Schedules live in city space, independent of the camera, quality and
// floating origin. The same sample drives selection, shadows and feet.
export function routines({wards,booths,roads,lanes}) {
  const list=[];
  function stand(frame,u,v,yaw,line,role,late=false,h=.12) {
    const {x,z}=localPoint(frame,u,v);
    const phase=x+z;
    list.push({line,role,late,pose:t=>[x,z,h,frame.a+yaw+.17*sin(t*.79+phase),0,0]});
  }
  function walk(frame,u,v,along,length,line,role,late=false,h=.115) {
    const origin=localPoint(frame,u,v);
    const angle=frame.a+along,dir={...origin,a:angle};
    const phase=list.length*2.4,speed=1.07+.22*cos(phase);
    list.push({line,role,late,pose(t) {
      // Walk both ways with a rounded turn, easing the stride at each end.
      const a=phase+t*speed/length;
      const {x,z}=localPoint(dir,length*sin(a),.32*cos(a));
      const leg=Math.floor((a+PI/2)/PI);
      const distance=length*(2*leg+1+(leg%2?-1:1)*sin(a));
      return [x,z,h,angle+atan2(length*cos(a),-.32*sin(a)),distance*5.93,Math.min(1,2.6*Math.abs(cos(a)))];
    }});
  }
  for(const booth of booths) {
    const {ware,sector}=booth;
    stand(booth,0,-.56,PI/2,offers[sector](ware),'vendor');
    stand(booth,2.59,.83,-PI/2,greetings[sector],'shopper');
  }
  for(const ward of wards) {
    const {sector,name}=ward;
    const line=greetings[sector];
    for(const s of [-1,1]){
      walk(ward,-14,s*4.2,0,30,'前面就是'+name+'，今天可真热闹。','porter');
      walk(ward,s*(sector===3?2.2:4.23),0,PI/2,47,line,'shopper',true);
      walk(ward,s*(sector===3?1:5.25),0,PI/2,21,line,'porter');
      if(sector===3) {
        stand(ward,21,s*5,-PI/2,line,'guard',true);
        walk(ward,9,s*12,0,10,line,'guard',true);
        stand(ward,14,s*20,PI,line,'shopper');
        stand(ward,14,s*18.63,0,'王宫前的太阳纹和城门上的是同一位师傅铸的。','porter');
      } else {
        stand(ward,-12,s*8,PI/2,line,'shopper');
        stand(ward,-10.7,s*8,-PI/2,'约好了在'+name+'的喷泉边见面。','porter');
      }
    }
    for(let i=0;i<6;i++){
      const r=5.95+.48*(i%3), sign=i%3===1?1:-1;
      list.push({role:i%3?'shopper':'porter',late:i===0,line,pose(t){
        const a=sign*t*.98/r+i*2.4+sector;
        const {x,z}=localPoint(ward,r*cos(a),r*sin(a));
        return [x,z,.119,ward.a-a+(sign<0?PI:0),t*5.81+i,1];
      }});
    }
  }
  for(const {a,finish} of roads.slice(1)) {
    const axis={...town,a:-a};
    for(let j=0;j<6;j++) {
      const far=Math.min(finish-18,287);
      walk(axis,(far+150)/2,(j%2?1:-1)*(1.05+j*.25),0,(far-150)/2,
        j%3?'这条路从田野一直通到教堂脚下。':'运货的车得赶在日落前过城门。',j%3?'porter':'guard',j%3===0,.081);
    }
  }
  for(const s of [-1,1]){
    const x=s===1?164:184;
    stand(town,x-1,s*13.79,s===1?0:PI,'这车葡萄汁从城外的葡萄园来，下一班列车就要装货了。','porter',false,.276);
    stand(town,x+1,s*14.06,s===1?0:PI,'过了白石拱廊就是外城。找钟楼下的书摊，可以往北走。','porter',false,.276);
    walk(town,174,s*19,0,13,'再等一会儿，远行的客人就都到齐了。','shopper',false,.276);
    walk(town,172,s*11.2,0,15,'欢迎来到曙光王都，往西穿过日门就是主街。','shopper',false,.276);
    // Neighbours browsing the original counters between passing pilgrims.
    for(let j=0;j<3;j++) stand(town,77.8+j*20,s*5.91,s===1?0:PI,
      ['我每天都来买一篮苹果。','摊主给我留了两串葡萄，给家里人尝尝。','等会儿一起去看看大教堂的花窗吧。'][j],'shopper',false,.143);
  }
  // Local errands use short, two-way trips between the front doors.
  for(const lane of lanes) if(lane.residential) {
    walk(lane,0,1.32,0,lane.d/2-5,'我正去给街坊送刚烤好的面包。','porter');
    walk(lane,0,-1.32,0,lane.d/2-4,'晾在楼上的床单都快干了，今天的风真好。','shopper');
  }
  return list.map((r,i)=>({...r,index:32+i,nightLine:r.role==='guard'?nightWatch:'天黑了，我正沿着街灯往家走。'}));
}

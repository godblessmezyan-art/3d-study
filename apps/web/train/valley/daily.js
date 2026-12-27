import {identify,stalls,town} from './plan.js';
import {city,structures} from '../marches/plan.js';
import {surface} from '../airspace.js';
import {randomAt} from '../atlas.js';

export const tradingHours={town:[6.5,18.5],city:[8,20]};
export function onDuty(hour,[start,end]) {
  return start<end ? hour>=start && hour<end : hour>=start || hour<end;
}
export const marketOpen=(key,hour)=>onDuty(hour,tradingHours[key]);
export function marketSign(key) {
  const name=key==='city'?'曦门城十字广场':'翡翠溪河市';
  const pad=n=>String(n).padStart(2,'0');
  const times=tradingHours[key].map(h=>pad(Math.floor(h))+':'+pad(Math.round(h*60)%60));
  return name+' · 已收市，每日 '+times.join(' 至 ')+' 营业。';
}
const pi=Math.PI;
const goods=[
  ['梨贩','河边的青梨刚到，挑带叶子的，路上能多放两天。'],
  ['磨坊主','面粉从金穗村过石桥运来。磨坊就在村子的东头。'],
  ['果农','这篮红果留给下一班渡船，往东沿码头走就到。'],
  ['酿酒人','驿站捎来的蜂蜜正好够酿一桶果酒。'],
  ['茶商','北门外的天空港今天卸了两箱春茶。'],
  ['织娘','花园送来的染草煮开，丝带就有了这种金色。'],
  ['香料商','松阶村的杜松子和柑橘皮一起烤，最适合做冬天的香包。'],
  ['行商','东门外的路通往松阶村，过了山口就能见到要塞。'],
];
export const freightHours=[6,19];
const hours={day:[7,18],early:[5,13],late:[12,21],watch:[19,6],road:freightHours};
function address(key,x,z) {
  const id=identify('resident',key,x,z),seed=parseInt(id.slice(-6),16);
  return {id,index:seed,offset:randomAt(seed,11),dye:seed%7};
}

export const counters=[...stalls.map(p=>({...p,owner:'town'})),...structures.filter(p=>p.model==='stall')].map((p,i)=>{
  const east=p.owner==='city',side=Math.sign((east?city:town).z-p.z);
  const [job,text]=goods[east?4+i%4:i];
  const name=['露卡','麦林','缇娜','托马','艾妲','伊芙','贝伦','佩洛','玛拉','塔娜','文森','维克'][i];
  // The north-west stall overlaps the guild corner. Keep the original
  // interaction point and ID, but stand on the clear end of the counter.
  const x=i===0?p.x+.8:p.x;
  return {...address('counter/'+p.id,p.x,p.z),owner:p.owner,x,z:p.z-side*.24,
    front:[p.x,p.z+side*(east?2.73:1.98)],yaw:side<0?pi:0,side,
    line:job+name+' · '+text,role:'vendor',vendor:true};
});

// Compile once in metres. The two points straddling a corner give a
// continuous heading, including when a cart axle crosses the bridge seam.
export function course(points) {
  const edges=[];
  let length=0;
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
    const span=Math.hypot(dx,dz);
    if(!span) continue;
    edges.push({x,z,dx:dx/span,dz:dz/span,start:length});
    length+=span;
  }
  if(!length)throw Error('Empty pedestrian route');
  function at(m) {
    const d=Math.min(length,Math.max(0,m));
    let lo=0,hi=edges.length;
    while(lo+1<hi) {
      const mid=(lo+hi)>>1;
      if(edges[mid].start<=d)lo=mid;
      else hi=mid;
    }
    const e=edges[lo];
    return {x:e.x+e.dx*(d-e.start),z:e.z+e.dz*(d-e.start)};
  }
  function pose(m,span=.55) {
    const p=at(m),a=at(m-span),b=at(m+span);
    return {...p,yaw:Math.atan2(b.x-a.x,b.z-a.z)};
  }
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  return {length,pose,minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
}

// Work shifts follow the local clock. Within a shift the journey is a
// function of elapsed play time, so a fixed sun still allows walking.
// Each leg starts and ends at rest. Turn at the stop before returning.
export function legTiming({path,speed,dwell,cart}) {
  const pad=cart?3:0,span=path.length-2*pad;
  const ramp=.65,duration=span/speed+ramp,leg=duration+dwell;
  return {pad,span,ramp,duration,leg};
}
export function positionOn(job,time) {
  const {path,speed,offset,cart,lane}=job;
  const {pad,span,ramp,duration,leg}=job.timing??legTiming(job);
  const phase=time+offset*leg*2,t=phase%(leg*2),back=t>=leg,u=back?t-leg:t;
  const left=duration-u,edge=Math.max(0,Math.min(u,left));
  const run=edge<ramp?edge*edge/(2*ramp):edge-ramp*.5;
  const dist=pad+(u<duration*.5?run*speed:span-run*speed);
  const d=back?path.length-dist:dist;
  const p=path.pose(d,cart?1.23:.55),stride=Math.min(1,edge/ramp);
  const turn=Math.max(0,Math.min(1,(u-leg+(cart?3:1.3))/(cart?3:1.3)));
  p.yaw+=(back?pi:0)+pi*turn*turn*(3-2*turn);
  const side=lane*Math.max(0,Math.min(1,(d-pad)/2,(path.length-pad-d)/2));
  p.x+=side*Math.cos(p.yaw);
  p.z-=side*Math.sin(p.yaw);
  // Odometer stays monotonic when the cart turns to face the return road.
  const travel=Math.floor(phase/leg)*span+dist-pad;
  return {...p,stride,travel,step:travel*5.9,back,stopped:u>=duration,d};
}

export function createDailyLife(network,adventure) {
  const roads=new Map(network.roads.map(r=>[r.key,r.points]));
  const start=k=>roads.get(k)[0],end=k=>roads.get(k).at(-1);
  const jobs=[];
  function journey(key,role,shift,from,to,line,options={}) {
    const route=network.route(from,to,false);
    if(!route) throw Error('Unreachable daily route '+key);
    const points=[from,...route.waypoints];
    // Turn directly off the last block at the stall. Walking to the
    // square and back would cause a U-turn in the middle of traffic.
    if(options.counter) {
      const [x,z]=options.counter.front;
      const row=points.at(-1)[1];
      while(points.length>2 && points.at(-2)[1]===row &&
         (points.at(-2)[0]-x)*(points.at(-1)[0]-x)>=0) points.pop();
      points.pop();
      points.push([x,row],[x,z]);
    }
    const path=course(points);
    const person=address(key,from[0],from[1]);
    jobs.push({...person,key,role,path,line,shift,roads:route.keys,speed:1.06+.24*person.offset,
      lane:.52,dwell:6,...options});
  }

  // Each customer leaves a different front door. Only the last few
  // metres cross the plaza, ending on the public side of the counter.
  for(const [i,c] of counters.entries()) {
    const east=c.owner==='city',center=east?city:town;
    const home=east?'cityDoor'+(c.side>0?-1:1)+'/0/'+(Math.sign(c.x-city.x)*(i%2?44:29)):
      (c.side>0?'northFront':'southFront')+(c.x<town.x?2:4);
    journey('shop/'+c.id,'shopper',tradingHours[c.owner],end(home),[center.x,center.z],
      east?'赶集人 · 趁北门还没换岗，我要捎点香料回家。':'赶集人 · 给今晚的炖梨挑点蜂蜜，天黑前还得去码头。',
      {counter:c,dwell:14,lane:1.13});
  }
  function walk(key,role,shift,from,to,line,lane=.6) {
    journey(key,role,hours[shift],from,to,line,{lane});
  }
  walk('quay','porter','day',end('northFront5'),end('townPier'),'码头搬运工 · 渡船只载行人，大车得绕上游的石桥。',.48);
  walk('baker','porter','early',end('southBack1'),end('northFront2'),'面包师 · 麦香飘过河，就知道第一炉面包好了。');
  walk('inn','shopper','late',end('southFront0'),end('northBack0'),'旅店老板 · 今晚客房都住满了，往西走还有南岭驿站。');
  walk('waterside','guard','watch',start('market'),end('quay'),'河岸巡夜人 · 渡口风大，沿着灯走，别靠近岸边。',.92);
  walk('mill','porter','day',end('upper2'),end('millYard'),'磨坊学徒 · 河谷的车队在等今天最后一袋麦粉。');
  walk('field','porter','early',end('lower1'),end('upperTrack'),'麦农 · 晨露退了就能下田，正午前要把麦捆收好。');
  walk('seed','shopper','day',end('upper0'),end('lowerTrack'),'育种人 · 北坡的麦粒小，留下来做种却很耐寒。');
  walk('farm','porter','late',end('lower3'),end('upper1'),'农夫 · 夏天在风车底下乘凉，冬天就去驿站围炉。');
  walk('rural','guard','watch',start('wheatLane'),end('wheatLane'),'守田人 · 风车边有夜鸟，别惊了它们。');
  walk('letter','guard','day',end('postYard'),start('market'),'信使 · 过了南岭驿站，向西沿大路就能回到王都。',1.08);
  walk('creek','porter','early',end('mill'),start('postYard'),'磨坊脚夫 · 沿水渠北上，听到水轮声就快到银镜湖了。');
  walk('host','porter','late',end('postYard'),start('postYard'),'驿站掌柜 · 炉上有热汤，赶长路前先暖暖身子。',.23);
  walk('post','guard','watch',end('postYard'),start('stationPath'),'守驿人 · 站坪往南是通向贸易镇的岔口。');
  walk('bells','guard','day',start('cityWalk'),end('portWalk'),'城门卫士 · 钟响之后，北门外的飞船就要起航了。',1.12);
  walk('cargo','porter','early',end('cityDoor-1/1/44'),end('portLane'),'港口装卸工 · 清晨的头一班船捎来了山地的药材。');
  walk('tailor','shopper','day',end('cityDoor1/2/-44'),end('cityDoor1/1/44'),'裁缝 · 我替东门的商队缝了一面新旗。');
  walk('quarry','porter','late',end('cityDoor1/2/57'),end('cityDoor-1/2/-57'),'石匠 · 钟楼花窗下的白石，是从松阶村一点点运下来的。');
  walk('sentry','guard','watch',start('grandWay'),end('grandWay'),'守夜人 · 市集已经打烊，早上八点再来吧。',1.05);
  walk('gates','guard','watch',start('cityWalk'),end('portLane'),'夜班卫士 · 南门到北门都是巡逻路，放心走。',.93);
  for(const tier of [-1,0,1]) {
    walk('pine'+tier,'porter',tier===1?'late':tier?'early':'day',end('mountporch'+tier+'-39'),end('mountporch'+tier+'18'),
      '山民 · 沿中央的坡道走，石墙两头都没有台阶。',.9);
  }
  walk('stairs','shopper','day',end('mountporch1-18'),end('mountporch-139'),'采药人 · 上层的山风最凉，正好晾晒草药。');
  walk('pass','guard','watch',start('mountWalk'),start('upperRamp'),'山口守卫 · 天亮前山道结露，小心脚下。');

  // Independent two-person relays use the same graph as walking directions.
  // Overland freight cannot shortcut via the passenger ferry.
  function relay(key,from,to,origin,destination,outward,returning,offset) {
    journey('cart/'+key,'porter',hours.road,from,to,'',{cart:true,lane:0,dwell:23,speed:1.32,
      origin,destination,outward,returning,offset,
      cartId:identify('cart',key,...from),escort:address('escort/'+key,...from)});
  }
  relay('gate',start('highway'),start('postYard'),'曙光王都','南岭驿站','染布','蜂蜜',.18);
  relay('post',start('postYard'),start('north'),'南岭驿站','翡翠溪贸易镇','蜂蜜','果酒',.34);
  relay('grain',start('wheatLane'),start('north'),'金穗村','翡翠溪贸易镇','麦粉和青梨','种子',.13);
  relay('sails',start('upperTrack'),end('harvest'),'金穗村','黄金风车原野','麦捆','面粉',.27);
  relay('bells',end('harvest'),end('bellPass'),'黄金风车原野','云巅修道院','面粉','药草',.38);
  relay('garden',end('bellPass'),end('cityWalk'),'云巅修道院','曦门城','药草和春茶','茶叶',.44);
  relay('ridge',end('cityWalk'),end('mountWalk'),'曦门城','松阶村','染布','山茶和彩绸',.19);
  relay('fort',end('mountWalk'),end('passGate'),'松阶村','圣辉边境要塞','干粮','边关邮袋',.31);

  const relays=jobs.filter(j=>j.cart);
  for(const job of jobs)job.timing=legTiming(job);
  adventure?.economy.bind(relays);
  function poseFor(j,hour,time) {
    const reserved=j.key==='cart/post' && adventure?.escort();
    return reserved || (onDuty(hour,j.shift)?positionOn(j,time):null);
  }
  function shipment(job,p) {
    return {id:job.cartId,key:job.key,cargo:p.back?job.returning:job.outward,
      goal:p.back?job.origin:job.destination,driver:job.id};
  }
  function overview(hour,time) {
    const carts=[];
    for(const j of relays) {
      const pose=poseFor(j,hour,time);
      if(pose)carts.push({...pose,...shipment(j,pose)});
    }
    return {carts,hour,town:marketOpen('town',hour),city:marketOpen('city',hour)};
  }
  function sample(hour,time,x,z,radius=250,freightTime=time) {
    const people=[],carts=[];
    const near=p=>(x-p.x)**2+(z-p.z)**2<=radius*radius;
    function put(person,pose,line,role=person.role) {
      const y=surface(pose.x,pose.z);
      people.push({id:person.id,index:person.index,dye:person.dye,role,line,y,...pose});
    }
    for(const c of counters) if(near(c) && marketOpen(c.owner,hour))
      put(c,{x:c.x,z:c.z,yaw:c.yaw+.095*Math.sin(time*.7+c.index),step:0,stride:0,vendor:true},c.line);
    for(const j of jobs) {
      const a=j.path;
      if(x<a.minX-radius-2 || x>a.maxX+radius+2 || z<a.minZ-radius-2 || z>a.maxZ+radius+2)continue;
      const p=poseFor(j,hour,j.cart?freightTime:time);
      if(!p || !near(p)) continue;
      if(!j.cart) {
        if(j.shift===hours.watch)p.lantern=true;
        // Collect flour and tea at the mill and harbour, and take fruit and
        // bread out from the shops. Hand loads do not credit the ledger.
        if(!p.back && j.key==='quay')p.load='fruit';
        if(!p.back && j.key==='baker')p.load='bread';
        if(p.back && j.key==='mill')p.load='flour';
        if(p.back && j.key==='cargo')p.load='tea';
        put(j,p,j.line);
        continue;
      }
      const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw);
      const load=shipment(j,p),{cargo,goal}=load;
      const extra=adventure?.economy.relay.cargo(j.key);
      const line=p.waiting?'车夫 · 我在这里等你，跟上来就出发。':p.arrived?'车夫 · 我看着车，你去南排东侧把蜂蜜交给托马吧。':
        extra?'车夫 · 要去'+goal+'，还替商会捎了一箱'+extra+'。':
        p.stopped?'车夫 · 正在装卸'+cargo+'，稍后启程。':'车夫 · 这车'+cargo+'要送往'+goal+'。';
      carts.push({...p,...load,y:surface(p.x,p.z)});
      put(j,{...p,x:p.x-dx*1.21,z:p.z-dz*1.21,pushing:true},line);
      put(j.escort,{...p,x:p.x+dx*2.12,z:p.z+dz*2.12,step:p.step+1.7,escort:true},
        '商队领路人 · 我们走的是'+j.origin+'和'+j.destination+'之间的陆路。','guard');
    }
    return {people,carts};
  }
  return {jobs,relays,sample,overview,capacity:jobs.length+relays.length+counters.length};
}

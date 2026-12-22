import {settlements,point,randomAt} from './plan.js';
import {course,positionOn,legTiming} from '../valley/daily.js';
import {surface} from '../airspace.js';

const roster=new Map();
const population={city:18,town:11,village:6,farm:3,house:1};
const lines={
  city:['送信人 · 钟楼一响，我就得把下一袋信送到城外。','裁缝 · 南边的染坊送来了新布，正好赶上集市。'],
  town:['行商 · 天黑前得赶到下一个驿站，路上的石桥可多了。','面包师 · 今天第一炉烤的是蜂蜜面包。'],
  village:['村民 · 留一垄麦子不割，是给路过的雀儿的。','收谷人 · 看穗子的颜色，再过两天就能装车了。'],
  farm:['佃农 · 晒谷子最怕阵雨，帮我瞧着点天色吧。','马夫 · 货车明早才出发，今天让马歇歇脚。'],
  house:['屋主 · 这一带入夜就起雾，认准门前的小路。','屋主 · 在山里住久了，听风就知道几时下雨。'],
};
function schedule(s){
  const jobs=[],urban=s.type==='city'||s.type==='town';
  const paths=s.walks.map(course);
  for(let i=0;i<population[s.type];i++){
    const index=Math.floor(randomAt(s.x,s.z,188+i)*1e6),offset=randomAt(index,13);
    const job={id:s.id+'/resident/'+i,index,dye:index%7,offset,path:paths[i%paths.length],
      speed:.85+.48*offset,lane:.35+.52*offset,dwell:2+offset*6};
    job.timing=legTiming(job);
    job.line=s.name+' · '+lines[s.type][index%2];
    job.role=i%3?'shopper':'porter';
    if(urban&&i<4){
      const side=i%2?1:-1,[x,z]=point(s,i<2?-7:7,side*4.65);
      job.counter={x,z,yaw:s.stop.yaw+(side>0?Math.PI:0),step:0,stride:0};
      job.role='vendor';
      job.line=s.name+' · '+['果贩 · 尝尝今天的早梨吧。','花农 · 这些花都是清早摘的。','布商 · 这块蓝布是用山里的草染的。','茶商 · 来碗热茶再赶路吧。'][i];
    }
    jobs.push(job);
  }
  return jobs;
}

// Jobs use the same clock, grounded boots and conversation path as the
// original valley. No simulation or per-person updates for distant villages.
export function countryLife(people,x,z,hour,time){
  const night=hour<6||hour>=20;
  for(const s of settlements){
    if((s.x-x)**2+(s.z-z)**2>(s.radius+144)**2)continue;
    if(!roster.has(s))roster.set(s,schedule(s));
    const jobs=roster.get(s);
    for(const [i,j] of jobs.entries()){
      if(night&&(i<4||i>5)||j.counter&&(hour<7||hour>=18))continue;
      const pose=j.counter??positionOn(j,time);
      if((pose.x-x)**2+(pose.z-z)**2>144**2)continue;
      people.push({...pose,id:j.id,index:j.index,dye:j.dye,country:true,
        y:surface(pose.x,pose.z),role:night?'guard':j.role,vendor:!!j.counter,lantern:night,
        line:night?s.name+' · 巡夜人 · 路边留了灯，沿大路走就好。':j.line});
    }
  }
}

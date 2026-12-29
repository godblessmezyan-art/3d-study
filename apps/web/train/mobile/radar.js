import {cabinObstacles} from '../cabin.js';
import {arena} from '../combat/grounds.js';
import {surface} from '../airspace.js';
import {WATER} from '../land.js';

// Reuse a sliding 4 m grid. Sample at most one strip per radar refresh,
// even on a teleport, and never generate a second terrain or camera.
function elevationLayer(ctx){
  const cells=new Map();
  return p=>{
    const x=Math.round(p.x/4),z=Math.round(p.z/4);
    let budget=28;
    for(const [id,c] of cells)if(Math.abs(x-c.i)>11||Math.abs(z-c.j)>11)cells.delete(id);
    for(let j=z-10;j<=z+10;j++)for(let i=x-10;i<=x+10;i++){
      const id=i+','+j;
      let c=cells.get(id);
      if(!c){
        if(!budget)continue;
        budget--;
        const y=surface(i*4,j*4);
        const color=y<=WATER?'#42829b99':'hsla(114,24%,'+(32+Math.round(y/3)%8*3)+'%,.48)';
        cells.set(id,c={i,j,color});
      }
      ctx.fillStyle=c.color;ctx.fillRect(i*4-2,j*4-2,4.1,4.1);
    }
  };
}

// North-up in the field, cab-up inside the train. Never mix the two spaces.
export function createRadar(canvas,squad){
  const ctx=canvas.getContext('2d');
  const elevation=elevationLayer(ctx);
  let next=0;
  return (now,world,combat,train)=>{
    if(now<next)return;
    next=now+125;
    const m=world.motion,field=m.body.mode==='field',p=field?m.location():m.body;
    const scale=field?2.65:12.5;
    ctx.setTransform(1,0,0,1,108,108);
    ctx.clearRect(-108,-108,216,216);
    const line=(x,z,r)=>{
      ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.stroke();
    };
    ctx.strokeStyle='#a7d8c944';ctx.lineWidth=2;
    line(0,0,48);line(0,0,89);
    ctx.beginPath();ctx.moveTo(-100,0);ctx.lineTo(100,0);ctx.moveTo(0,-95);ctx.lineTo(0,95);ctx.stroke();
    ctx.save();
    ctx.scale(scale,scale);ctx.translate(-p.x,-p.z);
    ctx.lineWidth=2/scale;ctx.strokeStyle='#edcd8baa';
    ctx.fillStyle='#cba87066';
    if(!field){
      ctx.strokeRect(-1.7,-9,3.4,18.6);
      for(const [l,r,f,b] of cabinObstacles)ctx.fillRect(l,f,r-l,b-f);
    }else if(combat.training)line(arena.x,arena.z,arena.radius);
    else{
      elevation(p);
      if(!train.stowed){
        ctx.save();ctx.translate(train.x,train.z);ctx.rotate(-train.yaw);
        ctx.strokeRect(-1.7,-9,3.4,18.6);ctx.restore();
      }
      if(combat.state?.center)line(combat.state.center.x,combat.state.center.z,2);
    }
    ctx.restore();
    function mark(q,color){
      if(!q)return;
      const dx=(q.x-p.x)*scale,dz=(q.z-p.z)*scale;
      if(Math.hypot(dx,dz)>98)return;
      ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(dx,dz,7,0,Math.PI*2);ctx.fill();
    }
    const other=world.companion,ally=combat.ally;
    const opponent=combat.active&&combat.state.mode!=='hunt';
    if(other&&other.outside===field&&!opponent)mark(other,'#6fffd6');
    if(combat.active)mark(combat.target?.pose,'#ff806a');
    else if(combat.target?.species)mark(combat.target.pose,'#ffca72');
    const text=other?(opponent?'对手':'旅伴')+(other.outside!==field?' · 异区':ally?'  '+ally.health+' HP':''):'';
    if(squad.textContent!==text)squad.textContent=text;
    ctx.fillStyle='#f5dfae';ctx.textAlign='center';ctx.font='bold 22px Georgia';
    ctx.fillText(field?'N':'前',0,-78);
    ctx.rotate(-p.yaw);
    ctx.fillStyle='#8ffffc33';
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-43,-69);ctx.lineTo(43,-69);ctx.fill();
    ctx.fillStyle='#ffdf93';ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(13,14);ctx.lineTo(0,9);ctx.lineTo(-13,14);ctx.fill();
  };
}

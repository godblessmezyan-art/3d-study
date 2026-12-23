import {clearance} from '../airspace.js';
import {createVehicleSimulation} from './simulation.js';
import {createSkyEvents,canVisit,reach} from './events.js';
import {fleet,offset,vehicleModels as models,distance,idle} from './flight.js';

// One instance per relay room (or local journey). The host supplies the accepted
// train snapshot and authenticated actor, never a client-provided launch point.
export function createAirRoom(reward=()=>{},fleetOrders=()=>null) {
  const heights=new Map();
  function floor(x,z) {
    const i=Math.round(x),j=Math.round(z),key=i+','+j;
    if(!heights.has(key)) {
      if(heights.size>4096)heights.clear();
      heights.set(key,clearance(i,j));
    }
    return heights.get(key);
  }
  let mooring;
  const sim=createVehicleSimulation(floor,()=>mooring),{ships,shipFor}=sim;
  const all=()=>[...ships.values()];
  const away=new Set(),last=new Map(),salvage=new Map();
  const travelers=()=>all().flatMap(s=>s.crew.map(c=>c.player));
  const sky=createSkyEvents(sim,floor,(key,orders)=>{
    if(!orders)return reward(key,travelers());
    reward(key,ships.get(sky.job.leader)?.crew.map(c=>c.player)||[],orders);
  });
  let invitation,duel,result,serial=0;
  function stopDuel(winner) {
    if(duel) {
      sim.duel(...duel.ids,false);
      result={winner,at:sim.now};
    }
    duel=invitation=null;
  }
  function deploy(player,model,train,slot) {
    if(!train||!fleet.includes(model)||shipFor(player)||salvage.get(player)>sim.now)return '暂时无法出航，请稍后再试';
    const owned=all().find(s=>s.owner===player);
    if(owned?.crew.length)return '请先与旅伴汇合';
    const id='ship-'+(++serial),side=slot?1:-1;
    const p=offset(train,train.yaw,0,side*19,7);
    p.y=Math.max(floor(p.x,p.z)+12,p.y);
    if(all().some(t=>t!==owned&&distance(p,t.position)<models[t.model].radius+models[model].radius))return '泊位被占用，请旅伴先移开';
    if(owned)sim.remove(owned.id);
    if(!sim.spawn(id,model,player,p,train.yaw))return '出航位置无效';
    mooring={x:train.x,y:train.y,z:train.z,yaw:train.yaw};
    sim.board(player,id,p);sim.assign(player,'captain');
    ships.get(id).pilot=player;
  }
  function transfer(player,from,t,train) {
    if(sky.job?.state==='active'&&sky.job.key==='fleet'&&sky.job.leader===t?.id)
      return '交战中的军舰暂停登舰';
    if(!t||!canVisit(t)||from===t||duel||t.crew.length>=models[t.model].capacity||
      (t.npc&&!from)||(!t.npc&&t.owner!==player&&!t.crew.length&&t.pilot!==player))return '无法登舰或客满';
    if(Math.abs(t.speed)>2||Math.abs(from?.speed||0)>2||
      (from?!reach(from,t):!train||distance(train,t.position)>38))return '请靠近并双方悬停';
    if(from) {
      sim.leave(player);
      if(!from.npc&&!from.crew.length){from.speed=0;from.controls=idle();from.docked=t.id;}
      if(from.pilot===player&&from.crew.length)from.pilot=from.crew[0].player;
    }
    sim.board(player,t.id,t.position);
    if(!t.npc) {
      t.docked=null;
      if(!t.crew.some(c=>c.player===t.pilot))t.pilot=player;
      if(t.pilot===player)sim.assign(player,'captain');
      else sim.assign(player,'gunner');
    }
    invitation=null;
  }
  function leave(player,permanent=false) {
    const s=shipFor(player);
    away.delete(player);last.delete(player);
    if(s) {
      if(duel)stopDuel(duel.ids.find(id=>id!==s.id));
      invitation=null;
      sim.leave(player);
      if(s.pilot===player&&s.crew.length)s.pilot=s.crew[0].player;
      if(s.owner===player&&s.crew.length)s.owner=s.pilot;
      if(!s.crew.length&&!s.npc) {
        if(!s.hull)salvage.set(player,sim.now+5000);
        sim.remove(s.id);
      }
    }
    if(permanent)salvage.delete(player);
    // A recalled player must not strand their vessel at an abandoned dock.
    for(const t of all())if(t.owner===player) {
      if(!t.crew.length)sim.remove(t.id);
      else t.owner=t.pilot;
    }
    if(!travelers().length) {
      sky.cancel();
      for(const t of all())sim.remove(t.id);
      result=null;
    }
  }
  function intent(player,m,train,slot=0) {
    const s=shipFor(player),a=m.action,t=ships.get(m.target);
    if(away.size)return '等待旅伴重连';
    if(a!=='input'&&a!=='fire') {
      if(last.get(player)>sim.now)return '请稍后再试';
      last.set(player,sim.now+70);
    }
    if(!s) {
      if(a==='deploy')return deploy(player,m.model,train,slot);
      if(a==='board')return transfer(player,null,t,train);
      return '请先登舰';
    }
    if(m.vehicleId!==s.id)return '已切换载具';
    const c=s.crew.find(o=>o.player===player),pilot=c.role==='captain',engineer=pilot||c.role==='engineer';
    if(a==='return') {
      if(duel)return '请先结束决斗';
      if(!s.hull&&sim.now-s.downAt<2500)return '紧急降落中';
      leave(player);return;
    }
    if(!s.hull)return '舰体已损毁，请撤回列车';
    if(a==='input'){sim.input(player,m);return;}
    if(a==='board')return transfer(player,s,t,train);
    if(a==='inspect')return sky.investigate(s,c)?undefined:'请步行靠近尾舱核心';
    if(s.npc)return '此处仅可步行、调查和转移';
    switch(a) {
      case 'role':
        if(duel||models[s.model].capacity===1||m.role==='captain'&&s.pilot!==player||!sim.assign(player,m.role))
          return '岗位不可用，请舰长交接或让出操作台';
        return;
      case 'handover': {
        const mate=s.crew.find(o=>o!==c);
        if(!mate||!pilot||duel)return '需要舰长和旅伴在舰上';
        sim.assign(player,'walk');
        // Swap positions as well as permissions, in one authoritative update.
        const {x,z}=mate;mate.x=c.x;mate.z=c.z;c.x=x;c.z=z;
        sim.assign(mate.player,'captain');
        s.pilot=mate.player;
        return;
      }
      case 'fire':
        if(!sim.fire(player,m.kind,m.target,m.element))return '检查锁定、射程、能源和炮手权限';
        return;
      case 'power':
        if(!sim.allocate(player,m.allocation))return '能源分配无效';
        return;
      case 'shield':
        if(!engineer)return '请先前往工程岗位';
        s.shieldOn=!s.shieldOn;return;
      case 'repair':
        if(!sim.repair(player,m.system))return '请检查损伤、冷却与能源';
        return;
      case 'scan':
        if(!['observer','captain'].includes(c.role)||s.scanUntil>sim.now||s.energy<5)return '雷达未就绪';
        s.energy-=5;s.scanUntil=sim.now+(pilot?8000:18000);return;
      case 'dock':
        if(!pilot||duel||s.docked)return '请舰长操作';
        if(!t||!canVisit(t)||s===t||!reach(s,t)||Math.abs(s.speed)>2||Math.abs(t.speed)>2)return '靠近停泊目标并悬停';
        s.docked=t.id;s.speed=0;s.controls=idle();return;
      case 'depart':
        if(!pilot)return '请舰长操作';
        s.docked=null;return;
      case 'invite':
        if(!pilot||!t?.hull||t===s||t.npc||!t.crew.some(o=>o.role==='captain')||
          duel||sky.job?.state==='active'||s.docked||t.docked||distance(s.position,t.position)>350)return '双方舰长需在射程内，且已离港、结束任务';
        invitation={from:s.id,to:t.id,until:sim.now+20000};return;
      case 'accept':
        if(!pilot||invitation?.to!==s.id||invitation.until<=sim.now||!ships.get(invitation.from)?.hull||
          !ships.get(invitation.from).crew.some(o=>o.role==='captain')||s.docked||ships.get(invitation.from).docked)return '邀请已失效';
        duel={ids:[invitation.from,s.id],end:sim.now+180000};
        sim.duel(...duel.ids,true);invitation=result=null;return;
      case 'peace':
        if(!pilot)return '请舰长操作';
        stopDuel();return;
      case 'mission': {
        const orders=m.key==='fleet'?fleetOrders(player,s.position):null;
        if(m.key==='fleet'&&(!orders||!s.crew.every(c=>fleetOrders(c.player,s.position)?.nation===orders.nation)))
          return '请全舰成员先为同一国应征，再到前线 420 米内接取，每场战争限一次';
        if(!pilot||duel||s.docked||!sky.start(s,m.key,orders))return '请先离港并结束当前任务或决斗';
        invitation=null;return;
      }
      case 'cancel':
        if(s.id!==sky.job?.leader||!pilot)return '请发起任务的舰长操作';
        sky.cancel();return;
      default:return '未知舰队操作';
    }
  }
  function advance(ms,hour) {
    if(away.size)return;
    sim.advance(Math.min(1000,ms));
    if(!ships.size)return;
    if(invitation?.until<=sim.now)invitation=null;
    if(duel&&duel.end<=sim.now)stopDuel();
    if(duel&&duel.ids.some(id=>!ships.get(id)?.hull))stopDuel(duel.ids.find(id=>ships.get(id)?.hull));
    for(const s of ships.values())if(s.docked) {
      const t=ships.get(s.docked);
      if(!t||!reach(s,t))s.docked=null;
      else if(t.npc&&(!s.hit||sim.now-s.hit.at>4000)) {
        s.hull=Math.min(models[s.model].hull,s.hull+ms*.02);
        s.energy=Math.min(100,s.energy+ms*.04);
      }
    }
    sky.advance(hour,!!duel);
  }
  function snapshot() {
    const frame=sim.snapshot();
    for(const s of frame.ships) {
      for(const k of ['controls','home','lastInput','aura','destination'])delete s[k];
    }
    return Object.assign(frame,structuredClone({...sky.state(),paused:!!away.size,invitation,duel,result}));
  }
  return {intent,advance,snapshot,leave,shipFor,
    get active(){return !!ships.size;},
    ceaseFire(player){
      if(sky.job?.key==='fleet'&&(!player||shipFor(player)?.id===sky.job.leader))sky.cancel();
    },
    offline(player){if(shipFor(player))away.add(player);},
    resume(player){away.delete(player);}};
}

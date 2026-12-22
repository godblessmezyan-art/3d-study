// Only plan around an actual obstruction. A short 8-connected A* search
// is spread across frames, then the steering pass rechecks each movement.
const neighbours=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const cell=1.25;

export function detour(body,goal,stepAllowed,now) {
  const p=body.peer.state;
  let plan=body.path;
  if(plan&&(distance(plan.goal,goal)>3||now>plan.until))plan=body.path=null;
  if(!plan) {
    const root={i:0,j:0,x:p.x,z:p.z,y:p.y,cost:0,score:0};
    body.path=plan={root,goal:{x:goal.x,z:goal.z},open:[root],costs:new Map([['0,0',0]]),until:now+4000};
  }
  const {root,open,costs}=plan;
  for(let n=0;n<2&&!plan.route&&open.length&&costs.size<112;n++) {
    open.sort((a,b)=>b.score-a.score);
    const node=open.pop();
    if(node.cost>costs.get(node.i+','+node.j))continue;
    if(distance(node,goal)<cell || distance(node,root)>7) {
      plan.route=[];
      for(let at=node;at.parent;at=at.parent)plan.route.unshift(at);
      break;
    }
    for(const [dx,dz] of neighbours) {
      const i=node.i+dx,j=node.j+dz,key=i+','+j;
      const cost=node.cost+cell*Math.hypot(dx,dz);
      if((costs.get(key)??Infinity)<=cost)continue;
      const next=stepAllowed(node,root.x+i*cell,root.z+j*cell);
      if(!next)continue;
      costs.set(key,cost);
      open.push({...next,i,j,cost,score:cost+distance(next,goal),parent:node});
    }
  }
  if(!plan.route) {
    if(!open.length||costs.size>=112)body.path=null;
    return null;
  }
  while(plan.route.length&&distance(p,plan.route[0])<.14)plan.route.shift();
  if(plan.route.length)return plan.route[0];
  body.path=null;
  return goal;
}

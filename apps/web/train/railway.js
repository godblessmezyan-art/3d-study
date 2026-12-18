// Pure shared centerlines, used identically by the worker, track mesh and driver.
// Every segment starts and ends on a shared tangent. The two paths separate
// smoothly, then converge before the following turnout.
export const SECTION = 1550;
export const FIRST = 145;
export const SPLIT = 1260;
export const routes = ['湖岸线','山林线'];
export function sector(s) { return Math.floor((s-FIRST)/SECTION); }
export function entry(i) { return FIRST + i*SECTION; }

function hash(i) {
  let n = Math.imul(i ^ 417, 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function center(s) {
  const t = s / 600, i = Math.floor(t), f = t-i;
  const a = hash(i), b = hash(i+1);
  return 99*(a - hash(0) + (b-a)*f*f*(3-2*f)) + 19*(1-Math.cos(s/203));
}
export function railXs(z) {
  const s = -z, i = sector(s), d = s-entry(i), x = center(s);
  if (d >= SPLIT || d <= 0) return [x];
  const w = (68+hash(i+1709)*38)*Math.sin(d*Math.PI/SPLIT)**2;
  return [x-w, x+w];
}
export function railPoint(s, branch) {
  const xs = railXs(-s);
  return xs[branch] ?? xs[0];
}
export function createDrive() {
  const train = { s:0, x:0, z:0, yaw:0, speed:0, target:0, choice:0, track:0, distance:0, direction:1 };
  function choose(choice) {
    train.choice = choice;
  }
  function setSpeed(kmh) {
    train.target = Math.max(0,Math.min(train.direction>0 ? 144 : 48,kmh)) / 3.6;
  }
  function reverse() {
    if (train.speed || train.target) return false;
    train.direction *= -1;
    return true;
  }
  function nextSwitch() {
    const i = sector(train.s);
    if (train.direction>0) return entry(i+1)-train.s;
    const merge = entry(i)+SPLIT;
    return train.s - (train.s>merge ? merge : merge-SECTION);
  }
  function update(dt) {
    const t = train;
    const prev = t.speed;
    t.speed += Math.max(-dt*(t.target === 0 ? 4.8 : 3), Math.min(dt*2.15,t.target-t.speed));
    const advance = (prev+t.speed)*.5*dt;
    const s0 = t.s;
    const upcoming = nextSwitch();
    t.s += t.direction * advance * Math.cos(t.yaw);
    if (Math.abs(t.s-s0)>=upcoming) t.track = t.choice;
    t.distance += advance;
    t.z = -t.s;
    t.x = railPoint(t.s,t.track);
    t.yaw = -Math.atan((railPoint(t.s+6,t.track)-railPoint(t.s-6,t.track))/12);
  }
  return {train, choose, setSpeed, reverse, nextSwitch, update};
}

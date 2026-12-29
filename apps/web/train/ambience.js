import { Quaternion, Vector3 } from 'three';
import {abbey,insideFrost} from './frost/plan.js';
import {drops,stream} from './mere/plan.js';

// Keep Web Audio's listener at the origin. Transform each emitter to the
// listener frame so that moving the world origin introduces no audio jump.
function engine() {
  const ctx = new AudioContext();
  const master=ctx.createGain(),mix=ctx.createGain();
  master.gain.value=0;
  mix.connect(master);
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  const noise = ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i=0; i<samples.length; ++i) samples[i] = 2*Math.random()-1;

  const emitters = [];
  function emitter(x,y,z,near) {
    const node = ctx.createPanner();
    node.panningModel = 'HRTF';
    node.distanceModel = 'inverse';
    node.refDistance = near;
    node.rolloffFactor = 1.1;
    node.connect(mix);
    emitters.push({node, local:new Vector3(x,y,z)});
    return node;
  }
  const front = emitter(0,.43,-6.8,5);
  const rear = emitter(0,.43,6.8,5);
  const roof = emitter(0,3.55,-9.4,7);

  function voice(target, volume, type, frequency, q=0.7) {
    const gain = ctx.createGain();
    gain.gain.value = volume;
    gain.connect(target);
    let source, pitch;
    if (type === 'sine' || type === 'triangle') {
      source = ctx.createOscillator();
      source.type = type;
      pitch = source.frequency;
      source.connect(gain);
    } else {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      pitch = filter.frequency;
      source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      source.connect(filter).connect(gain);
    }
    pitch.value = frequency;
    return {source,pitch,amp:gain.gain};
  }
  function sustain(target,type,frequency) {
    const v = voice(target,0,type,frequency);
    v.source.start(0, v.source.buffer ? Math.random()*3 : undefined);
    return v;
  }
  function pulse(target,type,hz,endHz,peak,start,attack,duration,q) {
    const {source,pitch,amp} = voice(target,0,type,hz,q);
    amp.setValueAtTime(0,start);
    amp.linearRampToValueAtTime(peak,start+attack);
    amp.exponentialRampToValueAtTime(.00001,start+duration);
    pitch.setValueAtTime(hz,start);
    pitch.exponentialRampToValueAtTime(endHz,start+duration*.64);
    source.start(start,source.buffer ? Math.random()*3 : undefined);
    source.stop(start+duration+.01);
  }

  const breath=sustain(master,'bandpass',610);
  const calls=Array.from({length:4},()=>emitter(0,0,0,5));
  let callIndex=0;
  const companion=emitter(0,1.2,0,1.2);
  const effects={bedDoor:emitter(0,2,4.045,1.6),cabDoor:emitter(0,2,-6.074,1.6),
    lamp:emitter(-1.18,2.3,6,2)};
  function effect(id,value) {
    const now=ctx.currentTime;
    const source=effects[id]||mix;
    if(id==='spell'){
      const node=calls[callIndex++%calls.length];
      node.setPosition(value.x,value.y,value.z);
      const [type,hz,end,peak,tail]=({
        fire:['lowpass',1900,90,.55,.64],ice:['sine',1770,990,.071,1.1],
        storm:['bandpass',4200,220,.64,.29],wind:['bandpass',440,1900,.17,.94],
        light:['sine',528,792,.09,1.3],dark:['triangle',164,55,.18,.93]
      })[value.element];
      pulse(node,type,hz,end,peak,now,.027,tail);
      pulse(node,'sine',end*.52,end*.76,.046,now+.065,.025,.54);
      if(value.element==='storm')pulse(node,'highpass',6200,940,.16,now+.12,.006,.24);
    } else if(id==='wild') {
      const node=calls[callIndex++%calls.length],hz=value.hz;
      node.setPosition(value.x,value.y,value.z);
      if(value.kind==='hit')pulse(node,'lowpass',780,91,.64,now,.002,.27);
      else {
        const strike=value.kind==='attack',length=strike?.49:1.24;
        pulse(node,'bandpass',hz*4,hz*1.2,strike?.65:.24,now,.055,length);
        pulse(node,'triangle',hz,hz*(strike?.39:1.45),.11,now,.12,length);
        pulse(node,'sine',hz*1.51,hz*.89,.065,now+.07,.19,length);
      }
    } else if(id==='combat') {
      const target=value.self?mix:companion;
      if(value.kind==='confirmed'){
        pulse(mix,'highpass',3800,1950,.09,now,.001,.052);
        pulse(mix,'sine',1440,940,.048,now+.008,.003,.088);
      }else if(value.kind==='rifle'){
        pulse(target,'lowpass',1950,74,.54,now,.002,.19);
        pulse(target,'highpass',5200,940,.23,now,.001,.075);
        pulse(target,'sine',160,41,.17,now,.002,.14);
        pulse(target,'triangle',1620,770,.035,now+.021,.004,.29);
      }else if(value.kind==='reload'){
        for(const delay of [.16,.81,1.17]){
          pulse(target,'highpass',2500,850,.12,now+delay,.003,.085);
          pulse(target,'lowpass',960,195,.21,now+delay,.002,.105);
        }
      }else if(value.kind==='arrow'){
        const release=now+value.delay;
        pulse(target,'triangle',285,118,.072,release,.003,.19);
        pulse(target,'bandpass',3200,680,.18,release,.008,.23);
      }else if(value.kind==='heavy'||value.kind==='tech'){
        pulse(target,'bandpass',280,1750,.22,now,.16,.43);
        pulse(target,'lowpass',330,62,.36,now+value.delay,.01,.26);
      } else if(value.kind==='swing'||value.kind==='miss')pulse(target,'bandpass',440,2100,.16,now,.08,.27);
      else {
        pulse(target,'lowpass',630,86,.42,now,.005,.21);
        for(const hz of [940,1517,2450])pulse(target,'sine',hz,hz*.87,value.kind==='guard'?.042:.017,now,.004,.38);
      }
    } else if(id==='bedDoor'||id==='cabDoor'||id==='entrance') {
      pulse(source,'bandpass',275,510,.18,now,.11,.58);
      pulse(source,'sine',value?227:165,86,.049,now+.44,.009,.14);
    } else if(id==='curtains') {
      pulse(source,'highpass',2300,650,.026,now,.15,.8);
    } else if(id==='wake'||id==='call') {
      for(const [i,hz] of [493.88,659.25].entries())pulse(master,'sine',hz,hz,.024,now+i*.22,.05,1.1);
    } else if(id==='lamp') {
      pulse(source,'triangle',value?1160:830,301,.047,now,.006,.11);
    } else {
      pulse(source,'bandpass',740,240,.16,now,.085,.62);
      pulse(source,'sine',132,74,.017,now+.1,.041,.31);
    }
  }
  const rolling = sustain(rear,'lowpass',260);
  const motor = sustain(front,'sine',49);
  const gears = sustain(front,'triangle',107);
  const drive=sustain(mix,'triangle',65);
  const hiss = sustain(front,'bandpass',900);
  const breeze = [-.75,.75].map(pan => {
    const node = ctx.createStereoPanner();
    node.pan.value = pan;
    node.connect(mix);
    return sustain(node,'lowpass',440);
  });
  const woods = ctx.createPanner();
  woods.panningModel = 'equalpower';
  woods.refDistance = 8;
  woods.connect(mix);
  const song = new Vector3(10,6,-9);
  const pos = new Vector3(), eye = new Vector3(), inverse = new Quaternion();
  let prev = -1, distance = 0, footstep = 0, chirp = 0, lastHorn = -5, lastLanding=0,heel=false;
  let hornGain = .6;

  function horn() {
    const now = ctx.currentTime;
    if (now-lastHorn < 1.25) return false;
    lastHorn = now;
    // A small three-chime air horn and a diffuse, delayed valley reflection.
    for (const hz of [246.94,311.13,369.99]) {
      const {source,amp,pitch} = voice(roof,0,'triangle',hz*.95);
      amp.setValueAtTime(0,now);
      amp.linearRampToValueAtTime(.048*hornGain,now+.058);
      amp.linearRampToValueAtTime(.041*hornGain,now+.49);
      amp.exponentialRampToValueAtTime(.00001,now+.96);
      pitch.setTargetAtTime(hz,now,.032);
      pitch.setTargetAtTime(hz*.953,now+.49,.093);
      source.start(now);
      source.stop(now+1);
      pulse(roof,'sine',hz*.995,hz*.98,.012*hornGain,now+.31,.22,1.65);
    }
    return true;
  }

  const belfry=ctx.createPanner();
  belfry.panningModel='equalpower';
  belfry.refDistance=34;
  belfry.connect(mix);
  let lastBell=-30;
  const rain=sustain(mix,'highpass',1900);
  const falls=ctx.createPanner();
  falls.panningModel='equalpower';
  falls.refDistance=24;
  falls.connect(mix);
  const rumble=sustain(falls,'lowpass',585),spray=sustain(falls,'bandpass',2550);
  const source=stream(drops[1]);
  let lastThunder=-5;
  let peerStep=0,nearby=[];
  // During a sortie the existing train motor and gears follow the nearest
  // vessel. Keep coordinates in the same listener frame as spell effects.
  function update(camera,trainGroup,train,outside,night,body,precipitation=0,thunder=false,world,quiet=0,peer) {
    const now = ctx.currentTime;
    const dt = prev < 0 ? 0 : Math.min(.25,now-prev);
    prev = now;
    const smooth = (param,value,fade=.09) => param.setTargetAtTime(value,now,fade);
    smooth(mix.gain,1-.96*quiet,.18);
    smooth(breath.amp,(.005+.029*quiet+.024*Number(body.running))*(.5+.5*Math.sin(now*(body.running?3.6:1.52))),.15);
    smooth(breath.pitch,510+105*Math.cos(now*1.52));
    smooth(rain.amp,(outside?.054:.023)*precipitation,.25);
    if(thunder && now-lastThunder>3){
      lastThunder=now;
      pulse(woods,'lowpass',223,52,1.15,now+.54,.093,3.1);
      pulse(mix,'lowpass',115,31,.65,now+.92,.21,4);
    }
    camera.getWorldPosition(eye);
    camera.getWorldQuaternion(inverse).invert();
    trainGroup.updateWorldMatrix(true,false);
    function place(node) {
      pos.applyQuaternion(inverse);
      if (node.positionX) {
        smooth(node.positionX,pos.x,.025);
        smooth(node.positionY,pos.y,.025);
        smooth(node.positionZ,pos.z,.025);
      } else node.setPosition(pos.x,pos.y,pos.z);
    }
    for (const {local,node} of emitters) {
      if(calls.includes(node))continue;
      pos.copy(local).applyMatrix4(trainGroup.matrixWorld).sub(eye);
      place(node);
    }
    if(nearby.length) {
      const {listener}=nearby[0];
      front.setPosition(listener.x,listener.y,listener.z);
      rear.setPosition(listener.x,listener.y,listener.z);
    }
    pos.copy(song);
    place(woods);
    if(world){
      pos.set(drops[1]-world.x,source.y-world.y,source.z-world.z);
      const gain=Math.max(0,1-pos.length()/245)*(outside?1:.25);
      smooth(rumble.amp,.31*gain,.24);
      smooth(spray.amp,.105*gain,.24);
      if(gain>0) place(falls);
    }

    const pass=world && insideFrost(world.x,world.z);
    if(world){
      pos.set(abbey.x-world.x,abbey.y+21-world.y,abbey.z-world.z);
      const near=Math.max(0,1-pos.length()/185);
      if(near){
        place(belfry);
        if(now-lastBell>34){
          lastBell=now;
          for(const [i,hz] of [196,392,478,588,821].entries()){
            const gain=near*(outside?.043:.012)/(1+i);
            pulse(belfry,'sine',hz,hz*.998,gain,now,.026,5.1);
            pulse(belfry,'sine',hz*1.5,hz*1.495,gain*.62,now+1.65,.032,4.6);
          }
        }
      }
    }
    const v = nearby[0]?.speed??Math.abs(train.speed);
    const load = Math.min(v/80,1);
    const effort = Math.min(1,train.power+Math.abs(train.climb)/60);
    const moving = Math.min(v/2,1);
    hornGain = outside ? 1 : .6;
    smooth(motor.pitch, (nearby[0]?.hz??46) + 30*load + 11*effort);
    smooth(motor.amp,train.stowed&&!nearby.length?0:.007 + .012*load + .017*effort);
    smooth(gears.pitch, 105 + 140*load);
    smooth(gears.amp,.005*moving + .008*effort);
    smooth(rolling.pitch, 164 + 160*load);
    smooth(rolling.amp,(.20*moving+.33*load)*(outside?1:.77));
    smooth(hiss.pitch,520 + 840*load + 620*train.brake);
    smooth(hiss.amp,(.02*moving+.075*load+.23*train.brake)*(outside?1:.42));
    for (const [i,wind] of breeze.entries()) {
      const gust = .5+.29*Math.sin(.43*now+2*i)+.21*Math.sin(now*.78-i);
      smooth(wind.pitch,(outside?420:235)+gust*(pass?580:330),.25);
      smooth(wind.amp,(outside?.09:.023)*(.5+gust)+.051*load,.25);
    }

    // Paired harmonic chimes follow the engine's changing load.
    distance += dt;
    if(distance>9 && moving>.2) {
      distance=0;
      for (const [i,hz] of [329.63,493.88,659.25].entries()) {
        pulse(i===1 ? rear : front,'sine',hz,hz*.997,.008*load,now+i*.38,.16,2.8);
      }
    }
    if(peer && peer.outside && world) {
      pos.set(peer.x-world.x,peer.y-world.y,peer.z-world.z);
      place(companion);
    }
    if(peer && !peer.outside) {
      pos.set(peer.x,1.2,peer.z).applyMatrix4(trainGroup.matrixWorld).sub(eye);
      place(companion);
      if(peer.grounded && peer.speed>.12 && now>=peerStep) {
        peerStep=now+(peer.running?.27:.43);
        pulse(companion,'lowpass',570,170,.14,now,.018,.22);
      }
    }
    smooth(drive.pitch,65+body.speed*3.2);
    smooth(drive.amp,body.mount==='bike'?.008+body.speed*.00049:0);
    if(body.landing&&body.landing!==lastLanding){
      lastLanding=body.landing;
      if(!body.mount&&body.firstPerson&&body.grounded){
        pulse(mix,'lowpass',outside?1250:710,94,.36*body.impact,now,.009,.21);
        pulse(mix,'sine',109,41,.065*body.impact,now,.008,.19);
        footstep=now+.16;
      }
    }
    if(body.mount==='mech' && body.walking && body.grounded && now>=footstep) {
      footstep=now+.32;
      pulse(mix,'lowpass',560,73,.29,now,.012,.29);
      pulse(mix,'sine',86,44,.046,now,.016,.27);
    } else if (!body.mount && body.walking && body.grounded && now >= footstep) {
      heel=!heel;
      const strength=Math.min(1,body.speed/3.2)*(body.crouched?.45:1)*(heel?1:.88);
      footstep = now + (body.running?.26:body.crouched?.54:.40);
      pulse(mix,'lowpass',(outside?1400:515)*(heel?1:.91),204,.17*strength,now,.02,.22);
      pulse(mix,'sine',heel?114:105,66,.014*strength,now,.012,.21);
    }
    if (!pass && now >= chirp) {
      chirp = now + 3 + Math.random()*8;
      const side = Math.random()*Math.PI*2;
      song.set(14*Math.sin(side),5,14*Math.cos(side));
      const gain = (outside?.021:.004) * (1-.75*moving);
      const pitch = 1850+Math.random()*550;
      const cricket = night>.6;
      for (let i=0; i<(cricket?6:3); ++i) {
        const hz = cricket?3400:pitch*(i===1?1.31:1);
        pulse(woods,'sine',hz,cricket?3520:hz*(i===2?.77:1.43),
          gain*(cricket?.19:.85),now+i*(cricket?.095:.168),.018,cricket?.092:.24);
      }
    }
  }
  return { ctx, mix:master, update, horn, effect,turbines(list){nearby=list;} };
}

export function createAmbience() {
  let audio, enabled = false, pause;
  async function sync() {
    if (!audio) return;
    clearTimeout(pause);
    const {ctx,mix} = audio;
    const play = enabled && !document.hidden;
    mix.gain.setTargetAtTime(+play,ctx.currentTime,.035);
    if (play) await ctx.resume();
    else pause = setTimeout(() => { void ctx.suspend(); },160);
  }
  document.addEventListener('visibilitychange', sync);
  async function toggle() {
    audio ??= engine();
    enabled = !enabled;
    try { await sync(); }
    catch (error) { enabled = false; throw error; }
    return enabled;
  }
  function dispose() {
    document.removeEventListener('visibilitychange',sync);
    clearTimeout(pause);
    enabled = false;
    if (audio) void audio.ctx.close();
    audio = null;
  }
  return {
    toggle, dispose,turbines(list){audio?.turbines(list);},
    effect(id,value){if(enabled && !document.hidden)audio.effect(id,value);},
    update(...args) { if (enabled && !document.hidden) audio.update(...args); },
    horn() { return enabled && audio.horn(); },
  };
}


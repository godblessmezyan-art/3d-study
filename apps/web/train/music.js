// The recording is optional. Clean checkouts can play all three instrumentals.
const snow=import.meta.glob('./assets/snow.mp3',{eager:true,query:'?url',import:'default'})['./assets/snow.mp3'];
const tracks=[
  ...(snow?[{id:'snow',name:'发如雪',artist:'宝藏旋律考古家',url:snow}]:[]),
  {id:'stars',name:'星轨慢歌',artist:'电钢琴 · 慢板',bpm:76,root:48,bass:[0,-3,-5,-7,-8,-5,-10,-5],
    tune:[16,19,24,23,19,16,14,12,14,16,19,16,14,12,11,7]},
  {id:'cloud',name:'云海爵士',artist:'颤音琴 · 摇摆',bpm:94,root:51,bass:[0,-5,-3,-8,-7,-5,-10,-5],
    tune:[12,15,16,19,22,19,16,15,14,17,21,24,22,17,14,10]},
  {id:'moon',name:'月下留声',artist:'八音盒 · 夜曲',bpm:68,root:55,bass:[0,-5,-8,-3,-5,-7,-10,-5],
    tune:[16,12,7,4,2,7,11,14,16,14,12,7,9,7,4,2]},
];

// Render the notes once, off the live audio clock. A looping buffer keeps time
// through slow graphics frames and allows exact pause, seek and late joining.
async function instrumental(track) {
  const beat=60/track.bpm, rate=24000;
  const ctx=new OfflineAudioContext(1,Math.round(32*beat*rate),rate);
  function note(key,start,length,volume,bright=false) {
    const at=start*beat, end=at+length*beat;
    const amp=ctx.createGain();
    amp.gain.setValueAtTime(0,at);
    amp.gain.linearRampToValueAtTime(volume,at+.016);
    amp.gain.exponentialRampToValueAtTime(.00001,end);
    amp.connect(ctx.destination);
    const tone=ctx.createOscillator();
    tone.frequency.value=440*2**((key-69)/12);
    tone.type=bright?'triangle':'sine';
    tone.connect(amp);
    tone.start(at);
    tone.stop(end);
  }
  const jazz=track.id==='cloud', moon=track.id==='moon';
  track.bass.forEach((chord,bar)=>{
    const root=track.root+chord, time=bar*4;
    const third=chord===-3 || chord===-7 || chord===-10 ? 3 : 4;
    note(root-12,time,3.8,.22);
    note(root-5,time+2,1.85,.12);
    for(const n of [third,7,jazz?10:12]) {
      note(root+n,time+(jazz?.65:.03),3.2,.064);
      if (jazz) note(root+n,time+2.65,1.3,.05);
    }
    const rhythm=jazz?[0,.66,1.66,2,3.66]:moon?[0,1.5,2.5]:[0,.5,1.5,2,3];
    rhythm.forEach((offset,i)=>{
      const pitch=track.root+track.tune[(bar*2+i)%track.tune.length];
      note(pitch,time+offset,Math.min(4-offset,1.52),.155,!moon);
      note(pitch+(moon?19:12),time+offset,Math.min(4-offset,.72),moon?.054:.022);
    });
  });
  return ctx.startRendering();
}

async function loadTrack(ctx,track) {
  if (!track.url) return instrumental(track);
  const response=await fetch(track.url);
  if (!response.ok) throw new Error('Recording unavailable');
  return ctx.decodeAudioData(await response.arrayBuffer());
}

const clock=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const $=id=>document.getElementById(id);

export function createMusic({send,notice,releaseInput,volume,saveVolume}) {
  const panel=$('music-panel'), seek=$('music-seek'), volumeControl=$('music-volume');
  const cache=new Map();
  let ctx,output,pan,analyser,levels,source,sourceStart;
  let track=tracks[0],playing=false,position=0,anchor=0,revision=0;
  let loading=false,failed=false,shared=false,dragging=false;
  const duration=()=>track.buffer?.duration||(track.bpm?32*60/track.bpm:0);
  function elapsed() {
    const seconds=position+(playing?(performance.now()-anchor)/1000:0);
    return duration()?seconds%duration():seconds;
  }
  const snapshot=()=>({track:track.id,playing,position:elapsed()});
  function timeline() {
    const now=elapsed();
    if (!dragging) seek.value=String(duration()?now:0);
    $('music-time').textContent=duration()?clock(dragging?+seek.value:now)+' / '+clock(duration()):'–:–– / –:––';
  }
  function render() {
    const locked=playing && !source && !loading;
    $('music-track').textContent=track.name;
    $('music-artist').textContent=track.artist;
    $('music-state').textContent=failed?'加载失败':loading?'载入中':locked?'等待加入':playing?(shared?'双人合听':'播放中'):'已暂停';
    $('music-toggle').textContent=failed?'重试':locked?'加入合听':playing?'暂停':'播放';
    $('music').classList.toggle('lit',playing);
    $('music').title=playing?'正在播放 · '+track.name:'车厢音箱';
    panel.classList.toggle('playing',!!source);
    seek.disabled=!duration();
    seek.max=String(duration()||1);
    for (const [i,b] of [...$('music-tracks').children].entries()) {
      b.setAttribute('aria-pressed',String(tracks[i]===track));
    }
    timeline();
  }
  function stop() {
    if (!source) return;
    source.stop();
    source.disconnect();
    source=null;
  }
  async function sync(gesture=false) {
    const current=++revision;
    stop();
    failed=loading=false;
    if (!playing || document.hidden || (!ctx && !gesture)) {
      if (ctx?.state==='running') void ctx.suspend();
      render();
      return;
    }
    const item=track;
    try {
      if (!ctx) {
        ctx=new AudioContext();
        output=ctx.createGain();
        pan=ctx.createStereoPanner();
        analyser=ctx.createAnalyser();
        analyser.fftSize=128;
        levels=new Uint8Array(analyser.frequencyBinCount);
        analyser.connect(output).connect(pan).connect(ctx.destination);
      }
      if (!gesture && ctx.state!=='running' && !item.buffer && !navigator.userActivation?.hasBeenActive) {
        render();
        return;
      }
      loading=true;
      render();
      const resume=ctx.resume();
      if (!cache.has(item)) cache.set(item,loadTrack(ctx,item));
      const [buffer]=await Promise.all([cache.get(item),resume]);
      item.buffer=buffer;
      if (revision!==current) return;
      source=ctx.createBufferSource();
      source.buffer=buffer;
      source.loop=true;
      source.connect(analyser);
      output.gain.value=volume*.68;
      const offset=elapsed();
      sourceStart=ctx.currentTime-offset;
      source.start(0,offset);
      loading=false;
    } catch {
      if (revision!==current) return;
      cache.delete(item);
      stop();
      loading=false;
      failed=true;
      notice('无法播放《'+item.name+'》，可以重试或选择其他曲目');
    }
    render();
  }
  function local(item,on,seconds) {
    track=item;
    playing=on;
    position=seconds;
    anchor=performance.now();
    void sync(true);
    send(snapshot());
  }
  function receive(music,self=false,correction=false) {
    const item=tracks.find(t=>t.id===music.track);
    if (!item) {
      if (!correction) {
        playing=false;
        void sync();
        notice('本机缺少这首录音，请选择其他曲目');
      }
      return;
    }
    if (correction && (item!==track || !playing || failed)) return;
    if ((self || correction) && item===track && playing===music.playing) {
      const actual=source?ctx.currentTime-sourceStart:elapsed();
      const delta=Math.abs(actual-music.position);
      const length=duration();
      // The server keeps an unbounded clock. Compare across the loop boundary.
      if ((length?Math.min(delta%length,length-delta%length):delta)<.4) return;
    }
    track=item;
    position=music.position;
    anchor=performance.now();
    playing=music.playing;
    if (!self && !correction && playing) notice('旅伴点播了《'+item.name+'》'+(ctx?'':'，打开音箱加入合听'));
    void sync();
  }
  tracks.forEach((item,index)=>{
    const button=document.createElement('button');
    button.innerHTML='<span>'+String(index+1).padStart(2,'0')+'</span>'+item.name+'<small>'+item.artist+'</small>';
    button.onclick=()=>local(item,true,0);
    $('music-tracks').append(button);
  });
  $('music-toggle').onclick=()=>{
    if (playing && !source && !loading) return void sync(true);
    local(track,!playing,elapsed());
  };
  for (const [id,step] of [['music-prev',-1],['music-next',1]]) {
    $(id).onclick=()=>local(tracks[(tracks.indexOf(track)+step+tracks.length)%tracks.length],true,0);
  }
  seek.oninput=()=>{dragging=true;timeline();};
  seek.onchange=()=>{dragging=false;local(track,playing,+seek.value);};
  seek.onpointercancel=()=>{dragging=false;};
  volumeControl.value=String(volume);
  volumeControl.oninput=()=>{
    volume=+volumeControl.value;
    saveVolume(volume);
    if (output) output.gain.setTargetAtTime(volume*.68,ctx.currentTime,.03);
  };
  function open() {
    releaseInput();
    render();
    panel.showModal();
  }
  $('music').onclick=open;
  const visibility=()=>{void sync();};
  document.addEventListener('visibilitychange',visibility);
  const timer=setInterval(()=>{if(panel.open && playing) timeline();},250);
  render();
  return {
    open,receive,snapshot,
    setShared(value){shared=value;render();},
    update(eye,outside,reduced,quiet=0) {
      if (!source) return playing?.35:0;
      const dx=-1.126-eye.x, dz=-5.724-eye.z;
      const distance=Math.hypot(dx,dz);
      const attenuation=outside?.18:Math.max(.48,1-distance*.052);
      output.gain.setTargetAtTime(volume*.68*attenuation*(1-.95*quiet),ctx.currentTime,.075);
      pan.pan.setTargetAtTime(.42*(dx*Math.cos(eye.yaw)-dz*Math.sin(eye.yaw))/Math.max(.5,distance),ctx.currentTime,.08);
      if (reduced) return .5;
      analyser.getByteFrequencyData(levels);
      return .08+.92*Math.max(levels[1],levels[2],levels[3])/255;
    },
    dispose() {
      ++revision;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',visibility);
      stop();
      if(ctx) void ctx.close();
      cache.clear();
    },
  };
}

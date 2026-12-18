// A quiet rolling carriage. No external audio and no playback before a gesture.
let audio, active = false;
function createAmbience() {
  const ctx = new AudioContext();
  const buffer = ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i=0; i<samples.length; i++) {
    const beat = i / ctx.sampleRate % 1.2;
    const joint = t => t > 0 ? Math.exp(-t*23) : 0;
    samples[i] = (Math.random()-.5) * (.38 + joint(beat) + joint(beat-.177)*.76);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 390;
  const volume = ctx.createGain();
  volume.gain.value = .44;
  noise.connect(filter).connect(volume).connect(ctx.destination);
  noise.start();
  return ctx;
}
document.addEventListener('visibilitychange', () => {
  if (audio && active) void (document.hidden ? audio.suspend() : audio.resume());
});
export async function toggleSound() {
  audio ??= createAmbience();
  if (active) await audio.suspend();
  else await audio.resume();
  active = !active;
  return active;
}

// Derby Senja — synthesised sound, WebAudio only, no audio files.
// One job: every sound the game makes, built from oscillators and filtered
// noise at run time. The context starts on the first user gesture; in a
// headless screenshot run nothing is ever created.

export function createAudio() {
  const audio = { ctx: null, muted: false, crowdGain: null, crowdSrc: null };

  audio.ensure = () => {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return true;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audio.ctx = new Ctx();
      // A looping crowd bed: brown-ish noise through a low-pass, kept quiet
      // until a goal or a save turns it up.
      const len = audio.ctx.sampleRate * 2;
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      const src = audio.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      audio.crowdGain = audio.ctx.createGain();
      audio.crowdGain.gain.value = 0.0;
      src.connect(filter).connect(audio.crowdGain).connect(audio.ctx.destination);
      src.start();
      audio.crowdSrc = src;
      return true;
    } catch {
      return false;
    }
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(audio.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const len = Math.floor(audio.ctx.sampleRate * dur);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(gain).connect(audio.ctx.destination);
    src.start(t0);
  }

  audio.kick = () => tone(150, 0.12, 'sine', 0.5, 55); // boot meets ball
  audio.save = () => { noiseBurst(0.18, 0.4, 900); tone(110, 0.15, 'sine', 0.4, 60); };
  audio.steal = () => noiseBurst(0.08, 0.18, 1400);
  audio.whistle = (blasts) => {
    if (!audio.ctx || audio.muted) return;
    for (let i = 0; i < blasts; i++) {
      setTimeout(() => tone(2350, 0.28, 'square', 0.12), i * 340);
    }
  };
  audio.goal = () => {
    // A rising three-note jingle, then the crowd bed swells.
    if (!audio.ctx || audio.muted) return;
    [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.3), i * 130));
    audio.roar();
  };
  audio.roar = () => {
    if (!audio.ctx || audio.crowdGain === null) return;
    const t0 = audio.ctx.currentTime;
    const g = audio.crowdGain.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(g.value, t0);
    g.linearRampToValueAtTime(audio.muted ? 0 : 0.16, t0 + 0.15);
    g.exponentialRampToValueAtTime(0.02, t0 + 3.2);
  };
  audio.toggleMute = () => {
    audio.muted = !audio.muted;
    if (audio.ctx && audio.crowdGain) audio.crowdGain.gain.value = audio.muted ? 0 : 0.02;
    return audio.muted;
  };

  return audio;
}

// Derby Senja — every sound is synthesized with WebAudio: no audio files, no
// network, nothing to load. A kick is a filtered thump, the whistle is two
// tones, the crowd is shaped noise that swells after a goal.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gainValue, when = 0) {
    const ac = ensure();
    if (!ac || muted) return;
    const t = ac.currentTime + when;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(gainValue, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(ac.destination);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function noise(dur, filterFreq, gainValue, when = 0) {
    const ac = ensure();
    if (!ac || muted) return;
    const t = ac.currentTime + when;
    const length = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.8;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(gainValue, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    source.connect(filter); filter.connect(gain); gain.connect(ac.destination);
    source.start(t); source.stop(t + dur);
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (muted && cheerNodes) { try { cheerNodes.gain.gain.value = 0; } catch { /* already stopped */ } }
      return muted;
    },
    kick(power = 1) { noise(0.09, 220, 0.5 * power); tone(95, 0.1, 'sine', 0.4 * power); },
    whistle(long = false) {
      tone(2350, long ? 0.55 : 0.22, 'square', 0.12);
      tone(2350, long ? 0.55 : 0.22, 'square', 0.12, long ? 0.65 : 0.3);
      if (long) tone(2350, 0.7, 'square', 0.12, 1.3);
    },
    goal() {
      // A little rising jingle, then the crowd roars.
      tone(523, 0.16, 'triangle', 0.25);
      tone(659, 0.16, 'triangle', 0.25, 0.14);
      tone(784, 0.3, 'triangle', 0.3, 0.28);
      noise(1.6, 900, 0.22, 0.2);
    },
    save() { noise(0.25, 1400, 0.2); tone(330, 0.12, 'triangle', 0.18); },
    click() { tone(660, 0.06, 'sine', 0.15); },
  };
}

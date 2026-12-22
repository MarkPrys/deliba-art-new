const dayVolume = .31;
const nightVolume = .22;

export function createCoastalAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  let context;
  let gain;
  let suspendTimer;

  // Two overlapping swells of filtered noise, generated only after sound is enabled.
  function startSurf() {
    const buffer = context.createBuffer(2, context.sampleRate * 12, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let water = 0;
      for (let i = 0; i < samples.length; i++) {
        const phase = i / samples.length * Math.PI * 2;
        const swell = .45 + .22 * Math.sin(phase * 2 + channel * .3) + .18 * Math.sin(phase * 3);
        water += (.035 + swell * .065) * (Math.random() * 2 - 1 - water);
        samples[i] = water * swell * Math.min(1, i / 512, (samples.length - i) / 512);
      }
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
  }

  function prepare() {
    if (!AudioContext) return false;
    if (!context) {
      try {
        context = new AudioContext();
      } catch {
        return false;
      }
      gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      startSurf();
    }
    clearTimeout(suspendTimer);
    // Resume while the unlock gesture is still active, before the reveal fades in.
    if (context.state !== 'running') void context.resume().catch(() => {});
    return true;
  }

  function setPlaying(playing, dark, immediate = false) {
    if (playing && !prepare()) return;
    if (!context) return;
    clearTimeout(suspendTimer);
    const volume = playing ? (dark ? nightVolume : dayVolume) : 0;
    const now = context.currentTime;
    if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(now);
    else gain.gain.cancelScheduledValues(now);
    if (immediate) gain.gain.setValueAtTime(volume, now);
    else gain.gain.setTargetAtTime(volume, now, playing ? .42 : .15);
    if (!playing) {
      const suspend = () => { void context.suspend().catch(() => {}); };
      if (immediate) suspend();
      else suspendTimer = setTimeout(suspend, 850);
    }
  }

  return {supported: Boolean(AudioContext), prepare, setPlaying};
}

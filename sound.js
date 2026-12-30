// The camera supplies the same heading and speed that it draws each frame.
const cue = (() => {
  const button = document.querySelector('#sound');
  const volume = document.querySelector('#volume');
  const voices = new Set();
  // Each row is [onset, start Hz, end Hz, duration, peak gain] in seconds.
  // The second focus tone lands as the fibers contract. The return opens
  // the interval back up. The biography unfolds over a longer breath.
  const tones = {
    preview: [[0, 370, 330, 0.13, 0.014]],
    turn: [[0, 247, 294, 0.19, 0.032]],
    return: [[0, 294, 196, 0.22, 0.025]],
    select: [[0, 392, 440, 0.12, 0.026]],
    focus: [
      [0, 392, 147, 0.46, 0.032],
      [0.29, 330, 294, 0.37, 0.019],
    ],
    unfocus: [
      [0, 147, 392, 0.41, 0.026],
      [0.21, 294, 330, 0.29, 0.014],
    ],
    dive: [
      [0, 155, 62, 0.94, 0.054],
      [0.36, 196, 294, 0.85, 0.019],
      [0.74, 392, 440, 0.62, 0.012],
    ],
  };
  let audio, master, stereo, delay, reflection, noise, wind, bass;
  let pan = 0,
    color = 0,
    distance = 0,
    masterLevel = 0;
  let lastPreview = -Infinity;
  function level() {
    if (document.hidden) return 0;
    return (Number(volume.value) / 100) * (document.body.classList.contains('reading') ? 0.18 : 1);
  }

  function position(now) {
    stereo.pan.setTargetAtTime(pan, now, 0.03);
    delay.delayTime.setTargetAtTime(0.016 + 0.018 * distance, now, 0.09);
    reflection.gain.setTargetAtTime(0.06 + 0.1 * distance, now, 0.065);
  }

  function enable() {
    audio = new AudioContext();
    master = audio.createGain();
    masterLevel = level();
    master.gain.value = masterLevel;
    stereo = audio.createStereoPanner();
    stereo.connect(master).connect(audio.destination);
    // A single filtered reflection reaches the opposite ear a little later
    // as the camera travels outward. No feedback loop or persistent ambience.
    const wall = audio.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = 1650;
    delay = audio.createDelay(0.05);
    reflection = audio.createGain();
    reflection.gain.value = 0;
    const split = audio.createChannelSplitter(2);
    const cross = audio.createChannelMerger(2);
    stereo.connect(wall).connect(delay).connect(reflection).connect(split);
    split.connect(cross, 0, 1);
    split.connect(cross, 1, 0);
    cross.connect(master);
    position(audio.currentTime);
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  function voice(source, filter) {
    const envelope = audio.createGain();
    envelope.gain.value = 0;
    const channel = { source, filter, gain: envelope.gain };
    if (filter) source.connect(filter);
    (filter || source).connect(envelope).connect(stereo);
    voices.add(channel);
    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      envelope.disconnect();
      voices.delete(channel);
    };
    return channel;
  }

  function release(channel, fade = 0.03) {
    if (!channel || !voices.delete(channel)) return;
    const now = audio.currentTime;
    const { gain } = channel;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const value = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(value, now);
    }
    gain.linearRampToValueAtTime(0, now + fade);
    channel.source.stop(now + fade);
  }

  function move(x, y, speed) {
    // Blend around the sphere. West is soft, east bright, north airy, south deep.
    pan = x * 0.78;
    color = 0.18 * x - 0.5 * y;
    distance = Math.min(1, Math.hypot(x, y));
    if (!audio || !level()) return;
    const now = audio.currentTime;
    position(now);
    if (speed <= 0.015) {
      release(wind);
      release(bass, 0.14);
      wind = bass = null;
      return;
    }
    if (!wind) {
      const source = audio.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = audio.createBiquadFilter();
      filter.type = 'bandpass';
      wind = voice(source, filter);
      source.start();
    }
    // Fast turns bring out lower frequencies. Each heading shapes the same air.
    const weight = Math.min(1, speed / 8);
    const frequency = 980 * 2 ** (color - 2.25 * weight);
    wind.filter.frequency.setTargetAtTime(frequency, now, 0.035);
    wind.filter.Q.setTargetAtTime(0.86 - 0.27 * x, now, 0.035);
    wind.gain.setTargetAtTime(0.05 * Math.sqrt(weight) + 0.14 * weight, now, 0.024);

    // A low swell accompanies the eye only while passing close to the center.
    const proximity = Math.max(0, 1 - distance / 0.78);
    if (!bass && proximity > 0) {
      bass = voice(audio.createOscillator());
      bass.source.frequency.value = 86;
      bass.source.start();
    }
    if (bass) {
      bass.source.frequency.setTargetAtTime(86 - 20 * proximity, now, 0.06);
      bass.gain.setTargetAtTime(0.018 * proximity * Math.sqrt(weight), now, 0.055);
    }
  }

  function play(name) {
    if (!audio || !level()) return;
    const directional = name === 'turn' || name === 'preview';
    if (directional && document.body.dataset.detail) return;
    const now = audio.currentTime;
    if (name === 'preview') {
      if (now - lastPreview < 0.42) return;
      lastPreview = now;
    }
    // Cancel the entire previous gesture, including notes still waiting to start.
    for (const channel of voices) {
      if (channel !== wind && channel !== bass) release(channel);
    }
    const pitch = directional ? 2 ** (color * 0.5) : 1;
    for (const [offset, from, to, duration, peak] of tones[name]) {
      const start = now + offset;
      const tone = audio.createOscillator();
      const { gain } = voice(tone);
      tone.frequency.setValueAtTime(from * pitch, start);
      tone.frequency.exponentialRampToValueAtTime(to * pitch, start + duration * 0.72);
      gain.setValueAtTime(0, start);
      gain.linearRampToValueAtTime(peak, start + duration * 0.16);
      gain.exponentialRampToValueAtTime(0.00001, start + duration);
      tone.start(start);
      tone.stop(start + duration);
    }
  }

  function silence() {
    for (const channel of voices) release(channel, 0.009);
    wind = bass = null;
    lastPreview = -Infinity;
  }
  function updateLevel() {
    if (!audio) return;
    const target = level();
    if (target === masterLevel) return;
    // The visitor may have turned to a different heading while muted.
    if (!masterLevel) position(audio.currentTime);
    masterLevel = target;
    master.gain.setTargetAtTime(masterLevel, audio.currentTime, target ? 0.08 : 0.004);
    if (!masterLevel) silence();
  }
  document.addEventListener('visibilitychange', updateLevel);
  new MutationObserver(updateLevel).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  volume.addEventListener('input', updateLevel);
  volume.parentElement.hidden = button.hidden = !window.AudioContext;
  button.addEventListener('click', () => {
    if (audio) {
      const closing = audio;
      master.gain.setTargetAtTime(0, audio.currentTime, 0.004);
      silence();
      audio = master = stereo = delay = reflection = noise = null;
      setTimeout(() => closing.close(), 36);
    } else {
      enable();
      play('select');
    }
    button.setAttribute('aria-pressed', String(!!audio));
    button.querySelector('span').textContent = audio ? 'Sound on' : 'Sound off';
  });
  play.move = move;
  return play;
})();

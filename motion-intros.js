// One clock drives the pressure wave, eye and type. All cues are sampled
// from absolute progress so pausing and scrubbing reproduce the same pose.
const Calibrate = (() => {
  const durationMs = Optics.openingValue('duration', Optics.opening.duration / 100);
  const value = (key, settings) => Optics.openingValue(key, settings[key]);
  function smooth(start, end, t) {
    const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
    return x * x * (3 - 2 * x);
  }
  const envelope = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

  function pressureAt(t, settings, revisit = false) {
    const scatter = settings?.asymmetry ?? 0.62;
    const push = settings?.displacement ?? 0.58;
    const flare = settings?.flare ?? 0.85;
    // Scattered light starts dim and broad. The brighter core takes over
    // as the aperture becomes visible. A return skips the initial flash.
    const scattered = scatter * (1 - smooth(0.115, 0.51, t));
    const firstLight = 0.09 * scattered * envelope(t, 0, 0.13, 0.15, 0.31);
    const focus = 1.16 * envelope(t, 0.065, 0.283, 0.321, 0.598);
    return {
      growth: smooth(0.12, 0.735, t),
      recoil: (push / 0.58) * envelope(t, 0.402, 0.635, 0.642, 0.82),
      curtain: 1 - smooth(0.27, 0.74, t),
      flare: flare * (revisit ? 0.12 * focus : firstLight + focus),
      spreadRadius: 0.119 + 0.44 * scattered + 0.616 * smooth(0.03, 0.465, t),
      frontLight: envelope(t, 0.055, 0.402, 0.51, 0.735) * (revisit ? 0.55 : 1),
      masthead: smooth(0.36, 0.744, t),
      asymmetry: scattered,
      displacement: push,
    };
  }
  function duration(settings, revisit) {
    return value(revisit ? 'revisit' : 'duration', settings);
  }
  function smokeTime(t, ms, drift) {
    // Integrate the extra initial velocity. The tail meets the normal home
    // speed exactly, without a jump in the position of the smoke.
    const span = 0.68;
    const u = Math.min(1, t / span);
    const extra = span * (u - u ** 3 + 0.5 * u ** 4);
    return ms * 0.001 * (t + (drift * 3.2 - 0.85) * extra);
  }
  function createOpening(camera, settings) {
    const diameter = camera.offsetWidth;
    const iris = {
      x: camera.offsetLeft + diameter / 2,
      y: camera.offsetTop + camera.offsetHeight / 2,
      r: diameter * 0.48,
    };
    return (t, ms, cursor, revisit = false) => {
      // The short visit starts with an eye behind a thinning veil. It is
      // already looking at the visitor and only needs to regain focus.
      const phaseAt = time => {
        if (revisit) {
          const start = 0.395 + 0.22 * settings.revisitDepth;
          return start + (1 - start) * time;
        }
        // Shift the optical cues without moving the title or input deadlines.
        const offset = (settings.emergence - 0.5) * 0.34;
        return time + offset * envelope(time, 0, 0.29, 0.49, 0.83);
      };
      const phase = phaseAt(t);
      const tracking = value('tracking', settings);
      const identity = revisit ? 0.42 : value('identity', settings);
      const follow = revisit ? 1 : smooth(tracking, Math.min(1, tracking + 0.18), t);
      const reflex = value('contraction', settings);
      const settle = revisit ? 0 : envelope(phase, 0.473, 0.535, 0.546, 0.693) * settings.micro;
      const adapt = time =>
        revisit ? 0.32 * (1 - smooth(0, 0.58, time)) : envelope(phaseAt(time), 0.348, 0.506, 0.531, 0.763);
      const rimLag = value('rimLag', settings) / ms;
      return {
        iris,
        cues: pressureAt(phase, settings, revisit),
        smokeTime: smokeTime(t, ms, settings.drift),
        gazeX: (cursor?.x ?? 0) * follow - 0.067 * settle,
        gazeY: (cursor?.y ?? 0) * follow + 0.038 * settle,
        pupil: -191 * reflex * adapt(t),
        rimBreath: -0.135 * reflex * adapt(t - rimLag),
        opacity: smooth(0.17, 0.41, phase),
        scaleIn: smooth(0.566, 0.765, phase),
        nameIn: smooth(identity, revisit ? 0.79 : Math.min(0.992, identity + 0.147), t),
        chromeIn: smooth(revisit ? 0.535 : Math.min(0.925, identity + 0.051), 1, t),
        eyeReady: revisit || phase >= 0.465,
        interactive: revisit || t >= value('interaction', settings),
      };
    };
  }
  return Object.freeze({ durationMs, duration, pressureAt, createOpening });
})();

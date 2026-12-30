// The source look and both motion choices are fixed for this study.
(() => {
  const locked = Object.freeze({
    density: 40,
    motion: 100,
    conceal: 100,
    refraction: 63,
    pulse: 100,
    detail: 100,
    depth: 100,
    response: 100,
  });
  const eye = Object.freeze({
    peripheral: 78,
    residual: 62,
    memory: 62,
    typography: 68,
    immersion: 86,
    micro: 64,
  });
  const sections = Object.freeze({
    margins: 45,
    sanctuary: 100,
    attention: 65,
    development: 80,
    imprint: 35,
    connections: 55,
    stillness: 90,
    parallax: 40,
  });
  const opening = Object.freeze({
    duration: 60,
    flare: 85,
    halo: 60,
    irregularity: 75,
    contraction: 50,
    rimLag: 50,
    tracking: 46,
    identity: 48,
    interaction: 44,
    revisit: 64,
    drift: 58,
    asymmetry: 62,
    emergence: 50,
    displacement: 58,
    revisitDepth: 50,
  });
  // The player and the animation share one mapping. The input is normalized,
  // and times are milliseconds except for the three fractional entry cues.
  function openingValue(key, v) {
    switch (key) {
      case 'duration':
        return Math.round(1250 + 2500 * v);
      case 'contraction':
        return 0.2 * v;
      case 'rimLag':
        return 40 + 100 * v;
      case 'tracking':
        return 0.42 + 0.394 * v;
      case 'identity':
        return 0.67 + 0.234 * v;
      case 'interaction':
        return 0.68 + 0.3 * v;
      case 'revisit':
        return Math.round(300 + 1250 * v);
      default:
        return v;
    }
  }
  const effects = Object.freeze({ ...eye, ...sections, ...opening });
  const defaultProfile = 'natural';
  const profiles = Object.freeze({
    responsive: Object.freeze({
      ...effects,
      duration: 44,
      tracking: 50,
      identity: 50,
      interaction: 50,
      drift: 78,
      asymmetry: 30,
      emergence: 72,
      displacement: 46,
      revisitDepth: 65,
    }),
    natural: effects,
    cinematic: Object.freeze({
      ...effects,
      duration: 80,
      flare: 92,
      contraction: 60,
      rimLag: 75,
      tracking: 42,
      identity: 52,
      interaction: 46,
      drift: 38,
      asymmetry: 92,
      emergence: 23,
      displacement: 82,
      revisitDepth: 35,
    }),
  });
  const keys = Object.keys(effects);
  const profileFor = name => (Object.hasOwn(profiles, name) ? name : defaultProfile);
  function validate(input, profile = defaultProfile) {
    const defaults = profiles[profileFor(profile)];
    return Object.fromEntries(
      keys.map(k => [
        k,
        Number.isFinite(input?.[k]) ? Math.max(0, Math.min(100, Math.round(input[k]))) : defaults[k],
      ])
    );
  }
  // Preserve links saved before the Sections and Opening groups were added.
  // Each historical list is a prefix. Validation supplies the rest.
  const eyeCount = Object.keys(eye).length;
  const supportedLengths = [eyeCount, eyeCount + Object.keys(sections).length, 24, keys.length];
  function fromURL(search) {
    const profile = profileFor(search.get('opening'));
    const list = search.get('effects')?.split(',');
    if (!list || !supportedLengths.includes(list.length) || list.some(v => !/^\d{1,3}$/.test(v)))
      return { ...profiles[profile] };
    const raw = Object.fromEntries(list.map((value, i) => [keys[i], Number(value)]));
    // Older 24-control links used 2.00s and 0.95s spans for these sliders.
    if (list.length === 24) {
      raw.duration *= 0.8;
      raw.revisit *= 0.76;
    }
    return validate(raw, profile);
  }
  window.Optics = Object.freeze({
    keys: Object.freeze(keys),
    locked,
    eye,
    sections,
    opening,
    profiles,
    defaultProfile,
    profileFor,
    openingValue,
    effects,
    validate,
    fromURL,
  });
})();

// One opt-in mix follows the visitor through all routes, including backtracking.
const sceneSound = (() => {
  const Context = window.AudioContext || window.webkitAudioContext;
  const mainButton = document.querySelector("#sound");
  const buttons = [mainButton];
  const island = document.querySelector(".island video");
  const cache = new Map();
  const layers = new Map();
  const cues = new Map();
  let cueGeneration = 0;
  let context, output, suspendTimer, rainFilter, rainLevel;
  let scene = "home", on = false, weather = 0, motion = true;

  for (const control of document.querySelectorAll(".project-motion, #desk-motion")) {
    const button = mainButton.cloneNode(true);
    button.removeAttribute("id");
    button.querySelector("span").remove();
    control.before(button);
    buttons.push(button);
  }
  function controls(failed = false) {
    for (const button of buttons) {
      button.hidden = !Context;
      button.setAttribute("aria-pressed", String(on));
      button.title = failed ? "Sound unavailable. Click to retry." : on ? "Mute site sound (M)" : "Enable site sound (M)";
      button.setAttribute("aria-keyshortcuts", "M");
    }
    mainButton.querySelector("span").textContent = failed ? "Retry sound" : on ? "Sound on" : "Sound off";
  }
  controls();

  function get(name) {
    if (!cache.has(name)) {
      cache.set(name, fetch("media/" + name + ".mp3").then(response => {
        if (!response.ok) throw Error(name);
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).catch(() => {
        cache.delete(name);
        return null;
      }));
    }
    return cache.get(name);
  }

  function audible() {
    return on && !document.hidden && scene !== "talk";
  }

  function fade(param, value, seconds) {
    param.setTargetAtTime(value, context.currentTime, seconds);
  }

  function stop(name) {
    const layer = layers.get(name);
    if (!layer) return;
    layers.delete(name);
    if (layer.source) {
      const speed = .09;
      fade(layer.gain.gain, 0, speed);
      layer.source.stop(context.currentTime + 6 * speed);
    }
  }

  function rainMix() {
    if (!rainLevel) return;
    const indoors = scene === "work" || scene === "about";
    const t = island.currentTime;
    // Two consecutive fourteen-second wet shots, starting 24 s into the loop.
    const coast = motion ? Math.max(0, Math.min(1, t-24, 52-t)) : 0;
    const volume = scene === "island" ? coast * .42 : weather * (indoors ? .62 : 1);
    fade(rainLevel.gain, volume, .065);
  }

  async function start(name, level) {
    if (layers.has(name)) return;
    const layer = {};
    layers.set(name, layer);
    const buffer = await get(name);
    if (layers.get(name) !== layer) return;
    if (!buffer) {
      layers.delete(name);
      return;
    }
    const source = layer.source = context.createBufferSource();
    const gain = layer.gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(name === "street-rain" ? rainFilter : output);
    source.start();
    fade(gain.gain, level, .22);
  }

  const beds = {
    home: {"night-alley":1, "street-rain":1},
    work: {receiver:1, static:.32, "street-rain":1},
    about: {room:1, "street-rain":1},
    island: {tideline:1, "street-rain":1},
    talk: {}
  };

  function sync() {
    if (!context) return;
    clearTimeout(suspendTimer);
    // Pause the mix as a whole so the island music can resume mid-phrase.
    if (!audible()) {
      fade(output.gain, 0, .025);
      stopCues();
      if (document.hidden) context.suspend().catch(() => {});
      else suspendTimer = setTimeout(() => context.suspend().catch(() => {}), 180);
      return;
    }
    const mix = {...beds[scene]};
    if (!motion) delete mix["street-rain"];
    for (const name of layers.keys()) if (!(name in mix)) stop(name);
    context.resume().catch(unavailable);
    fade(output.gain, 1, .05);
    fade(rainFilter.frequency, scene === "work" || scene === "about" ? 1150 : 18500, .22);
    rainMix();
    for (const [name, level] of Object.entries(mix)) start(name, level);
    if (scene === "home" || scene === "about" || scene === "work") {
      for (const name of ["static", "relay", "footsteps", "door", "shutter", "sheet"]) get(name);
    }
  }

  function unavailable() {
    on = false;
    controls(true);
    sync();
  }
  window.addEventListener("keydown", event => {
    if (!Context || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        event.target.isContentEditable || event.target.matches?.("input, textarea, select")) return;
    if (event.key.toLowerCase() === "m") mainButton.click();
  });
  for (const button of buttons) button.addEventListener("click", () => {
    on = !on;
    controls();
    try {
      if (!context) {
        context = new Context();
        output = context.createGain();
        output.gain.value = 0;
        output.connect(context.destination);
        rainFilter = context.createBiquadFilter();
        rainFilter.type = "lowpass";
        rainFilter.Q.value = -.5;
        rainLevel = context.createGain();
        rainLevel.gain.value = 0;
        rainFilter.connect(rainLevel).connect(output);
      }
      sync();
    } catch { unavailable(); }
  });

  async function cue(name, level = 1, offset = 0, length = Infinity) {
    if (!audible()) return;
    const generation = cueGeneration;
    const requested = context.currentTime;
    const buffer = await get(name);
    if (!buffer || !audible() || generation !== cueGeneration || context.currentTime - requested > .25) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const now = context.currentTime;
    const duration = Math.min(length, buffer.duration - offset);
    if (duration <= .01) return;
    source.buffer = buffer;
    source.connect(gain).connect(output);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + .005);
    gain.gain.setValueAtTime(level, now + duration * .7);
    gain.gain.linearRampToValueAtTime(0, now + duration);
    cues.set(source, gain);
    source.onended = () => cues.delete(source);
    source.start(now, offset, duration);
  }

  // Skip transition foley, including samples still decoding, without muting the destination.
  function stopCues() {
    cueGeneration++;
    for (const [source, gain] of cues) {
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, .008);
      source.stop(now + .045);
    }
    cues.clear();
  }

  function noise(amount, seconds = .13) {
    cue("static", Math.min(2, amount * 5), .36 + Math.random() * .55, seconds);
  }

  // Use actual video frames so slow loading and reverse travel keep their cues.
  function passage(trip, position) {
    const previous = trip.previousPosition ?? (trip.back ? Infinity : -1);
    trip.previousPosition = position;
    const crossed = frame => trip.back ? previous > frame && position <= frame :
      previous < frame && position >= frame;
    if (crossed(trip.back ? (trip.garage ? 138 : 147) : 2)) cue("footsteps", .78, 0, 2.2);
    if (trip.garage) {
      if (crossed(trip.back ? 56 : 29)) cue("shutter", .85);
      if (crossed(trip.back ? 81 : 69)) noise(.55, .53);
      if (crossed(134)) noise(.25, .27);
    } else {
      if (crossed(trip.back ? 82 : 57)) cue("door");
      if (crossed(trip.back ? 111 : 85)) noise(.6, 1.08);
      if (crossed(trip.back ? 74 : 112)) cue("footsteps", .5, 1.16, 1.6);
      if (crossed(146)) cue("sheet", .55);
    }
  }

  island.addEventListener("timeupdate", () => { if (scene === "island") rainMix(); });
  return {
    scene(name, animate) {
      // An 84-second decoded stereo track alone occupies over 30 MB.
      if (name !== "island" && name !== "talk") cache.delete("tideline");
      scene = name;
      motion = animate;
      sync();
    },
    setRain(value) {
      if (value === weather) return;
      weather = value;
      if (scene !== "island") rainMix();
    },
    cue, noise, passage, stopCues
  };
})();

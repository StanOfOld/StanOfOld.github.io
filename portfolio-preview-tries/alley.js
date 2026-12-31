const frame = document.querySelector(".frame");
const video = frame.querySelector("#moths");
const passage = document.querySelector("#passage");
const [firstShot, secondShot] = passage.querySelectorAll("video");
const fullFrame = matchMedia("(max-width: 1100px), (pointer: coarse), (max-aspect-ratio: 6/5)");
const landing = document.querySelector("main");
const aboutLink = landing.querySelector('a[href="#about"]');
const contactLink = landing.querySelector('a[href="#about-contact"]');
const entrances = [aboutLink, contactLink];
let returnFocus = aboutLink;
const skip = document.querySelector("#skip");
const motion = document.querySelector("#motion");
const replay = document.querySelector("#replay");
const menu = document.querySelector("#home");
const about = document.querySelector("#about");
const jump = about.querySelector(".jump");
const anchors = [...jump.querySelectorAll("a")];
const chapters = anchors.map(link => document.querySelector(link.hash));
const workLink = menu.querySelector('a[href="#work"]');
const work = document.querySelector("#work");
const paper = document.querySelector("#neck-rehabilitation");
const island = paper.querySelector("video");
const projectLink = work.querySelector(".view-project");
const otherProjects = document.querySelector("#other-projects-link");
const projectsDialog = document.querySelector("#projects-dialog");
const projectsList = projectsDialog.querySelector(".projects-list");
const talk = document.querySelector("#play-talk");
const projectMotion = document.querySelectorAll(".project-motion");
const canvas = document.querySelector("#static");
const deskMotion = document.querySelector("#desk-motion");
const ctx = canvas.getContext("2d");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const available = new Set();
const connection = navigator.connection;
const conserve = connection?.saveData || ["slow-2g", "2g", "3g"].includes(connection?.effectiveType);
let enabled = !reduced.matches && !conserve;
const compact = matchMedia("(max-width: 900px), (pointer: coarse) and (max-height: 600px)");
const format = video.canPlayType('video/mp4; codecs="avc1.640020"') ? "mp4" : "webm";
const smallMedia = () => compact.matches || conserve;

// Sample the playing frame for the defocused margins. One decoder and one
// transfer per shot, even when switching between portrait and landscape.
function ambientFill(container) {
  const backdrop = document.createElement("canvas");
  backdrop.width = 64;
  backdrop.height = 36;
  backdrop.className = "ambient-fill";
  container.prepend(backdrop);
  const brush = backdrop.getContext("2d");
  let last = -Infinity;
  return shot => {
    if (!brush || !fullFrame.matches || shot.readyState < 2) return;
    const now = performance.now();
    if (now - last < 100) return;
    brush.drawImage(shot, 0, 0, 64, 36);
    last = now;
  };
}
const fillWalk = ambientFill(passage);
const fillIsland = ambientFill(island.parentElement);
island.addEventListener("timeupdate", () => fillIsland(island));
const alleyStill = frame.querySelector(".base");
let effectTimer;

function loadImage(image) {
  if (!image.hasAttribute("src")) image.src = image.dataset.src;
}

function preparePage(page) {
  if (page === landing) {
    loadImage(alleyStill);
    return;
  }
  if (page === about) {
    const logos = document.querySelector("link[data-href]");
    if (!logos.href) logos.href = logos.dataset.href;
  }
  for (const image of page.querySelectorAll("img[data-src]")) {
    if (image.id !== "lamp-off" || enabled) loadImage(image);
  }
  for (const clip of page.querySelectorAll("video[data-poster]")) {
    if (!clip.poster) clip.poster = clip.dataset.poster;
  }
}

function loadFilm(clip, name = clip.dataset.clip, small = smallMedia()) {
  if (clip.hasAttribute("src")) return;
  clip.src = "media/" + name + (small ? "-small" : "") + "." + format;
}

function releaseFilm(clip) {
  if (!clip.hasAttribute("src")) return;
  clip.pause();
  clip.removeAttribute("src");
  clip.load(); // Abort an unfinished download, including a skipped shot.
}

function alleyEffects() {
  if (!enabled || document.hidden || walking || landing.hidden) return;
  for (const image of frame.querySelectorAll(":scope > img[id]")) {
    loadImage(image);
    image.decode().then(() => available.add(image.id)).catch(() => {});
  }
  if (!video.src) video.src = "media/moths.mp4";
  video.play().catch(() => {});
  schedule(1800);
}
let timeout;
let grainFrame;
let cueIndex = 0;
let walking = null;
let channel = null;

// Each step selects a Blender render, duration in milliseconds, and static intensity.
const sequences = {
  door: [["door", 110, .035]],
  pendant: [["pendant", 180, .045]],
  visitors: [["door", 100, .035], ["visitors", 620, .065], ["pendant", 130, .04]],
};
const order = ["door", "pendant", "visitors", "pendant", "door", "pendant", "door", "visitors"];

const pixels = ctx?.createImageData(canvas.width, canvas.height);
const noiseBuffer = pixels && new Uint32Array(pixels.data.buffer);

function paintStatic(amount, phase, opaque) {
  if (ctx) {
    for (let y = 0; y < canvas.height; y++) {
      const band = Math.abs(y / canvas.height - phase) < .013;
      const brightness = opaque ? (band ? 219 : 162 + (y % 2) * 18) : 255;
      const alpha = opaque || band ? 255 : 75;
      for (let x = 0; x < canvas.width; x++) {
        const value = Math.floor(Math.random() * brightness);
        noiseBuffer[y * canvas.width + x] = (alpha << 24) | (value * 0x010101);
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }
  canvas.style.opacity = String(amount);
}

function staticBurst(amount) {
  if (walking || channel) return;
  sceneSound.noise(amount);
  if (!ctx) return;
  cancelAnimationFrame(grainFrame);
  const start = performance.now();
  const band = Math.random() * .85;
  function draw(now) {
    const progress = (now - start) / 165;
    if (progress >= 1) {
      canvas.style.opacity = "0";
      return;
    }
    paintStatic(amount * (1 - progress), band + progress * .1, false);
    grainFrame = requestAnimationFrame(draw);
  }
  grainFrame = requestAnimationFrame(draw);
}

function resetLighting() {
  clearTimeout(timeout);
  cancelAnimationFrame(grainFrame);
  canvas.style.opacity = "0";
  delete frame.dataset.cut;
}

function schedule(delay = 3900 + Math.random() * 3500) {
  if (!enabled || document.hidden) return;
  timeout = setTimeout(() => {
    const cue = order[cueIndex++ % order.length];
    playSequence(cue);
  }, delay);
}

function playSequence(cue) {
  resetLighting();
  const steps = sequences[cue];
  function next(index) {
    if (index === steps.length) {
      delete frame.dataset.cut;
      schedule();
      return;
    }
    const [cut, duration, amount] = steps[index];
    if (available.has(cut)) frame.dataset.cut = cut;
    if (index === 0) sceneSound.cue("relay", .48, 0, .34);
    staticBurst(amount);
    timeout = setTimeout(() => next(index + 1), duration);
  }
  next(0);
}

// Keep the project usable if the desktop decoder fails or playback needs a tap.
const islandButton = paper.querySelector(".project-motion");
let islandTimeout;
let islandAttempt = 0;
let islandRetry = false;

function islandControl(label, active) {
  islandButton.textContent = label;
  islandButton.setAttribute("aria-pressed", String(active));
}

function playIsland(src = island.src, position = 0) {
  const attempt = ++islandAttempt;
  islandRetry = false;
  islandControl("Loading…", true);
  if (!src) src = "media/coastal-dream" + (smallMedia() ? "-small" : "") + "." + format + "?v=420";
  if (src !== island.src) {
    island.src = src;
    if (position > 0) island.currentTime = position;
  }
  island.muted = true;
  island.play().catch(error => {
    if (attempt !== islandAttempt || error.name === "AbortError") return;
    islandFailure(error.name === "NotAllowedError");
  });
}

function islandFailure(blocked = false) {
  if (!enabled || paper.hidden || document.hidden || !island.src || islandRetry) return;
  clearTimeout(islandTimeout);
  if (!blocked && !island.src.includes("-small.")) {
    playIsland("media/coastal-dream-small." + format, island.currentTime);
    return;
  }
  islandRetry = true;
  ++islandAttempt;
  releaseFilm(island);
  islandControl(blocked ? "Play video" : "Retry video", false);
}

island.addEventListener("error", () => {
  if (island.error) islandFailure();
});
island.addEventListener("waiting", () => {
  clearTimeout(islandTimeout);
  islandTimeout = setTimeout(() => islandFailure(), 10000);
});
island.addEventListener("playing", () => {
  clearTimeout(islandTimeout);
  islandControl("Pause video", true);
});

function updateScreen() {
  const active = enabled && !walking && !document.hidden;
  for (const button of projectMotion) {
    button.textContent = enabled ? "Motion on" : "Motion off";
    button.setAttribute("aria-pressed", String(enabled));
  }
  const scene = !landing.hidden ? "home" : !about.hidden ? "about" : !work.hidden ? "work" :
    talk.hidden ? "talk" : "island";
  sceneSound.scene(scene, enabled);
  work.classList.toggle("live", active && !work.hidden);

  if (active && !paper.hidden) {
    if (island.paused && !islandRetry) playIsland();
    else islandControl(islandRetry ? "Play video" : "Pause video", !islandRetry);
  } else {
    ++islandAttempt;
    clearTimeout(islandTimeout);
    island.pause();
    if (paper.hidden || !enabled) islandRetry = false;
    islandControl("Play video", false);
  }
}

// The TV snow flickers at 10% and 64% of the CSS flutter cycle.
const tube = work.querySelector(".tube");
let flutterTimers = [];
function flutterSound(event) {
  if (event.animationName !== "flutter") return;
  flutterTimers.forEach(clearTimeout);
  flutterTimers = [.10, .64].map(phase => setTimeout(() => {
    if (work.classList.contains("live")) sceneSound.noise(.14, .09);
  }, 3800 * phase));
}
tube.addEventListener("animationstart", flutterSound);
tube.addEventListener("animationiteration", flutterSound);
projectLink.addEventListener("pointerenter", () => sceneSound.noise(.18));
projectLink.addEventListener("focus", () => {
  if (projectLink.matches(":focus-visible")) sceneSound.noise(.18);
});
for (const button of projectMotion) button.addEventListener("click", () => {
  if (button === islandButton && islandRetry) playIsland();
  else motion.click();
});
const closeTalk = document.querySelector("#close-talk");
closeTalk.addEventListener("click", () => {
  paper.querySelector("iframe")?.remove();
  closeTalk.hidden = true;
  talk.hidden = false;
  updateScreen();
  talk.focus({preventScroll:true});
});
talk.addEventListener("click", () => {
  const player = document.createElement("iframe");
  player.src = "https://www.youtube-nocookie.com/embed/TCXBRzgRb_k?autoplay=1";
  player.title = "David Perron at IEEE ISMAR 2026";
  player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  player.referrerPolicy = "strict-origin-when-cross-origin";
  talk.hidden = true;
  closeTalk.hidden = false;
  updateScreen();
  talk.after(player);
  player.focus({preventScroll: true});
});
paper.querySelector(".read-on").addEventListener("click", event => {
  event.preventDefault();
  document.querySelector("#study").scrollIntoView({behavior: enabled ? "smooth" : "instant"});
});

function updateMotion() {
  resetLighting();
  motion.setAttribute("aria-pressed", String(enabled));
  deskMotion.setAttribute("aria-pressed", String(enabled));
  deskMotion.title = enabled ? "Pause background motion" : "Resume background motion";
  if (!about.hidden && enabled) loadImage(document.querySelector("#lamp-off"));
  animateDesk(enabled && !walking && !about.hidden && !document.hidden);
  const inAlley = !walking && !landing.hidden;
  const nearAlley = !landing.hidden || !about.hidden || !work.hidden;
  animateRain(enabled && nearAlley, document.hidden, inAlley);
  updateScreen();
  motion.querySelector("span").textContent = enabled ? "Motion on" : "Motion off";
  clearTimeout(effectTimer);
  if (!enabled || document.hidden || !inAlley) {
    delete document.body.dataset.look;
    video.pause();
    if (!enabled) [video, island].forEach(releaseFilm);
    return;
  }
  // First paint uses one image. Delay the optional effects until it has decoded.
  const ready = () => {
    clearTimeout(effectTimer);
    effectTimer = setTimeout(alleyEffects, video.src ? 0 : 1400);
  };
  alleyStill.decode().then(ready, ready);
}

// Use the same full-frame TV snow at both ends of the Work menu.
function cancelChannel() {
  if (!channel) return;
  cancelAnimationFrame(channel.frame);
  channel = null;
  canvas.style.opacity = "0";
  document.body.classList.remove("switching");
  if (!walking) skip.hidden = true;
}

function finishChannel() {
  const cut = channel;
  cancelChannel();
  cut?.swap?.();
  cut?.done?.();
}

function switchChannel(swap, done) {
  if (!ctx || !enabled) {
    swap();
    done?.();
    return;
  }
  resetLighting();
  const cut = channel = {swap, done};
  document.body.classList.add("switching");
  skip.hidden = false;
  skip.focus({preventScroll: true});
  const start = performance.now();
  sceneSound.noise(.45, .52);
  function draw(now) {
    if (channel !== cut) return;
    const t = Math.max(0, (now - start) / 560);
    if (t >= 1) return finishChannel();
    if (t >= .32 && cut.swap) {
      cut.swap();
      cut.swap = null;
    }
    paintStatic(ramp(t, 0, .24) * (1 - ramp(t, .48, 1)), 1 - t, true);
    cut.frame = requestAnimationFrame(draw);
  }
  cut.frame = requestAnimationFrame(draw);
}

// Keep Work behind the dialog and let the browser Back button dismiss it.
otherProjects.addEventListener("click", event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  history.pushState({fromWork: true}, "", otherProjects.hash);
  navigate(true);
});

function dismissProjects() {
  if (history.state?.fromWork) {
    history.back();
  } else {
    // A shared link might have opened the dialog in a brand new tab.
    history.replaceState(null, "", "#work");
    navigate(true);
  }
}
document.querySelector("#projects-close").addEventListener("click", dismissProjects);
projectsDialog.addEventListener("cancel", event => {
  event.preventDefault();
  dismissProjects();
});
projectsDialog.addEventListener("click", event => {
  if (event.target === projectsDialog) dismissProjects();
});

function navigate(moveFocus) {
  delete document.body.dataset.look;
  const showProjects = location.hash === otherProjects.hash;
  const wasProjects = projectsDialog.open;
  if (wasProjects && !showProjects) projectsDialog.close();
  const wasAbout = !about.hidden;
  const wasWork = !work.hidden;
  const wasPaper = !paper.hidden;
  // Old contact bookmarks now resolve to the same section as the menu link.
  if (location.hash === "#contact") history.replaceState(null, "", contactLink.hash);
  const target = [about, ...chapters].find(item => location.hash === "#" + item.id);
  about.hidden = !target;
  work.hidden = location.hash !== "#work" && !showProjects;
  paper.hidden = location.hash !== "#neck-rehabilitation";
  landing.hidden = Boolean(target) || !work.hidden || !paper.hidden;
  preparePage(target ? about : !work.hidden ? work : !paper.hidden ? paper : landing);
  if (wasPaper && paper.hidden) {
    paper.querySelector("iframe")?.remove();
    talk.hidden = false;
    closeTalk.hidden = true;
    releaseFilm(island);
  }
  if (target) {
    updateMotion();
    if (!wasAbout) returnFocus = location.hash === contactLink.hash ? contactLink : aboutLink;
    document.title = "About | David Perron";
    scrollAbout(target, moveFocus, false);
    return;
  }
  updateMotion();
  window.scrollTo(0, 0);
  if (!work.hidden) {
    returnFocus = workLink;
    if (moveFocus && showProjects !== wasProjects && enabled) staticBurst(.12);
    if (showProjects) {
      document.title = "Other projects | David Perron";
      preparePage(projectsDialog);
      projectsDialog.showModal();
      projectsList.scrollTop = 0;
      return;
    }
    document.title = "Work | David Perron";
    const focus = wasProjects ? otherProjects : wasPaper ? projectLink : work.querySelector("h1");
    if (moveFocus) focus.focus({preventScroll: true});
    return;
  }
  if (!paper.hidden) {
    document.title = "VR neck rehabilitation | David Perron";
    if (moveFocus) paper.querySelector("h1").focus({preventScroll: true});
    return;
  }
  document.title = "David Perron";
  if (moveFocus && (wasAbout || wasPaper || wasWork)) returnFocus.focus({preventScroll: true});
}

function scrollAbout(target, moveFocus, smooth) {
  if (moveFocus) target.querySelector("h1, h2").focus({preventScroll: true});
  target.scrollIntoView({block: "start", behavior: smooth && enabled ? "smooth" : "instant"});
  highlightChapter();
}

function highlightChapter() {
  if (about.hidden) return;
  const threshold = jump.offsetHeight + 52;
  const atEnd = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
  const index = atEnd ? chapters.length - 1 :
    chapters.findLastIndex(item => item.getBoundingClientRect().top <= threshold);
  anchors.forEach((link, i) => {
    if (i === index) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

for (const link of [...anchors, about.querySelector('a[href="#about"]')]) {
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    sceneSound.cue("sheet", .67);
    scrollAbout(document.querySelector(link.hash), true, true);
  });
}
window.addEventListener("scroll", highlightChapter, {passive: true});
window.addEventListener("resize", highlightChapter);

function look(event) {
  if (walking || !enabled || landing.hidden) return;
  if (event.pointerType === "touch") return;
  if (event.type === "focus" && !event.target.matches(":focus-visible")) return;
  sceneSound.cue("relay", .22, .69, .18);
  const href = event.target.closest("a")?.hash;
  if (entrances.some(link => link.hash === href)) {
    document.body.dataset.look = "right";
  } else if (href === "#work") {
    document.body.dataset.look = "left";
  }
}
for (const link of menu.querySelectorAll("a")) {
  link.addEventListener("pointerenter", look);
  link.addEventListener("focus", look);
  link.addEventListener("pointerleave", () => delete document.body.dataset.look);
  link.addEventListener("blur", () => delete document.body.dataset.look);
}

// One timeline for both encodes. Frame 98 is the first lit room frame.
// Keep this in step with passage.py, even if playback stalls or drops frames.
function ramp(value, start, end) {
  const f = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return f * f * (3 - 2 * f);
}

function showDestination(trip) {
  if (trip.swapped) return;
  trip.swapped = true;
  if (!trip.history && location.hash !== trip.hash) history.pushState(null, "", trip.hash);
  navigate(false);
  if (trip.back) window.scrollTo(0, 0);
}

function drawPassage(trip) {
  if (walking !== trip) return;
  const { clip, back } = trip;
  fillWalk(clip);
  const elapsed = clip.currentTime * 24;
  const position = trip.origin + (back ? -elapsed : elapsed);
  const inSnow = trip.garage ? position >= 69 && position <= 82 : position >= 84 && position <= 112;
  if (clip === firstShot && !secondShot.src && inSnow) {
    // Only request the far side of the cut once the interference begins.
    secondShot.preload = "auto";
    loadFilm(secondShot, trip.next, trip.small);
    preparePage(trip.destination);
  }
  sceneSound.passage(trip, position);
  if (trip.garage) {
    if (back ? position <= 74 : position >= 74) showDestination(trip);
    const amount = ramp(position, 69, 74) * (1 - ramp(position, 75, 82));
    if (!channel) {
      if (amount > 0) paintStatic(amount, (position - 69) / 13, true);
      else canvas.style.opacity = "0";
    }
    trip.frame = requestAnimationFrame(() => drawPassage(trip));
    return;
  }

  // Interpolate from a centered film frame to the desk's exact responsive crop.
  const close = ramp(position, 123, 156);
  if (fullFrame.matches) {
    clip.style.removeProperty("transform");
  } else {
    clip.style.transform = "translate(-50%,-50%) scale(" + (1 + .08 * close) + ")";
  }
  if (back ? position <= 97 : position >= 97) showDestination(trip);
  const noise = ramp(position, 84, 95) * (1 - ramp(position, 100, 112));
  if (noise > 0) paintStatic(noise, (position - 84) / 28, true);
  else canvas.style.opacity = "0";
  trip.frame = requestAnimationFrame(() => drawPassage(trip));
}

function clearPassage() {
  const trip = walking;
  if (!trip) return;
  cancelChannel();
  walking = null;
  trip.controller.abort();
  passage.style.opacity = "";
  passage.classList.remove("hidden-shot");
  clearTimeout(trip.timeout);
  cancelAnimationFrame(trip.frame);
  trip.fade?.cancel();
  for (const shot of [firstShot, secondShot]) {
    shot.classList.remove("active");
    releaseFilm(shot);
    shot.preload = "none";
    shot.removeAttribute("style");
  }
  canvas.style.opacity = "0";
  document.body.classList.remove("walking");
  landing.inert = about.inert = work.inert = false;
  skip.hidden = true;
}

function finishPassage(trip) {
  if (walking !== trip) return;
  showDestination(trip);
  clearPassage();
  updateMotion();
  if (trip.back) returnFocus.focus({preventScroll: true});
  else if (trip.garage) work.querySelector("h1").focus({preventScroll: true});
  else scrollAbout(document.querySelector(trip.hash), true, false);
  delete document.body.dataset.look;
}

function startPassage(hash, fromHistory = false) {
  if (walking) return;
  const back = hash === "#home";
  const garage = hash === "#work" || (back && !work.hidden);
  const [first, next] = garage
    ? (back ? ["room-out", "shutter-out"] : ["shutter-in", "room-in"])
    : (back ? ["desk-out", "door-out"] : ["door-in", "desk-in"]);
  const trip = {
    clip: firstShot, next, small: smallMedia(), origin: back ? (garage ? 150 : 156) : 0,
    destination: back ? landing : garage ? work : about,
    back, garage, history: fromHistory, hash, controller: new AbortController()
  };
  walking = trip;
  const options = { signal: trip.controller.signal };
  updateMotion();
  landing.inert = about.inert = work.inert = true;
  skip.hidden = false;
  skip.focus({ preventScroll: true });
  document.body.classList.add("walking");
  firstShot.classList.add("active");

  // A stalled or unsupported film must never block the destination.
  const fallback = () => finishPassage(trip);
  const stalled = () => {
    clearTimeout(trip.timeout);
    trip.timeout = setTimeout(fallback, 2400);
  };
  for (const shot of [firstShot, secondShot]) {
    shot.addEventListener("waiting", stalled, options);
    shot.addEventListener("playing", () => clearTimeout(trip.timeout), options);
    shot.addEventListener("error", fallback, options);
  }
  firstShot.addEventListener("ended", () => {
    cancelAnimationFrame(trip.frame);
    trip.clip = secondShot;
    trip.origin = garage ? 74 : 96;
    showDestination(trip);
    // Hold full static until the first decoded frame replaces the old shot.
    function hold(now) {
      paintStatic(1, (now % 420) / 420, true);
      trip.frame = requestAnimationFrame(hold);
    }
    hold(performance.now());
    stalled();
    loadFilm(secondShot, next, trip.small);
    secondShot.play().then(() => {
      if (walking !== trip) return;
      cancelAnimationFrame(trip.frame);
      firstShot.classList.remove("active");
      secondShot.classList.add("active");
      drawPassage(trip);
    }).catch(fallback);
  }, options);
  secondShot.addEventListener("ended", () => {
    cancelAnimationFrame(trip.frame);
    canvas.style.opacity = "0";
    if (garage && !back) {
      switchChannel(() => passage.classList.add("hidden-shot"), () => finishPassage(trip));
      return;
    }
    trip.fade?.cancel();
    trip.fade = passage.animate([{opacity: 1}, {opacity: 0}],
      {duration: back ? 480 : 760, easing: "ease-in-out", fill: "forwards"});
    trip.fade.onfinish = () => finishPassage(trip);
  }, options);

  stalled();
  loadFilm(firstShot, first, trip.small);
  firstShot.play().then(() => {
    if (walking !== trip) return;
    if (garage && back) {
      switchChannel(() => { passage.style.opacity = "1"; });
      drawPassage(trip);
      return;
    }
    drawPassage(trip);
    trip.fade = passage.animate([{opacity: 0}, {opacity: 1}],
      {duration: back ? 500 : 310, easing: "ease-in-out", fill: "forwards"});
  }).catch(fallback);
}

for (const link of [...entrances, workLink, work.querySelector('.back'), ...about.querySelectorAll('a[href="#home"]')]) {
  link.addEventListener("click", event => {
    if (!enabled || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    startPassage(link.hash);
  });
}
function skipTransition() {
  sceneSound.stopCues();
  if (walking) finishPassage(walking);
  else finishChannel();
}
skip.addEventListener("click", skipTransition);

motion.addEventListener("click", () => {
  enabled = !enabled;
  updateMotion();
});
deskMotion.addEventListener("click", () => motion.click());
replay.addEventListener("click", () => playSequence("visitors"));
reduced.addEventListener("change", () => {
  enabled = !reduced.matches && !conserve;
  if (!enabled && (walking || channel)) skipTransition();
  updateMotion();
});
document.addEventListener("visibilitychange", updateMotion);
window.addEventListener("hashchange", () => {
  if (channel) cancelChannel();
  if (walking) clearPassage();
  if (projectsDialog.open) {
    navigate(true);
    return;
  }
  const fromTV = !work.hidden && location.hash === projectLink.hash;
  const toTV = !paper.hidden && location.hash === "#work";
  if (enabled && (fromTV || toTV)) {
    switchChannel(() => navigate(true));
  } else if (enabled && (!about.hidden || !work.hidden) && (!location.hash || location.hash === "#home")) {
    startPassage("#home", true);
  } else if (enabled && !landing.hidden && [...entrances, workLink].some(link => link.hash === location.hash)) {
    startPassage(location.hash, true);
  } else {
    navigate(true);
  }
});
window.addEventListener("keydown", event => {
  if (projectsDialog.open || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (walking || channel) {
    if (event.key === "Escape") skipTransition();
    return;
  }
  if (event.key === "Escape" && landing.hidden) location.hash = paper.hidden ? "home" : "work";
  if (landing.hidden) return;
  if (event.key.toLowerCase() === "f") replay.click();
});
navigate(false);

// Units are metres and seconds. Render inside the moving alley frame so the
// foreground rain, street and reflections stay registered on hover and resize.
const animateRain = (() => {
  const canvas = document.querySelector("#rain");
  const ctx = canvas.getContext("2d");
  const wet = document.querySelector("#wet");
  const frame = canvas.parentElement;
  const delay = 15, steady = 15, taper = 10, clear = 30;
  const shower = steady + taper;
  const rand = Math.random;
  const drops = [], splashes = [];
  let exterior = false;
  let depth, timer, animation, started, elapsed = 0, last;
  let prepared = false;
  function prepareRain() {
    if (prepared) return;
    prepared = true;
    for (const image of wet.querySelectorAll("img")) {
      image.src = image.dataset.src;
    }
    const map = new Image();
    map.src = "media/rain-depth.jpg";
    map.decode().then(() => {
      const sample = document.createElement("canvas");
      sample.width = 512;
      sample.height = 288;
      const reader = sample.getContext("2d");
      reader.drawImage(map, 0, 0);
      depth = reader.getImageData(0, 0, 512, 288).data;
    }).catch(() => {}); // Omit distant rain if the depth pass isn't available.
  }

  function visible(u, v, d) {
    if (u < 0 || v < 0 || u >= 2048 || v >= 1152) return false;
    if (!depth) return d < 7;
    return d < depth[((v >> 2) * 512 + (u >> 2)) * 4] * (32 / 255) + .36;
  }

  // Downtown.blend: 22.5 mm lens, 36 mm sensor, -0.07 horizontal shift.
  const pitch = Math.atan(1.65 / 20.52);
  const sin = Math.sin(pitch), cos = Math.cos(pitch);
  const cx = 2048 * .57;
  const scale = (d, z) => 1280 / (d * cos + (z - 1.41) * sin);
  const screenY = (d, z, k) => 576 - ((z - 1.41) * cos - d * sin) * k;
  const sq = x => x * x;

  function reset(p, initial) {
    const d = p.d;
    p.x = Math.max(-2.55, -.38 - .97*d) + rand() *
      (Math.min(2.55, -.38 + .74*d) - Math.max(-2.55, -.38 - .97*d));
    p.z = (1.5 + .59*d) * (initial ? rand() : 1);
    p.speed = 6.8 + rand() * 2.6;
    p.wind = .18 + rand() * .32;
    p.shine = .28 + rand() ** 2;
    p.threshold = rand();
    p.exposure = .009 + rand() * .009;
  }

  function impact(x, d, intensity) {
    if (d < 3.8 || d > 19 || Math.abs(x) > 2.24 || rand() > .62) return;
    const k = scale(d, 0), u = cx + (x + .38) * k, v = screenY(d, 0, k);
    if (!visible(u, v, d)) return;
    splashes.push({u, v, k, d, t: 0, shine: intensity, spread: .35 + rand() * .36,
      speed: .55 + rand() * .65, angle: rand() * Math.PI * 2});
  }

  function spray(dt, amount) {
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      const t = s.t += dt;
      if (t > .38) {
        splashes[i] = splashes[splashes.length - 1];
        splashes.pop();
        continue;
      }
      const strength = amount * s.shine;
      const radius = (.007 + .39 * t) * s.k;
      const aspect = 1.41 / s.d;
      // Low rings spread on the road plane. The dark edge cuts through reflections.
      ctx.lineWidth = .85;
      ctx.globalAlpha = Math.min(.55, strength * sq(1 - t / .38));
      ctx.strokeStyle = "#111";
      ctx.beginPath();
      ctx.ellipse(s.u, s.v + 1, radius, radius * aspect, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#fff";
      ctx.beginPath();
      ctx.ellipse(s.u, s.v, radius, radius * aspect, 0, s.angle, s.angle + 4.7);
      ctx.stroke();
      ctx.globalAlpha = Math.min(.84, strength * Math.max(0, 2 - t * 9));
      for (let j = 0; j < 4; j++) {
        const height = t * (s.speed * (1 - j * .13) - 4.905 * t);
        if (height <= 0) continue;
        const a = s.angle + j * 2.4;
        const r = s.spread * t;
        const size = .62 + .004 * s.k;
        ctx.fillRect(s.u + Math.cos(a)*r*s.k,
          s.v - (height + Math.sin(a)*r*aspect)*s.k, size, size * 1.38);
      }
    }
  }

  function rain(t, dt, amount, density) {
    if (!drops.length) {
      for (let i = 0; i < 2250; i++) {
        const drop = {d: .86 + rand() * 24};
        reset(drop, true);
        drops.push(drop);
      }
    }
    const cut = frame.dataset.cut;
    const pendant = cut !== "visitors" && cut !== "pendant";
    const doorway = cut !== "visitors" && cut !== "door";
    const gust = .22 * Math.sin(t * 1.7) + .13 * Math.sin(t * 3.1);
    // Thin out individual streams. Allow the last splashes .38s to settle.
    ctx.clearRect(0, 0, 2048, 1152);
    ctx.strokeStyle = ctx.fillStyle = "#f6f6f6";
    for (const p of drops) {
      const d = p.d, wind = p.wind + gust;
      p.z -= p.speed * dt;
      p.x += wind * dt;
      const x = p.x, z = Math.max(0, p.z);
      // Overhangs and bin lids intercept water even where we can see underneath.
      const sheltered = x > 1.815 && Math.abs(d - 6.49) < 1.1 && z < 3.1;
      const bin = z < 1.51 && ((x < -1.27 && Math.abs(d - 9.36) < .99) ||
        (x > 1.27 && Math.abs(d - 15.37) < .99) || (x < -1.27 && Math.abs(d - 23.04) < .99));
      if (x > 2.64 || sheltered || bin) {
        reset(p, false);
        continue;
      }
      let light = .11 + .08 / (1 + sq((d - 19) / 6));
      if (pendant && z < 3.93)
        light += .57 / (1 + sq(x + .61) + sq(d - 11.32) + .28 * sq(z - 3.93));
      if (doorway && z < 2.91)
        light += .52 / (1 + sq(x - 2.04) + sq(d - 6.49) + .43 * sq(z - 2.91));
      const strength = smooth((density - p.threshold) / .08 + density);
      if (p.z <= 0) {
        if (strength > 0) impact(x, d, (.16 + light * 1.36) * p.shine * strength);
        reset(p, false);
        continue;
      }
      if (!strength) continue;
      const k = scale(d, z), u = cx + (x + .38) * k, v = screenY(d, z, k);
      if (!visible(u, v, d)) continue;
      const tail = z + p.speed*p.exposure;
      const kt = scale(d, tail);
      ctx.lineWidth = Math.min(3.2, .65 + k * .0023);
      ctx.globalAlpha = Math.min(.76, amount * strength * p.shine * light * Math.min(1, d / 2.8));
      ctx.beginPath();
      ctx.moveTo(cx + (x + .38 - wind*p.exposure)*kt, screenY(d, tail, kt));
      ctx.lineTo(u, v);
      ctx.stroke();
    }
    spray(dt, amount);
  }

  function smooth(x) {
    x = Math.max(0, Math.min(1, x));
    return x*x*(3 - 2*x);
  }

  function tick(now) {
    const t = (now - started) / 1000 - delay;
    if (exterior && t >= -4) prepareRain();
    if (t < 0) {
      timer = setTimeout(() => tick(performance.now()), (exterior && !prepared ? -t - 4 : -t) * 1000);
      return;
    }
    const phase = t % (shower + clear);
    const dt = Math.min(.06, (now - last) / 1000);
    // The weather keeps moving behind the walls, without rendering the alley.
    const amount = smooth(phase / .8);
    const density = 1 - smooth((phase - steady) / (taper - .4));
    sceneSound.setRain(amount * density);
    if (!exterior) {
      timer = setTimeout(() => tick(performance.now()), 90);
      return;
    }
    if (phase < shower) {
      wet.style.opacity = wet.firstElementChild.naturalWidth ? smooth(phase / 4.5) : 0;
      rain(phase, dt, amount, density);
    } else {
      if (drops.length) {
        ctx.clearRect(0, 0, 2048, 1152);
        drops.length = splashes.length = 0;
      }
      wet.style.opacity = 1 - smooth((phase - shower) / 24);
    }
    last = now;
    if (phase < shower) animation = requestAnimationFrame(tick);
    else timer = setTimeout(() => tick(performance.now()), Math.min(100, (shower + clear - phase) * 1000));
  }

  return (active, hidden, outside) => {
    if (!ctx) return;
    if (exterior !== outside || !active || hidden) {
      exterior = outside;
      clearTimeout(timer);
      cancelAnimationFrame(animation);
      if (started != null) elapsed = performance.now() - started;
      started = null;
      if (!active) {
        sceneSound.setRain(0);
        elapsed = 0;
      }
      if (!active || !exterior) {
        drops.length = splashes.length = 0;
        ctx.clearRect(0, 0, 2048, 1152);
        wet.style.opacity = 0;
      }
    }
    if (active && !hidden && started == null) {
      ctx.setTransform(canvas.width / 2048, 0, 0, canvas.height / 1152, 0, 0);
      last = performance.now();
      started = last - elapsed;
      tick(last);
    }
  };
})();

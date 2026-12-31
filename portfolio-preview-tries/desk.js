// Project the insects through the last Blender camera, independent of viewport crop.
const animateDesk = (() => {
  const shade = document.querySelector("#lamp-off");
  const canvas = document.querySelector("#insects");
  const ctx = canvas.getContext("2d");
  const insects = Array.from({ length: 13 }, (_, i) => ({
    phase: i * 2.39996,
    speed: (i % 2 ? 1 : -1) * (1.95 + (i % 6) * .39),
    range: .068 + .018 * (i % 7),
    length: .0043 + .00075 * (i % 5),
  }));
  const sine = Math.sin(23 * Math.PI / 180);
  const cosine = Math.cos(23 * Math.PI / 180);
  let frame, timer, flash;
  let last = 0;

  function glint(t, { phase, speed, range, length }) {
    // The lamp is 1.115 m ahead, .42 m left and .236 m below eye level.
    const a = t * speed + phase + .51 * Math.sin(t * 4.5 + phase);
    const reach = range * (.65 + .35 * Math.sin(.83 * t + phase));
    const dx = 1.115 + reach * Math.cos(a) + .009 * Math.sin(t * 17);
    const dy = .42 + 1.94 * reach * Math.sin(a) + .02 * Math.sin(7 * t + phase);
    const dz = -.267 - reach * (.88 + .62 * Math.sin(1.8 * a + phase)) + .009 * Math.cos(t * 19 + phase);
    const depth = dx * cosine - dz * sine;
    const k = 1280 / depth;
    const x = 1024 - dy * k - 120;
    const y = 576 - (dx * sine + dz * cosine) * k - 200;
    const wing = Math.abs(Math.sin(43 * t + phase));
    const scale = length * k;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(.74 * Math.sin(a) + .34 * Math.cos(t * 9 + phase));
    ctx.scale(scale * (.33 + wing * .72), scale);
    ctx.globalAlpha = .4 + wing * .55;
    ctx.beginPath();
    ctx.ellipse(-.44, -.1, .58, .28, .52, 0, Math.PI * 2);
    ctx.ellipse(.44, -.1, .58, .28, -.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw(now) {
    if (now - last >= 1000 / 30) {
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#fff";
      for (const insect of insects) glint(now / 1000, insect);
    }
    frame = requestAnimationFrame(draw);
  }

  function pulse() {
    if (shade.naturalWidth && shade.animate) {
      sceneSound.cue("relay", .52, .69, .49);
      flash = shade.animate([{opacity: 0}, {opacity: .82, offset: .12},
        {opacity: .15, offset: .46}, {opacity: .36, offset: .72}, {opacity: 0}],
        {duration: 390, easing: "ease-out"});
    }
    timer = setTimeout(pulse, 6500 + Math.random() * 7800);
  }

  return active => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    flash?.cancel();
    if (!active) {
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (ctx) frame = requestAnimationFrame(draw);
    timer = setTimeout(pulse, 4300);
  };
})();

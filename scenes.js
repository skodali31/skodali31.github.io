// One scroll scene per section, each a different kind of motion. Like the fall
// into the Tempo demo (dive.js) they follow the scroll both ways:
//   Projects    each screenshot is a folded map that opens out into its card (fold.js)
//   Experience  the page becomes a trail map and the mountain on it stands up (climb.js)
//   About       the skills lie strewn about, then tidy themselves into the card
//   Contact     the town is dark until its lamps come on, one after another
// This file drives all of them but Experience, which holds the page for a
// moment and so keeps its own time. Each title joins in with its own section.
// With reduced motion, or without this file, everything is simply finished.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement, $ = (s) => document.querySelector(s);
  if (!getComputedStyle(root).getPropertyValue("--night").trim()) return;               // scenes.css didn't arrive
  const arcade = () => root.classList.contains("arcade");
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const ease = (t) => t * t * (3 - 2 * t), smoothed = (t) => ease(clamp(t * 1.2));
  // The arcade moves in frames instead of gliding.
  const frames = (t, n) => (arcade() ? Math.round(t * n) / n : t);
  root.classList.add("scenes");

  // ---- What drives them ----
  // A scene runs from 0 to 1 while a point on its element (at: 0 its top edge,
  // 1 its bottom) travels up the screen between two heights. Near the end of the
  // page, where that point may never get so high, the heights move down to where
  // it does. What is drawn trails the scroll by `lag`, and takes at least `least`
  // seconds however fast the jump. If the scroll stops short past `end`, the
  // scene finishes by itself, and stays so until it is scrolled back that far.
  const list = [];
  const scene = (el, { from, to, at = 0, lag = .1, least = .5, end = .8, draw }) =>
    el && list.push({ el, from, to, at, lag, least, end, draw, now: -1 });
  let raf = 0, last = 0, resting = true, stop = 0;
  const frame = (t) => {
    raf = 0;
    const dt = clamp((t - last) / 1000, .001, .1), H = innerHeight, left = root.scrollHeight - H - scrollY;
    last = t;
    const seen = list.map((s) => s.el.getBoundingClientRect());      // all the reading before any writing
    let busy = false;
    list.forEach((s, i) => {
      const r = seen[i], y = (r.top + r.height * s.at) / H, low = Math.max(0, y - left / H + .02 - s.to);
      let goal = clamp((s.from + low - y) / (s.from - s.to));
      s.done = goal === 1 || (goal > s.end && (s.done || resting));
      if (s.done) goal = 1;
      if (goal === s.now) return;
      const away = r.bottom < -H * .5 || r.top > H * 1.5;
      if (s.now < 0 || away || !s.least) s.now = goal;
      else {
        s.now += clamp((goal - s.now) * (1 - Math.exp(-dt / s.lag)), -dt / s.least, dt / s.least);
        if (Math.abs(goal - s.now) < .002) s.now = goal; else busy = true;
      }
      s.draw(s.now);
    });
    if (busy) kick(t);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const wake = () => { if (!raf) last = performance.now() - 16; kick(); };

  // ---- Titles ----
  // Split into words; a screen reader still gets the title in one piece.
  const words = (h) => {
    const text = h.textContent.trim();
    h.setAttribute("aria-label", text);
    h.textContent = "";
    return text.split(/\s+/).map((word, i, all) => {
      const w = document.createElement("span");
      w.className = "w"; w.textContent = word; w.setAttribute("aria-hidden", "true");
      h.append(w, i < all.length - 1 ? " " : "");
      return w;
    });
  };

  // ---- Projects ----
  // The title is printed on a strip that is folded up like the maps below it:
  // a row of narrow panels, every other one turned the other way.
  const strip = $("#work-title"), name = strip.textContent.trim(), PANELS = 8;
  strip.setAttribute("aria-label", name);
  strip.innerHTML = `<span class="strip" aria-hidden="true"><span class="plain"></span></span>`;
  const roll = strip.firstChild, plain = roll.firstChild;
  plain.textContent = name;
  const panels = Array.from({ length: PANELS }, () => {
    const el = document.createElement("i"), word = document.createElement("b");
    word.textContent = name; el.append(word); roll.append(el);
    return el;
  });
  let across = 0;
  const cut = () => {
    roll.classList.remove("long"); roll.classList.toggle("long", plain.offsetWidth > strip.clientWidth + 24);
    across = plain.offsetWidth / PANELS; panels.forEach((el, i) => { el.style.width = across + .6 + "px"; el.firstChild.style.marginLeft = -i * across + "px"; });
  };
  cut();
  scene(strip, { from: 1, to: .8, at: .5, lag: .045, least: .4, end: .35, draw: (p) => {
    const q = frames(p, 8), a = (1 - q) ** 1.3 * 1.3, w = across * Math.cos(a);     // each panel is this much turned, and so this narrow
    strip.classList.toggle("folded", p < 1); strip.style.setProperty("--deep", Math.sin(a).toFixed(3)); roll.style.setProperty("--paper", Math.min(1, Math.sin(a) * 2.5).toFixed(3));
    roll.style.transform = p < 1 ? `rotateX(${(-42 * smoothed(1 - q)).toFixed(2)}deg) rotateY(${(16 * smoothed(1 - q)).toFixed(2)}deg)` : "";
    if (p < 1) panels.forEach((el, i) => {
      const odd = i % 2;
      el.style.transform = `translate3d(${(i * w).toFixed(2)}px, 0, ${(odd ? across * Math.sin(a) : 0).toFixed(2)}px) rotateY(${((odd ? 1 : -1) * a).toFixed(4)}rad)`;
      el.style.setProperty("--dim", (Math.sin(a) * (odd ? .62 : .1)).toFixed(3));
    });
  } });
  // How each sheet is creased: like a map, like a board, like a quilt.
  const CREASES = [{ cols: 10, rows: 6, angle: 72, turn: 1 }, { cols: 8, rows: 5, angle: 79, turn: -1 }, { cols: 8, rows: 6, angle: 56, turn: 1 }];
  const maps = [...document.querySelectorAll(".work-media")].map((card, i) => {
    const map = window.foldOut?.(card, CREASES[i % 3]);
    if (map) scene(card, { from: 1.04, to: .8, at: .5, lag: .045, least: .45, end: .35, draw: map.draw });       // flat about when all of it is in view
    return map;
  }).filter(Boolean);

  // ---- About ----
  const card = $(".skills"), tags = [...card.querySelectorAll("li")], says = $(".about-text p:last-child");
  const LEAN = [-14, 9, -6, 17, 11, -19, 7, -9, 15, -12, 5, 18, -7, 12, -16, 8];
  const DRIFT = [.2, .8, .45, .1, .65, .3, .9, .5, .75, .15, .55, .35, .85, .25, .6, .4];
  let spots = [], loft = 0;
  const strew = () => {
    const c = card.getBoundingClientRect(), t = says.getBoundingClientRect(), wide = t.right <= c.left;
    const step = arcade() ? 8 : 1, snap = (n) => Math.round(n / step) * step;
    const cols = 4, rows = Math.ceil(tags.length / cols), w = (t.width - 30) / cols, h = (c.bottom - t.bottom - 60) / rows;
    loft = wide ? 18 : 6;
    spots = tags.map((tag, i) => {
      const dx = DRIFT[i], dy = DRIFT[(i + 5) % 16], W = tag.offsetWidth;
      // Beside the card they lie in the empty space under the paragraphs, dealt
      // out of order. Where there is none, they are only knocked crooked.
      const n = (i * 7 + 3) % tags.length;
      const x = wide ? t.left - c.left + (n % cols) * w + dx * Math.max(0, w - W) - tag.offsetLeft : dx * 24 - 12;
      const y = wide ? t.bottom - c.top + 34 + Math.floor(n / cols) * h + dy * Math.max(0, h - tag.offsetHeight) - tag.offsetTop : dy * 14 + 2;
      return { x: snap(x), y: snap(y), r: arcade() ? 0 : LEAN[i] * (wide ? 1 : Math.min(1, 54 / W)) };
    });
  };
  const tidy = (p) => tags.forEach((tag, i) => {
    const { x, y, r } = spots[i];
    const k = 1 - frames(ease(clamp((p - i * .034) / .48)), 7);        // one after another
    const hop = Math.sin(Math.PI * k) * -loft;
    tag.style.transform = k ? `translate(${(x * k).toFixed(1)}px, ${(y * k + hop).toFixed(1)}px) rotate(${(r * k).toFixed(2)}deg)` : "";
  });
  strew();
  scene(card, { from: .86, to: .46, least: .8, draw: tidy });
  const about = $("#about-title"), tumble = words(about);
  const TOSS = [[-6, 20, -13], [4, 38, 7], [22, 14, -8], [44, 34, 14]];                 // x, y, tilt of each word
  scene(about, { from: .98, to: .66, draw: (p) => tumble.forEach((w, i) => {
    const k = 1 - frames(ease(clamp((p - i * .14) / .58)), 5), [x, y, r] = TOSS[i % 4];
    w.style.transform = k ? `translate(${(x * k).toFixed(1)}px, ${(y * k).toFixed(1)}px) rotate(${(arcade() ? 0 : r * k).toFixed(2)}deg)` : "";
  }) });

  // ---- Contact ----
  // The panorama of finish.css (#contact::before) hangs there lit, as always.
  // Over it lies a sheet of darkness, worked out dot by dot so that the two
  // together show the town after dark, even where the panorama fades into the
  // page. Every light that comes on melts a hole in it; then the rest goes too.
  const DARKNESS = `#version 300 es
  precision highp float;
  in vec2 uv; out vec4 o;
  uniform sampler2D uSky;
  uniform vec4 uHang;                                    // width and height of the sheet, left edge and width of the picture, px
  uniform vec3 uTint, uPage, uLamp[7], uLit[7];          // each light: x, y, reach; how far on, its flash, whether its glass is dark before
  uniform vec2 uFade[8];                                 // at this height, so much of the picture is left
  uniform float uDark, uArcade;
  float line(float a, float b, float x) { return clamp((x - a) / max(b - a, 1e-4), 0., 1.); }
  void main() {
    vec2 at = uv * uHang.xy;
    vec3 lit = texture(uSky, vec2((at.x - uHang.z) / uHang.w, uv.y)).rgb, dim = lit * uTint;
    float left = uFade[0].y, dark = uDark; vec4 flash = vec4(0.);
    for (int i = 1; i < 8; i++) left = mix(left, uFade[i].y, line(uFade[i - 1].x, uFade[i].x, uv.y));
    for (int i = 0; i < 7; i++) {
      float far = distance(at, uLamp[i].xy), d = far / uLamp[i].z, g = far / (.032 * uHang.w);
      dim *= mix(vec3(1.), mix(mix(vec3(.29, .32, .44), vec3(.66, .69, .78), line(.28, .47, g)), vec3(1.), line(.47, 1., g)), uLit[i].z);
      // How far it reaches, and the flash as it catches. The arcade has hard edges.
      float hole = 1. - .33 * line(.25, .55, d) - .67 * line(.55, 1., d), f = 1. - .5 * line(0., .3, d) - .34 * line(.3, .55, d) - .16 * line(.55, .75, d);
      if (uArcade > .5) { hole = d < .45 ? 1. : d < .65 ? .67 : d < .85 ? .33 : 0.; f = d < .12 ? 1. : d < .24 ? .6 : d < .4 ? .27 : 0.; }
      dark *= 1. - hole * uLit[i].x;
      flash = mix(flash, vec4(mix(vec3(1., .91, .66), vec3(1., .78, .35), line(0., .3, d)), 1.), f * uLit[i].y);
    }
    vec3 have = mix(uPage, lit, left), want = mix(uPage, mix(lit, dim, dark) * (1. - flash.a) + flash.rgb, left);
    vec3 more = max(1. - want / max(have, .004), (want - have) / max(1. - have, .004));                     // no more cover than it takes
    float a = clamp(max(more.r, max(more.g, more.b)), 0., 1.);
    o = vec4(clamp(want - have * (1. - a), 0., a), a);
  }`;
  const make = (tag, name) => Object.assign(document.createElement(tag), { className: name });
  const contact = $("#contact"), town = make("div", "town"), night = make("canvas", "night"), mark = make("i", "lamp-line");
  town.setAttribute("aria-hidden", "true");
  night.width = night.height = 1; night.hidden = true;
  town.append(night, mark);                             // (the mark: how high the lamps hang, for the scroll to measure)
  contact.prepend(town);
  // Left to right, as fractions of the picture: x, y, reach. The four street
  // lamps (true: painted lit, so their glass is darkened until they come on)
  // and, between them, the clock tower, the bridge and the stadium board.
  const LIGHTS = [[.049, .635, .11, true], [.215, .5, .15], [.298, .635, .11, true], [.5, .62, .16], [.692, .635, .11, true], [.885, .46, .13], [.959, .635, .11, true]]
    .map(([x, y, r, lamp]) => ({ x, y, r, lamp, on: false, glow: 0, flash: 1 }));
  const BEAT = [[0, 0], [.2, .7], [.32, .58], [.44, .64], [1, 0]];                     // a lamp flickers once before it burns
  const beat = (t) => {
    const i = BEAT.findIndex(([at]) => at > t), [a, from] = BEAT[i - 1] ?? BEAT[4], [b, to] = BEAT[i] ?? BEAT[4];
    return from + (to - from) * frames(1 - (1 - (t - a) / (b - a || 1)) ** 3, 4);
  };
  let gl, u = null, sky = null, asked = "", W = 0, w = 0, h = 0, left = 0, fade = [], shown = LIGHTS;
  let dark = 1, at = -1, near = false, stale = true, burning = 0, since = 0;
  const begin = () => {                                 // once Contact comes near
    if (gl === undefined) gl = night.getContext("webgl2", { alpha: true, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
    if (!gl || gl.isContextLost()) return false;
    const prog = gl.createProgram();
    [[gl.VERTEX_SHADER, "#version 300 es\nin vec2 v; out vec2 uv; void main() { uv = v; gl_Position = vec4(v.x * 2. - 1., 1. - v.y * 2., 0., 1.); }"], [gl.FRAGMENT_SHADER, DARKNESS]]
      .forEach(([type, text]) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); });
    gl.bindAttribLocation(prog, 0, "v"); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) gl = null; return false; }
    u = new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(prog, k)) });
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return true;
  };
  const hang = () => {                                  // how the panorama hangs
    const css = getComputedStyle(contact, "::before"), [across, up] = css.backgroundSize.split(" "), tall = town.clientHeight;
    W = town.clientWidth; h = tall * parseFloat(up) / 100; w = across === "auto" ? h * 3 : W * parseFloat(across) / 100;
    left = (W - w) * parseFloat(css.backgroundPosition) / 100;
    fade = [...(css.maskImage || "").matchAll(/(rgba?\([^)]*\)|[a-z]+) ([\d.]+)%/g)]
      .map(([, tone, y]) => [clamp(1 - (1 - y / 100) * tall / h), tone === "transparent" ? 0 : +(tone.match(/[\d.]+/g)?.[3] ?? 1)]).slice(0, 8);
    while (fade.length < 8) fade.push(fade.at(-1) ?? [0, 1]);
    shown = LIGHTS.filter((l) => { const x = left + l.x * w, r = l.r * w; return x > -r * .5 && x < W + r * .5; });
    mark.style.top = tall - h + LIGHTS[0].y * h + "px"; night.style.height = h + "px";
    stale = true;
    const url = css.backgroundImage.match(/url\("?(.*?)"?\)/)?.[1];
    if (url && url !== asked) {                         // the same picture once more, unpacked on the side
      asked = url;
      fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((map) => { if (asked === url) { sky = map; stale = true; light(); } }, () => {});
    }
    light();
  };
  const light = () => {
    night.hidden = !near || !sky || (at === 1 && !burning) || !(u || begin());
    if (night.hidden) { if (night.width > 1) night.width = night.height = 1; stale = true; return; }         // give the memory back
    if (stale) {                                        // no more dots than the picture has
      stale = false;
      night.width = Math.ceil(W * Math.min(devicePixelRatio || 1, sky.width / w)); night.height = Math.ceil(h * Math.min(devicePixelRatio || 1, sky.height / h));
      gl.viewport(0, 0, night.width, night.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, sky);
      const rgb = (tone) => tone.match(/[\d.]+/g).slice(0, 3).map((n) => n / 255);
      gl.uniform3fv(u.uTint, rgb(getComputedStyle(town).color)); gl.uniform3fv(u.uPage, rgb(getComputedStyle(document.body).backgroundColor));
      gl.uniform4f(u.uHang, W, h, left, w); gl.uniform1f(u.uArcade, arcade() ? 1 : 0);
      gl.uniform2fv(u["uFade[0]"], fade.flat()); gl.uniform3fv(u["uLamp[0]"], LIGHTS.flatMap((l) => [left + l.x * w, l.y * h, l.r * w]));
    }
    gl.uniform1f(u.uDark, dark);
    gl.uniform3fv(u["uLit[0]"], LIGHTS.flatMap((l) => [1 - (1 - l.glow) ** 3, l.flash < 1 ? l.glow * beat(l.flash) : 0, +!!l.lamp]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const burn = (t) => {
    const dt = clamp(t - since, 1, 50); since = t; burning = 0;
    LIGHTS.forEach((l) => {
      l.glow = clamp(l.glow + (l.on ? dt : -dt) / (arcade() ? 1 : 400)); l.flash = Math.min(1, l.flash + dt / (arcade() ? 500 : 800));
      if (l.flash < 1 || l.glow !== +l.on) burning = 1;
    });
    light();
    if (burning) burning = requestAnimationFrame(burn);
  };
  hang();
  new IntersectionObserver(([e]) => { near = e.isIntersecting; light(); }, { rootMargin: "35%" }).observe(contact);
  night.addEventListener("webglcontextlost", (e) => { e.preventDefault(); u = null; light(); });
  night.addEventListener("webglcontextrestored", light);
  scene(mark, { from: 1.02, to: .82, least: 1.2, draw: (p) => {
    const still = at < 0 || !near;                      // nobody saw it change
    at = p; dark = 1 - frames(ease(clamp((p - .2) / .8)), 5);
    LIGHTS.forEach((l) => {
      const i = shown.indexOf(l), on = i >= 0 && p > .12 + .7 * (i / shown.length);
      if (on && !l.on) l.flash = 0;
      l.on = on;
      if (still) { l.glow = +on; l.flash = 1; }
    });
    if (still) light();
    else if (!burning) { since = performance.now() - 16; burning = requestAnimationFrame(burn); }
  } });
  const hello = $("#contact-title"), lamps = words(hello);
  scene(hello, { from: .96, to: .62, draw: (p) => {
    lamps.forEach((w, i) => w.style.setProperty("--lit", frames(ease(clamp((p - i * .16) / .4)), 3).toFixed(3)));
    hello.classList.toggle("in", p === 1);
  } });

  // ---- Keep up with the page ----
  const measure = () => { cut(); maps.forEach((m) => m.measure()); strew(); hang(); list.forEach((s) => s.now >= 0 && s.draw(s.now)); wake(); };
  addEventListener("scroll", () => {
    resting = false; clearTimeout(stop);
    stop = setTimeout(() => { resting = true; wake(); }, 160);
    wake();
  }, { passive: true });
  let was = "";
  addEventListener("resize", () => {                    // (a phone's address bar sliding away is a resize too)
    const is = [root.clientWidth, town.clientHeight, devicePixelRatio].join();
    if (is === was) wake(); else { was = is; measure(); }
  });
  addEventListener("restyle", measure);
  new MutationObserver(measure).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", measure);
  addEventListener("load", measure);
  document.fonts?.ready.then(measure);
  addEventListener("beforeprint", () => list.forEach((s) => s.draw(1)));               // on paper, everything is finished
  addEventListener("afterprint", measure);
  wake();
})();

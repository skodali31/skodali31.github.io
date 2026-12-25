// First light. The projects arrive as one sheet of paper with everything on it
// pressed into it, under a sun that is only just up. As a project comes into view
// the sun climbs: its long shadows draw in, and the ink soaks into the relief,
// until the page is simply lit. (At night it is the moon, and in the arcade a
// pixel sunrise.) Only the light moves.
//
// The page itself is never touched: one canvas lies over the section, covers what
// the light has not reached yet, and is empty everywhere else. So with reduced
// motion, without WebGL 2 or without this file, the section is just there.
(() => {
  const root = document.documentElement, work = document.querySelector("#work");
  const token = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  if (!work || matchMedia("(prefers-reduced-motion: reduce)").matches || !token("--dusk-shade")) return;       // (or light.css didn't arrive)
  const sheet = document.createElement("div"), canvas = sheet.appendChild(document.createElement("canvas"));
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false });
  if (!gl) return;
  sheet.className = "first-light"; sheet.hidden = true; sheet.setAttribute("aria-hidden", "true");
  const arcade = () => root.classList.contains("arcade");
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

  const TURN = 1.12;                                       // where the shadows fall: this far (radians) below straight right
  const SLOW = .9, QUICK = .45;                            // seconds for one project's sunrise: by itself, and at the least when scrolled through
  const START = .88, PEEK = .96;                           // how far up the screen (1 is its bottom) a project is when its sun rises, and when it does if the scroll stops there
  const LAG = .5;                                          // how much later the light gets to the bottom of a project than to its top
  const REACH = 230;                                       // the longest shadow, in CSS pixels

  // ---- Shaders ----
  const TO_SUN = `const vec2 SUN = vec2(${(-Math.cos(TURN)).toFixed(4)}, ${(-Math.sin(TURN)).toFixed(4)});`;
  const FULL = "#version 300 es\nout vec2 vUv;void main(){vUv=vec2(gl_VertexID%2,gl_VertexID/2)*2.;gl_Position=vec4(vUv*2.-1.,0.,1.);}";
  const HEAD = "#version 300 es\nprecision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uPic;uniform vec2 uPx;\n";
  // Slopes are kept as their root, so that the faintest ones survive in 8 bits, with 0 falling exactly on a step.
  const SLOPE = `float keep(float s, float most) { return (128. + 127. * sign(s) * sqrt(min(1., abs(s) / most))) / 255.; }
  float slope(float v, float most) { v = (v * 255. - 128.) / 127.; return v * abs(v) * most; }\n`;
  // The flat print becomes a relief: big type (red), small type and pictures (green) and plates (blue), each rounded off its own way.
  const ROUND = HEAD + `uniform vec3 uWide;
  void main() {
    vec3 sum = texture(uPic, vUv).rgb, all = vec3(1.);
    for (float i = 1.; i < 8.; i++) { vec3 w = exp(-i * i / (2. * uWide * uWide)); sum += w * (texture(uPic, vUv + uPx * i).rgb + texture(uPic, vUv - uPx * i).rgb); all += 2. * w; }
    o = vec4(sum / all, 1.);
  }`;
  // For every spot: how it leans toward the sun, and how high the sun must be to reach it. The sun
  // only ever climbs, so working that out once gives every shadow, long or short, for one lookup.
  const RELIEF = HEAD + TO_SUN + SLOPE + `
  vec2 high(vec2 p, float far) { vec3 t = textureLod(uPic, p, far).rgb; return vec2(8. * (t.r + t.b), .5 * t.g); }        // big things, small things
  void main() {
    vec2 h = high(vUv, 0.), up = vec2(0.), x = vec2(uPx.x, 0.), y = vec2(0., uPx.y); float d = .8;
    vec2 lean = -.5 * (SUN.x * (high(vUv + x, 0.) - high(vUv - x, 0.)) + SUN.y * (high(vUv + y, 0.) - high(vUv - y, 0.)));
    for (int i = 0; i < 180; i++) { up = max(up, (high(vUv + SUN * d * uPx, log2(max(1., d * .035))) * .86 - h) / d); d += max(.9, d * .016); if (d > ${REACH}.) break; }
    o = vec4(keep(lean.x, 3.), keep(lean.y, 1.), sqrt(atan(up) / 1.5708));
  }`;
  // The grain of the paper, as one tile that repeats: felt, fibres, and slow unevenness for the ink.
  const GRAIN = HEAD + TO_SUN + SLOPE + `
  float dice(vec2 i, float n, float k) { i = mod(i, n); vec3 p = fract(vec3(i.xyx) * vec3(.1031, .1030, .0973) + k); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float felt(vec2 u, float n) { u *= n; vec2 i = floor(u), f = u - i; f = f * f * (3. - 2. * f);
    return mix(mix(dice(i, n, 0.), dice(i + vec2(1, 0), n, 0.), f.x), mix(dice(i + vec2(0, 1), n, 0.), dice(i + 1., n, 0.), f.x), f.y); }
  float fibres(vec2 u, float n) {
    u *= n; vec2 i = floor(u); float h = 0.;
    for (float y = -1.; y < 2.; y++) for (float x = -1.; x < 2.; x++) for (float k = 1.; k < 3.; k++) {
      vec2 c = i + vec2(x, y); float a = dice(c, n, k) * 6.283, size = .35 + .6 * dice(c, n, k + 4.);
      vec2 q = u - c - vec2(dice(c, n, k + 8.), dice(c, n, k + 12.)); q = vec2(cos(a) * q.x + sin(a) * q.y, cos(a) * q.y - sin(a) * q.x);
      q.y -= (dice(c, n, k + 16.) - .5) * 1.6 * q.x * q.x;
      h = max(h, smoothstep(.045, 0., abs(q.y)) * smoothstep(size, size * .5, abs(q.x)));
    }
    return h;
  }
  float high(vec2 u) { return felt(u, 230.) * .8 + felt(u, 120.) * 1.1 + felt(u, 52.) * .9 + fibres(u, 15.) * .3; }
  void main() {
    float slow = felt(vUv, 9.) * .6 + felt(vUv, 23.) * .4;
    o = vec4(keep((high(vUv - SUN * uPx) - high(vUv + SUN * uPx)) * .5, 1.), slow, clamp(high(vUv) / 3.2, 0., 1.), 1.);
  }`;
  const ROWS = `#version 300 es
  in vec3 aAt; uniform vec4 uView; out vec2 vAt; out float vDay;      // uView: width, and the canvas's top and height on the sheet
  void main() { vAt = aAt.xy; vDay = aAt.z; gl_Position = vec4(aAt.x / uView.x * 2. - 1., 1. - (aAt.y - uView.y) / uView.z * 2., 0., 1.); }`;
  const LIGHT = `#version 300 es
  precision highp float;
  in vec2 vAt; in float vDay; out vec4 o;
  uniform sampler2D uRelief, uGrain; uniform vec4 uMap, uView; uniform float uPix, uTile, uWet;
  uniform vec3 uPaper, uDuskShade, uDuskLit, uGlow, uDawnShade, uDawnLit;` + SLOPE + `
  void main() {
    vec2 at = uPix > .5 ? (floor(gl_FragCoord.xy) + .5) * vec2(3., -3.) + vec2(0., uView.y + uView.z) : vAt, q = (at - uMap.xy) / uMap.zw;
    float day = clamp(vDay, 0., 1.), left = 1. - day;
    vec4 m = q == clamp(q, 0., 1.) ? texture(uRelief, q) : vec4(128. / 255., 128. / 255., 0., 0.), g = texture(uGrain, at / uTile), wide = texture(uGrain, at / uTile / 5.3);
    // How long a shadow is for its height. It shortens evenly, as the eye would have it. For small
    // things the sun is quicker, so their relief is gone by the time their ink is in.
    vec2 tall = 25. * pow(vec2(left, max(0., 1. - day * 1.9)), vec2(1.55)), sun = 1. / max(tall, .02);
    vec2 need = tan(min(vec2(1.55), m.ba * m.ba * 1.5708)), open = smoothstep(need * .84 - .004, need * 1.16 + .004, sun);
    float grit = uPix > .5 ? 0. : slope(g.r, 1.) * .024;
    float r = max(0., 1. + (slope(m.r, 3.) + grit) / sun.x + slope(m.g, 1.) / sun.y) * open.x * open.y;
    r *= mix(1., 1.06 - .24 * at.x / uView.x, left);                   // the sun's own side of the sheet gets more of it
    vec3 shade = mix(mix(uDuskShade, uDawnShade, smoothstep(0., .55, day)), uPaper, smoothstep(.4, 1., day));
    vec3 lit = mix(mix(uDuskLit, uDawnLit, smoothstep(0., .5, day)), uPaper, smoothstep(.5, 1., day)), glow = mix(uGlow, uPaper, smoothstep(.5, 1., day));
    // A shadow is deepest at the foot of what casts it, and thins out toward its tip as the sky gets in.
    vec2 out2 = clamp(sun / max(need, vec2(1e-4)), 0., 1.); float far = min(mix(1., out2.x, step(sun.x, need.x * 1.16)), mix(1., out2.y, step(sun.y, need.y * 1.16)));
    shade = mix(shade, lit, .62 * pow(far, 1.4) * step(uPix, .5));
    shade *= 1. + grit * 5. * left;
    float low = min(r, 1.), top = max(0., r - 1.); top /= top + 3.;
    if (uPix > .5) {                                                   // two inks and a checkerboard, as an 8-bit game would do it
      ivec2 c = ivec2(gl_FragCoord.xy) & 3; float grid = (float((((c.x ^ c.y) & 1) << 3) | ((c.y & 1) << 2) | (((c.x ^ c.y) & 2)) | ((c.y & 2) >> 1)) + .5) / 16.;
      low = step(grid, low); top = step(.4, top);
    }
    vec3 c = mix(mix(shade, lit, low), glow, top);
    float wet = ((wide.g - .5) * .2 + (g.b - .5) * .1) * uWet, ink = smoothstep(.05, .22, day - wet * smoothstep(0., .3, left));
    if (uPix > .5) ink = step(.17, day);
    // Where the ink is in, the page below shows through this, lit by the same light. Where it isn't, this is all there is.
    vec3 by = c / uPaper, more = (c - uPaper) / (1. - uPaper);
    float a = clamp(max(1. - ink * min(1., min(by.r, min(by.g, by.b))), max(more.r, max(more.g, more.b))), 0., 1.);
    o = vec4(max(vec3(0.), c - (1. - a) * uPaper), a);
  }`;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, "aAt"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn("first light:", gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s))); return null; }
    const at = {}, set = (name, ...v) => gl[`uniform${v.length}f`](at[name] ??= gl.getUniformLocation(p, name), ...v);
    return { use: () => gl.useProgram(p), set, pick: (name, n) => gl.uniform1i(at[name] ??= gl.getUniformLocation(p, name), n) };
  };
  const texture = (w, h, src, repeat) => {
    const t = gl.createTexture(), wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.bindTexture(gl.TEXTURE_2D, t);
    src ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src) : gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    for (const [k, v] of [["MIN_FILTER", gl.LINEAR], ["MAG_FILTER", gl.LINEAR], ["WRAP_S", wrap], ["WRAP_T", wrap]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], v);
    return t;
  };
  const board = gl.createFramebuffer(), rows = gl.createBuffer(), plain = gl.createVertexArray(), strip = gl.createVertexArray();
  const render = (to, w, h, y = 0, tall = h) => {          // fills a texture, or a band of it
    gl.bindFramebuffer(gl.FRAMEBUFFER, board); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
    gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, w, tall);
    gl.bindVertexArray(plain); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  // ---- The print: what stands on the page, and how high it is pressed ----
  const range = document.createRange(), spare = document.createElement("canvas");
  const print = (x, el, o) => {
    const st = getComputedStyle(el), b = el.getBoundingClientRect(), r = [b.left - o.left, b.top - o.top, b.width, b.height];
    if (st.display === "none" || st.visibility === "hidden" || /^(cta|glare|sheet|first-light)/.test(el.className)) return;       // (those only show under the mouse)
    const plate = (high, grow = 0) => { x.fillStyle = `rgb(0 0 ${high})`; x.beginPath(); x.roundRect(r[0] - grow, r[1] - grow, r[2] + 2 * grow, r[3] + 2 * grow, Math.min(parseFloat(st.borderTopLeftRadius) || 0, r[3] / 2) + grow); x.fill(); };
    if (el.tagName === "svg") return el.classList.contains("mark") ? (x.fillStyle = "rgb(0 0 90)", x.beginPath(), x.roundRect(...r, arcade() ? 0 : r[2] / 4), x.fill()) : undefined;
    if (el.classList.contains("work-media")) plate(60);
    else if (el.classList.contains("shot")) plate(125);
    else if (el.tagName === "LI") plate(38);
    else if (el.tagName === "IMG" && el.complete && el.naturalWidth) {
      // A picture is pressed too: its lines and lettering stand up from its ground, whichever of the two is the darker.
      const c = spare, k = c.getContext("2d", { willReadFrequently: true }); c.width = c.height = 8;
      k.drawImage(el, 0, 0, 8, 8); const px = k.getImageData(0, 0, 8, 8).data; let sum = 0; for (let i = 1; i < px.length; i += 4) sum += px[i] / 64;
      c.width = Math.ceil(r[2] * 1.3); c.height = Math.ceil(r[3] * 1.3); k.drawImage(el, 0, 0, c.width, c.height);
      if (sum > 128) { k.globalCompositeOperation = "difference"; k.fillStyle = "#fff"; k.fillRect(0, 0, c.width, c.height); }
      k.globalCompositeOperation = "multiply"; k.fillStyle = "#080"; k.fillRect(0, 0, c.width, c.height); x.drawImage(c, ...r); c.width = c.height = 1; return;
    }
    x.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; x.fillStyle = el.closest("h2") ? "#f00" : el.closest("h3, .stat-num") ? "rgb(100 0 0)" : "#0f0";
    const m = x.measureText("x"), rise = m.fontBoundingBoxAscent, tall = rise + m.fontBoundingBoxDescent;
    const put = (text, q) => q?.width && x.fillText(text, q.left - o.left, q.top - o.top + (q.height - tall) / 2 + rise);
    if (el.className === "dg") return void put(el.dataset.digit, b);                      // one reel of a rolling number
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) continue;
      const write = (a, z) => {
        range.setStart(node, a); range.setEnd(node, z); const q = range.getClientRects();
        if (z - a > 1 && (parseFloat(st.letterSpacing) || q.length > 1)) for (let k = a; k < z; k++) write(k, k + 1); else put(node.data.slice(a, z), q[0]);
      };
      for (const w of node.data.matchAll(/\S+/g)) write(w.index, w.index + w[0].length);
    }
    for (const child of el.children) print(x, child, o);
  };

  // ---- The sheet ----
  const tools = {}; let relief = null, grain = null, map = null, units = [], W = 0, H = 0, ready = false, job = 0, paper = {};
  const wait = (ms) => new Promise((f) => setTimeout(f, ms)), next = () => new Promise(requestAnimationFrame);
  const dress = () => {                                    // the colours of the light, from the theme, and how unevenly the ink takes
    const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    for (const [name, from] of Object.entries({ uPaper: "--bg", uDuskShade: "--dusk-shade", uDuskLit: "--dusk-lit", uGlow: "--glow", uDawnShade: "--dawn-shade", uDawnLit: "--dawn-lit" })) {
      c.fillStyle = token(from); c.fillRect(0, 0, 1, 1); paper[name] = [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => clamp(v / 255, .004, .996));
    }
    paper.uWet = [parseFloat(token("--wet")) || 0];
  };
  const lay = () => {                                      // where the projects are; on a phone each picture and each text has its own sunrise
    const r = work.getBoundingClientRect(), at = (el) => { const q = el.getBoundingClientRect(); return { top: q.top - r.top, end: q.bottom - r.top, work: el.closest(".work") }; };
    W = root.clientWidth; H = Math.ceil(r.height); Object.assign(sheet.style, { left: `${-r.left}px`, width: `${W}px` });
    units = [...work.querySelectorAll(".work")].flatMap((w) => {
      const [m, b] = [".work-media", ".work-body"].map((s) => at(w.querySelector(s)));
      return b.top >= m.end ? [m, { ...b, quick: 1.4 }] : [{ ...m, top: Math.min(m.top, b.top), end: Math.max(m.end, b.end) }];
    });
    units[0].top = at(work.querySelector(".section-title")).top; units.at(-1).end = H;
    units.forEach((u, i) => { const gap = i ? u.top - units[i - 1].end : 0; u.from = i ? u.top - gap / 2 : 0; u.mix = Math.max(26, gap * .9); u.day = 1; u.work.classList.remove("pressed"); });
    units.forEach((u, i) => { u.to = units[i + 1]?.from ?? H; });
  };
  const press = async () => {                              // done bit by bit, well before the visitor gets there
    const me = ++job; ready = false; sheet.hidden = true;
    while (document.readyState !== "complete" || root.classList.contains("intro")) await wait(300);         // the page itself comes first
    if (me !== job) return;
    const pictures = [...work.querySelectorAll(".work-media img")]; pictures.forEach((i) => { i.loading = "eager"; });
    await Promise.all([document.fonts.ready, ...pictures.map((i) => i.decode().catch(() => {}))]);
    if (me !== job || !work.offsetHeight) return;
    for (const [name, ...code] of [["round", FULL, ROUND], ["relief", FULL, RELIEF], ["grain", FULL, GRAIN], ["light", ROWS, LIGHT]]) if (!tools[name]) { if (!(tools[name] = program(...code))) return; await next(); }
    if (me !== job) return;
    lay(); const c = work.querySelector(".works").getBoundingClientRect(), x0 = Math.max(0, c.left - 24), w = Math.min(W, c.right + REACH) - x0;
    const s = Math.min(arcade() ? 1 : 1.5, devicePixelRatio, Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)) / Math.max(w, H), Math.sqrt(3.2e6 / w / H)), size = [Math.round(w * s), Math.round(H * s)];
    const pic = document.createElement("canvas"), x = pic.getContext("2d", { alpha: false }); [pic.width, pic.height] = size;
    x.scale(size[0] / w, size[1] / H); x.globalCompositeOperation = "lighter";
    for (const el of [work.querySelector(".section-title"), ...work.querySelectorAll(".work, .more")]) { print(x, el, { left: x0, top: work.getBoundingClientRect().top }); await next(); if (me !== job) return; }
    const flat = texture(...size, pic), half = texture(...size), px = [1 / size[0], 1 / size[1]]; pic.width = pic.height = 1;
    gl.activeTexture(gl.TEXTURE0); tools.round.use(); tools.round.pick("uPic", 0); tools.round.set("uWide", 1. * s, .42 * s, .7 * s);
    gl.bindTexture(gl.TEXTURE_2D, flat); tools.round.set("uPx", px[0], 0); render(half, ...size);
    gl.bindTexture(gl.TEXTURE_2D, half); tools.round.set("uPx", 0, px[1]); render(flat, ...size);
    gl.bindTexture(gl.TEXTURE_2D, flat); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const made = texture(...size), BANDS = 16;
    for (let i = 0; i < BANDS && me === job; i++) {
      const y = Math.floor(size[1] * i / BANDS); tools.relief.use(); tools.relief.pick("uPic", 0); tools.relief.set("uPx", px[0] * s, px[1] * s);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, flat); render(made, ...size, y, Math.floor(size[1] * (i + 1) / BANDS) - y); await next();
    }
    gl.deleteTexture(flat); gl.deleteTexture(half);
    if (me !== job) return gl.deleteTexture(made);
    if (!grain) { grain = texture(512, 512, null, true); tools.grain.use(); tools.grain.set("uPx", 1 / 512, 1 / 512); render(grain, 512, 512); }
    if (relief) gl.deleteTexture(relief);
    relief = made; map = [x0, 0, w, H]; dress(); ready = true; dawn(); wake();
  };
  // Only what is still below the screen goes back to first light. Nothing anyone has seen is ever covered.
  const dawn = () => {
    const top = work.getBoundingClientRect().top;
    for (const u of units) if (u.day === 1 && top + u.top > innerHeight + 8) { u.day = 0; u.up = false; u.work.classList.add("pressed"); }
  };

  // ---- The light ----
  const dayAt = (y) => {
    let day = 1;
    units.forEach((u, i) => { const own = clamp(u.day * (1 + LAG) - LAG * clamp((y - u.from) / (u.to - u.from))); day = i ? day + (own - day) * smooth(u.from - u.mix, u.from + u.mix, y) : own; });
    day = 1 - (1 - day) * smooth(0, units[0].top, y) * smooth(0, 150, H - y);            // at both ends the sheet runs out into the lit page
    return arcade() ? Math.round(day * 12) / 12 : day;
  };
  const draw = (top) => {
    const V = innerHeight, tall = Math.min(H, Math.ceil(V * 1.22)), scale = arcade() ? 1 / 3 : Math.min(devicePixelRatio, 1.5, Math.sqrt(2.8e6 / W / tall));
    const from = Math.round(clamp(-top - V * .04, 0, H - tall)), STEP = arcade() ? 9 : 12, n = Math.ceil(tall / STEP), at = new Float32Array((n + 1) * 6);
    let a = -1, z = -1;
    for (let i = 0; i <= n; i++) { const y = from + i * STEP, day = dayAt(y); at.set([0, y, day, W, y, day], i * 6); if (day < 1) { if (a < 0) a = i; z = i; } }
    if (a < 0 || top > V * 1.4 || top + H < 0) { sheet.hidden = true; if (a < 0) canvas.width = canvas.height = 1; return; }        // all lit, or nowhere near
    const size = [Math.round(W * scale), Math.round(tall * scale)];
    if (canvas.width !== size[0] || canvas.height !== size[1]) { [canvas.width, canvas.height] = size; canvas.style.height = `${tall}px`; }
    canvas.style.transform = `translateY(${from}px)`; sheet.hidden = false;
    gl.viewport(0, 0, ...size); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const l = tools.light; l.use(); l.pick("uRelief", 0); l.pick("uGrain", 1); l.set("uMap", ...map); l.set("uView", W, from, tall, 0); l.set("uPix", +arcade()); l.set("uTile", 512 / 1.5);
    for (const k in paper) l.set(k, ...paper[k]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, grain); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, relief);
    gl.bindVertexArray(strip); gl.bindBuffer(gl.ARRAY_BUFFER, rows); gl.bufferData(gl.ARRAY_BUFFER, at, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    a = Math.max(0, a - 1); z = Math.min(n, z + 1); gl.drawArrays(gl.TRIANGLE_STRIP, a * 2, (z - a + 1) * 2);
  };
  // A sunrise follows the scroll, and once a project is well in view it goes on by itself, so nobody waits for it.
  let raf = 0, last = 0, resting = true, stop = 0, spent = false;
  const frame = (t) => {
    raf = 0;
    const dt = clamp((t - last) / 1000, .001, .1), top = work.getBoundingClientRect().top, V = innerHeight; last = t;
    if (!ready) { if (spent && top > V) { spent = false; press(); } return; }
    // Once it is all lit and well behind the visitor, the relief gives its memory back. It is pressed anew if they return to the top.
    if (top + H < -V * .5) { for (const u of units) { u.day = 1; u.work.classList.remove("pressed"); } gl.deleteTexture(relief); relief = null; ready = false; spent = true; sheet.hidden = true; canvas.width = canvas.height = 1; return; }
    let busy = false;
    if (top > V * 1.05) dawn();                            // back above the section: the next visit gets a new morning
    units.forEach((u, i) => {
      if (u.day === 1) return;
      const y = (top + u.top) / V, goal = clamp((.75 - y) / .5);
      if (y < START || (resting && y < PEEK)) u.up = true;
      if (top + u.end < 0) u.day = 1;
      else if (!i || units[i - 1].day > .15) {
        const pace = Math.max(u.up ? (u.quick ?? 1) / SLOW : 0, goal > u.day ? Math.min((goal - u.day) / .1, 1 / QUICK) : 0);
        u.day = Math.min(1, u.day + pace * dt); busy ||= pace > 0 && u.day < 1;
      } else busy ||= u.up;
    });
    for (const w of new Set(units.map((u) => u.work))) w.classList.toggle("pressed", units.some((u) => u.work === w && u.day < 1));
    draw(top); if (busy) kick();
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const wake = () => { if (!raf) last = performance.now() - 16; kick(); };

  // ---- When ----
  work.append(sheet);
  addEventListener("scroll", () => { resting = false; clearTimeout(stop); stop = setTimeout(() => { resting = true; wake(); }, 300); wake(); }, { passive: true });
  let was = "", later = 0;
  const again = () => { clearTimeout(later); later = setTimeout(press, 250); };
  new ResizeObserver(() => { const is = [root.clientWidth, work.offsetHeight, devicePixelRatio].join(); if (is !== was) { was = is; ready = false; sheet.hidden = true; again(); } }).observe(work);
  addEventListener("resize", wake);
  addEventListener("restyle", () => { ready = false; sheet.hidden = true; again(); });
  const recolour = () => { if (ready) { dress(); wake(); } };
  new MutationObserver(recolour).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", recolour);
  work.addEventListener("focusin", (e) => { for (const u of units) if (u.work === e.target.closest(".work")) u.day = 1; wake(); });       // the keyboard never waits for the sun
  canvas.addEventListener("webglcontextlost", () => { ready = false; job = NaN; sheet.remove(); units.forEach((u) => u.work.classList.remove("pressed")); });       // then the page is simply lit
})();

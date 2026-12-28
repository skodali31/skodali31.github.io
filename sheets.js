// My Custom Claude Skills, told with sheets of paper.
//   make-it-100x      one gold sheet is 0.04 seconds, how long a caption fix takes now. The row
//                     beside it is the 220 seconds it used to take, at the same scale: 5,500
//                     sheets, and every one of them is really drawn.
//   website-builder   the row sinks away, and its first four sheets and the gold one are cut
//                     into the five layers of a web page, which make sense once they line up.
// Then only their outlines are left, for the map that Experience opens with (climb.js).
//
// html.sheets is set in the head when the browser can do this and motion is
// allowed. If anything fails the class comes off and the plain section is back.
(() => {
  const html = document.documentElement;
  if (!html.classList.contains("sheets")) return;
  const run = document.querySelector(".sheet-run"), stage = run.querySelector(".sheet-stage"), list = run.querySelector(".sheet-list"), items = [...list.children];
  const beats = items.flatMap((li) => [...li.querySelectorAll(".sheet-beat")]);      // each skill tells its story in two parts
  const canvas = Object.assign(document.createElement("canvas"), { className: "sheet-land", width: 1, height: 1 });
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
  let alive = true, over = null;
  const giveUp = () => {
    alive = false; html.classList.remove("sheets"); run.classList.remove("tight"); canvas.remove(); over?.remove();
    [...items, ...beats].forEach((el) => { el.classList.remove("on", "seen"); el.style.opacity = ""; });
  };
  if (!gl || getComputedStyle(stage).position !== "sticky") return giveUp();      // no WebGL 2, or sheets.css didn't arrive

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const out = (t) => 1 - (1 - t) ** 3;
  const inArcade = () => html.classList.contains("arcade");

  // ---- The shaders ----
  const ROW_X = -1.35, GAP = .3, SHEETS = 5500, SECONDS = 220;
  const VERT = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aV;                         // a corner of the slab
  layout(location=1) in vec3 aN;
  layout(location=2) in vec4 iAt;                        // where its middle is, and how round its corners are
  layout(location=3) in vec4 iBig;                       // half its size, and whether it still stands in the row
  layout(location=4) in vec3 iInk;
  uniform mat4 uCam, uSunCam; uniform float uRow, uCount, uSink; uniform vec3 uRamp[5];
  out vec3 vP, vInk, vOn, vN; flat out vec3 vBig; flat out float vRound, vQueue;
  vec3 ramp(float t) { t = clamp(t, 0., .999) * 4.; int i = int(t); return mix(uRamp[i], uRamp[min(i + 1, 4)], fract(t)); }
  void main() {
    vec3 at = iAt.xyz, big = iBig.xyz; vInk = iInk; vRound = iAt.w; vQueue = iBig.w;
    if (uRow > .5) {                                     // the row needs no list: a sheet knows its place by its number
      float i = float(gl_InstanceID) + 4.;
      float rise = clamp((log(uCount + 1.) - log(i + 1.)) * 5., 0., 1.), sink = smoothstep(0., 1., uSink * 3.2 - log2(i) * .17);
      rise = 1. - pow(1. - rise, 3.);
      at = vec3(${ROW_X}, 1. - 2.1 * (1. - rise * (1. - sink)), -i * ${GAP}); big = vec3(.8, 1., .035);
      vInk = ramp(.13 + .42 * (.5 + .5 * sin(i * .55))); vRound = 0.; vQueue = 1.;
    }
    vOn = aV * big; vBig = big; vN = aN; vP = at + vOn;
    gl_Position = SHADOW > 0 ? uSunCam * vec4(vP, 1.) : uCam * vec4(vP, 1.);
  }`;
  const LIGHT = `
  uniform highp sampler2DShadow uShadow; uniform mat4 uSunCam; uniform vec3 uShade, uPage; uniform vec4 uFade; uniform float uFlat, uPix;
  float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - .5; }
  float lit(vec3 p, float soft) {
    vec3 q = (uSunCam * vec4(p, 1.)).xyz * .5 + .5;
    if (any(greaterThan(abs(q - .5), vec3(.49)))) return 1.;
    float turn = uPix > .5 ? 0. : 6.283 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), l = 0.;
    for (int i = 0; i < 10; i++) {
      float r = sqrt((float(i) + .5) / 10.), a = float(i) * 2.39996 + turn;
      l += texture(uShadow, vec3(q.xy + vec2(cos(a), sin(a)) * r * soft, q.z - .0012));
    }
    return l / 10.;
  }
  float shown() {                                        // the words keep their own clean paper
    vec2 g = gl_FragCoord.xy;
    return smoothstep(uFade.x, uFade.y, g.x) * (1. - smoothstep(uFade.z, uFade.w, g.y));
  }`;
  const FRAG = `#version 300 es
  precision highp float;
  uniform vec3 uSun, uLine;
  ${LIGHT}
  in vec3 vP, vInk, vOn, vN; flat in vec3 vBig; flat in float vRound, vQueue;
  out vec4 o;
  void main() {
    if (vP.y < 0.) discard;                              // under the floor
    float edge = 1.; vec2 in2 = vBig.xy - abs(vOn.xy); float rim = min(in2.x, in2.y);
    if (vRound > .02) {
      if (abs(vN.z) < .5) discard;
      vec2 q = vRound - in2; rim = vRound - length(max(q, 0.)) - min(max(q.x, q.y), 0.);
      edge = SHADOW > 0 ? step(0., rim) : clamp(rim / max(fwidth(rim), 1e-5) + .5, 0., 1.);
      if (edge < .01) discard;
    }
    if (SHADOW > 0) { o = vec4(1.); return; }
    float show = shown(); if (show < .004) discard;
    float sun = max(0., dot(vN, uSun)), l = lit(vP + vN * .02, .0032) * step(.01, sun), ao = 1.;
    if (vQueue > .01 && vN.z > .5 && vP.z < -.1) {       // in the row, light only reaches down as far as the sheet in front lets it
      l = min(l, mix(1., smoothstep(.42, .28, vBig.y - vOn.y), vQueue)); ao = mix(1., .82, vQueue);
    }
    ao *= mix(1., mix(.8, 1., smoothstep(0., .55, vP.y)), 1. - uFlat);
    vec3 c = vInk * mix(uShade * 1.25, vec3(1.03, 1.01, .98), clamp(mix(.42, 1.1, l * (.4 + .6 * sun)) * ao, 0., 1.05));
    c *= 1. + (1. - uPix) * (.045 * grain(vOn.xy * 150. + vP.z * 9.) + .03 * grain(vOn.xy * 61.));
    if (uPix > .5) c = floor(c * 9. + .5) / 9.;
    // At the end only the rims of the sheets are left: contour lines.
    float w = max(fwidth(rim), 1e-5), line = abs(vN.z) > .5 ? 1. - smoothstep(.8, 1.9, rim / w) : 0.;
    float a = 1. - uFlat; line *= smoothstep(.15, .7, uFlat) * .8;
    o = (vec4(c, 1.) * a + vec4(uLine, 1.) * line * (1. - a)) * show * edge * (1. - smoothstep(500., 1500., -vP.z));
  }`;
  const FLOOR_V = `#version 300 es
  layout(location=0) in vec3 aV; uniform mat4 uCam; out vec3 vP;
  void main() { vP = vec3(aV.x * 14., 0., aV.y * 100. - 88.); gl_Position = uCam * vec4(vP, 1.); }`;
  const FLOOR_F = `#version 300 es
  precision highp float; in vec3 vP; out vec4 o; uniform float uNight, uEnd;
  ${LIGHT}
  void main() {
    float s = 1. - lit(vP, .010), x = vP.x - (${ROW_X});
    float strip = smoothstep(-1.95, -1.6, x) * (1. - smoothstep(.78, .84, x)) * step(uEnd, vP.z);      // the row's own shadow, beyond the part that is worked out sheet by sheet
    s = mix(s, max(s, strip), smoothstep(-6.4, -7.6, vP.z)) * .34 * uNight;
    o = vec4(uPage, 1.) * s * (1. - uFlat) * shown() * smoothstep(0., 70., gl_FragCoord.y) * (1. - smoothstep(60., 180., -vP.z));
  }`;

  // ---- The web page: every part of it, by the layer it is cut from ----
  //  layer   x      y     wide  high  ink   round
  const PARTS = [
    [0,  .00, 2.00, 5.00, 3.30, "plan"],
    [1,  .00, 3.42, 5.00,  .46, 1], [1, 1.28, 1.84, 1.98, 2.10, 3, .10],
    [2, 1.62, 2.44,  .44,  .44, "gold", .22], [2, 1.48, 1.42, 1.58,  .74, 2, .06], [2, 1.02, 1.24, 1.06, .38, 1, .06],
    [3, -1.26, 2.72, 1.92, .20, 0], [3, -1.52, 2.40, 1.40, .20, 0], [3, -1.26, 2.02, 1.92, .07, 2], [3, -1.26, 1.83, 1.92, .07, 2], [3, -1.58, 1.64, 1.28, .07, 2],
    [3, -2.02, 3.42,  .56, .12, "nav"], [3, .98, 3.42, .34, .08, "nav"], [3, 1.50, 3.42, .34, .08, "nav"], [3, 2.02, 3.42, .34, .08, "nav"],
    [4, -1.80, 1.14,  .84, .32, "gold", .16], [4, -.84, 1.14, .84, .32, 3, .16],
  ].map(([layer, x, y, w, h, ink, round = 0]) => ({ layer, x, y, w, h, ink, round }));
  const APART = [-1.75, -.85, 0, .85, 1.75];

  // ---- What stands where ----
  const STRIDE = 11, data = new Float32Array(32 * STRIDE);
  let count = 0, tone = {}, row = { n: 0, sink: 0 };
  const put = (x, y, z, w, h, ink, round = 0, queue = 0) => data.set([x, y, z, round, w / 2, h / 2, .035, queue, ...ink], count++ * STRIDE);
  const ramp = (t) => { t = clamp(t, 0, .999) * 4; const i = Math.floor(t), a = tone.ramp[i], b = tone.ramp[i + 1]; return a.map((v, c) => mix(v, b[c], t - i)); };
  const blend = (a, b, t) => a.map((v, c) => mix(v, b[c], t));

  // ---- The timetable, in screens scrolled since the stage came to rest ----
  const WHEN = [-.25, 1.15, 2.2], HELD = 2.42, TURN = [.56, .5];                   // TURN: when a skill's second part begins
  const part = (i, now) => clamp((now - WHEN[i]) / (WHEN[i + 1] - WHEN[i]));       // how far one skill has got
  const tags = {};
  const say = (key, x, y, z, a, title, small) => { tags[key] = { x, y, z, a, title, small }; };
  const LAYERS = [["The plan", 1.7, 3.66], ["Style and colors", 1.3, 2.9], ["Motion", 1.62, 2.68], ["Nothing generic", -1.3, 2.84], ["Apple's guidelines", -1.3, 1.32]];

  const build = (now) => {
    count = 0; for (const k in tags) tags[k].a = 0;
    const px = inArcade(), step = (v, n) => (px ? Math.floor(v * n + 1e-6) / n : v), seg = (q, a, b) => step(clamp((q - a) / (b - a)), 12), ease = (q, a, b) => smooth(0, 1, seg(q, a, b));
    const flat = smooth(HELD, HELD + .42, now), m = part(0, now), w = part(1, now);
    // make-it-100x: both start as one sheet. The old way keeps going.
    const grown = seg(m, .16, .66), n = Math.exp(Math.log(SHEETS) * grown);
    row.n = grown > 0 ? n : 0; row.sink = clamp(w / .2);
    const rise = (t) => 1 - 2.1 * (1 - out(step(clamp(t), 8)));
    const from = [0, 1, 2, 3].map((i) => ({ x: ROW_X, y: i ? rise((Math.log(n + .001) - Math.log(i + 1)) * 5 + 1 * (grown > 0)) : rise((now + .85) / .4), z: -i * GAP, ink: ramp(.13 + .42 * (.5 + .5 * Math.sin(i * .55))), queue: i ? 1 : 0 })).reverse();
    from.push({ x: 1, y: rise((now + .7) / .4), z: 1.1, ink: tone.gold, queue: 0 });
    const shown = ease(m, .06, .12) * (1 - ease(m, .95, 1));
    say("now", 1, 2.06, 1.1, shown, "0.04 s", "now: 1 sheet");
    say("old", ROW_X, 2.06, 0, shown, `${n < 25 ? (n * .04).toFixed(2) : Math.round(n / SHEETS * SECONDS)} s`, `before: ${Math.round(n).toLocaleString("en-US")} sheet${n < 1.5 ? "" : "s"}`);
    // website-builder: five sheets, each cut into its share of the page.
    const line = 1 - ease(w, .56, .9);                   // the layers close up as you come round to the front
    PARTS.forEach((p, k) => {
      const a = from[p.layer], first = PARTS[k - 1]?.layer !== p.layer, go = ease(w, .05 + p.layer * .05, .34 + p.layer * .05), z = mix(APART[p.layer] * .05, APART[p.layer], line) + k * .008;
      if (!go && !first) return;                         // still one sheet
      const bob = p.layer === 2 ? Math.sin(now * 9 + k) * .05 * line * go : 0;
      put(mix(a.x, p.x, go), mix(a.y, p.y + bob, go) + Math.sin(Math.PI * go) * .25, mix(a.z, z, go), mix(1.6, p.w, go), mix(2, p.h, go), blend(a.ink, tone[p.ink] || tone.ramp[p.ink], smooth(.1, .8, go)), p.round * go, a.queue * (1 - go));
    });
    LAYERS.forEach(([name, x, y], i) => say("l" + i, x, y, mix(APART[i] * .05, APART[i], line), narrow ? 0 : ease(w, .34 + i * .045, .40 + i * .045) * (1 - ease(w, .66, .74)), name, ""));
    return flat;
  };

  // ---- The camera ----
  //            look at          yaw    pitch  away   what has to fit
  const VIEW = [
    { t: [-.18, 1.0, .4], yaw: .10, pitch: .10, far: 11, wide: 5.0, tall: 4.4 },
    { t: [.25, 1.12, -.9], yaw: .27, pitch: .27, far: 10.6, wide: 5.9, tall: 5.5 },
    { t: [.45, 1.2, -1.1], yaw: .33, pitch: .32, far: 10.6, wide: 6.0, tall: 5.6 },
    { t: [.05, 1.95, 0], yaw: -.46, pitch: .15, far: 11.8, wide: 6.9, tall: 5.6 },
    { t: [0, 1.95, 0], yaw: 0, pitch: .02, far: 13, wide: 5.65, tall: 5.0 },
  ];
  const STOPS = [[-.9, 0], [-.05, 0], [.55, 1], [1.2, 2], [1.58, 3], [1.72, 3], [2.12, 4], [9, 4]];
  const view = (now) => {
    let i = 0; while (i < STOPS.length - 2 && now > STOPS[i + 1][0]) i++;
    const [a, va] = STOPS[i], [b, vb] = STOPS[i + 1], k = smooth(a, b, now), V = { t: VIEW[va].t.map((v, c) => mix(v, VIEW[vb].t[c], k)) };
    for (const n of ["yaw", "pitch", "far", "wide", "tall"]) V[n] = mix(VIEW[va][n], VIEW[vb][n], k);
    return V;
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

  // ---- Getting ready ----
  let paper, dark, floor, slab, bare, instances, shadow, depth, up = false, started = false;
  const program = (v, f, shade) => {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([type, text]) => {
      const s = gl.createShader(type); gl.shaderSource(s, text.replace("\n", `\n#define SHADOW ${shade}\n`)); gl.compileShader(s); gl.attachShader(p, s); p.log = () => gl.getShaderInfoLog(s) || gl.getProgramInfoLog(p);
    });
    gl.linkProgram(p);
    p.u = new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(p, k)) });
    return p;
  };
  const SUN = unit([.46, 1, .66]), SIDE = 2048, WIDE = 6.6, MID = [0, 1.2, -2];
  const sunCam = (() => {
    const r = unit(cross([0, 1, 0], SUN)), u = cross(SUN, r), k = 1 / WIDE, d = 1 / 12;
    return new Float32Array([r[0] * k, u[0] * k, -SUN[0] * d, 0, r[1] * k, u[1] * k, -SUN[1] * d, 0, r[2] * k, u[2] * k, -SUN[2] * d, 0, -dot(r, MID) * k, -dot(u, MID) * k, dot(SUN, MID) * d, 1]);
  })();
  const box = () => {                                    // six sides, each with its own direction
    const v = [];
    for (let axis = 0; axis < 3; axis++) for (const s of [1, -1]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0]; p[axis] = n[axis] = s; p[(axis + 1) % 3] = a; p[(axis + 2) % 3] = b; v.push(...p, ...n);
    }
    return new Float32Array(v);
  };
  const begin = () => {
    started = true;
    paper = program(VERT, FRAG, 0); dark = program(VERT, FRAG, 1); floor = program(FLOOR_V, FLOOR_F, 0);
    const quick = gl.getExtension("KHR_parallel_shader_compile"), all = [paper, dark, floor];
    const wait = () => {
      if (!alive || gl.isContextLost()) return;
      if (quick && !all.every((p) => gl.getProgramParameter(p, quick.COMPLETION_STATUS_KHR))) return setTimeout(wait, 30);
      const bad = all.find((p) => !gl.getProgramParameter(p, gl.LINK_STATUS));
      if (bad) { console.warn("sheets:", bad.log()); return giveUp(); }
      const attr = (i, n, stride, at, each) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, at * 4); if (each) gl.vertexAttribDivisor(i, 1); };
      slab = gl.createVertexArray(); gl.bindVertexArray(slab);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, box(), gl.STATIC_DRAW); attr(0, 3, 6, 0); attr(1, 3, 6, 3);
      bare = gl.createVertexArray(); gl.bindVertexArray(bare); attr(0, 3, 6, 0); attr(1, 3, 6, 3);      // for the row, which has no list
      gl.bindVertexArray(slab);
      instances = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, instances); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      attr(2, 4, STRIDE, 0, true); attr(3, 4, STRIDE, 4, true); attr(4, 3, STRIDE, 8, true);
      depth = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIDE, SIDE);
      for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      shadow = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadow); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers([gl.NONE]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      up = true; now = target(); measure();
    };
    wait();
  };
  stage.prepend(canvas);
  over = Object.assign(document.createElement("div"), { className: "sheet-tags" }); over.setAttribute("aria-hidden", "true");
  stage.append(over);
  const labels = {};
  const label = (key) => (labels[key] ??= (() => { const el = document.createElement("span"), t = document.createTextNode(""), s = document.createElement("small"); el.className = "sheet-tag"; el.append(t, s); over.append(el); return { el, t, s, was: "" }; })());

  const swab = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (value) => { swab.fillStyle = value; swab.fillRect(0, 0, 1, 1); return [...swab.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
  const paint = () => {
    const css = getComputedStyle(html), get = (n) => rgb(css.getPropertyValue(n).trim()), r = [1, 2, 3, 4, 5].map((i) => get("--sh-" + i));
    tone = { ramp: r, gold: get("--sh-gold"), plan: get("--sh-plan"), nav: r[4], shade: get("--sh-shade"), page: get("--sh-page"), line: get("--contour"), night: html.dataset.theme === "dark" || (!html.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches) };
  };

  // ---- Where everything is ----
  let W, H, X0 = 0, quality = 1, narrow = false, near = false, swap = false, settled = false, words = { right: 0, bottoms: [] }, drawn = "";
  const read = () => {
    const s = stage.getBoundingClientRect(), l = list.getBoundingClientRect();
    W = html.clientWidth; H = stage.clientHeight; narrow = l.width > W * .6;
    words = { right: l.right - s.left, bottoms: beats.map((b) => b.getBoundingClientRect().bottom - s.top) };
  };
  // Where there is little room, a skill's second part takes the place of its first.
  const fits = () => {
    const ok = () => { read(); const low = Math.max(...words.bottoms); return narrow ? H - low > H * .2 : low < H - 24; };
    run.classList.remove("tight"); swap = false; if (ok() && !narrow) return true;
    run.classList.add("tight"); swap = true; return ok();
  };
  const measure = () => {
    if (!alive) return;
    over.hidden = !up || !near;
    if (!fits() && settled) return giveUp();
    if (!up || (!near && canvas.width > 1)) return;
    const px = inArcade() ? 3 : Math.max(1 / Math.min(2, devicePixelRatio || 1), Math.sqrt(W * H / 2.2e6)) / quality;
    // Beside the words there is nothing to draw, so the canvas starts where they end.
    X0 = narrow ? 0 : Math.floor(words.right + 6); canvas.style.left = X0 + "px"; canvas.style.width = W - X0 + "px";
    const [cols, rows] = [W - X0, H].map((v) => Math.ceil(v / px));
    if (canvas.width !== cols) canvas.width = cols;
    if (canvas.height !== rows) canvas.height = rows;
    paint(); drawn = ""; draw();
  };

  // ---- State ----
  let now = -1, last = 0, slow = 0, raf = 0;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const target = () => clamp(-run.getBoundingClientRect().top / stage.clientHeight, -1.1, HELD + 1.05);
  const turns = WHEN.slice(1).flatMap((_, i) => [WHEN[i], mix(WHEN[i], WHEN[i + 1], TURN[i])]);      // when each part begins
  const set = (el, a) => { el.style.opacity = a.toFixed(3); el.classList.toggle("on", a > .5); if (a > .5) el.classList.add("seen"); };
  const come = (now, at) => smooth(at - .01, at + .06, now), leave = (now, at) => 1 - smooth(at - .06, at + .01, now);
  const tell = (now) => {
    items.forEach((li, i) => set(li, (i ? come(now, WHEN[i]) : smooth(-.35, -.17, now)) * (i < items.length - 1 ? leave(now, WHEN[i + 1]) : 1)));
    beats.forEach((b, i) => set(b, !swap ? 1 : i % 2 ? come(now, turns[i]) : leave(now, turns[i + 1])));
  };
  const ground = (now) => {                              // how far down the words reach, on a phone
    const b = words.bottoms; let v = b[0];
    for (let i = 1; i < b.length; i++) v = mix(v, b[i], smooth(turns[i] - .1, turns[i] + .16, now));
    return v;
  };
  const draw = () => {
    const is = [now, mouse.x, mouse.y].join(); if (is === drawn) return; drawn = is;
    tell(now);
    const flat = build(now), V = view(now), pitch = clamp(V.pitch - mouse.y * .035 * (1 - flat), .02, 1.4), yaw = V.yaw + mouse.x * .06 * (1 - flat), D = V.far;
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], f = back.map((v) => -v), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), eye = V.t.map((v, i) => v + back[i] * D);
    let topY = 0, U, cx, cy;
    if (narrow) { topY = ground(now) + 10; const h = H - topY; U = Math.min(W / V.wide, h / V.tall); cx = W / 2; cy = topY + h * .5; }
    else { const left = words.right + 30; U = Math.min((W - left) / V.wide, (H - 80) / V.tall); cx = (left + W) / 2; cy = 80 + (H - 80) * .5; }
    const kx = U * D * 2 / (W - X0), ky = U * D * 2 / H, ox = (cx - X0) / (W - X0) * 2 - 1, oy = 1 - cy / H * 2, n = 3, F = 1800, zz = (F + n) / (F - n), zw = -2 * F * n / (F - n);
    const T = [-dot(r, eye), -dot(u, eye), -dot(f, eye)], cam = new Float32Array(16);
    for (let c = 0; c < 4; c++) { const R = c < 3 ? r[c] : T[0], P = c < 3 ? u[c] : T[1], Z = c < 3 ? f[c] : T[2]; cam[c * 4] = R * kx + Z * ox; cam[c * 4 + 1] = P * ky + Z * oy; cam[c * 4 + 2] = Z * zz + (c === 3 ? zw : 0); cam[c * 4 + 3] = Z; }
    const project = (x, y, z) => { const q = [x - eye[0], y - eye[1], z - eye[2]], d = dot(q, f); return [cx + dot(q, r) / d * U * D, cy - dot(q, u) / d * U * D]; };

    gl.bindBuffer(gl.ARRAY_BUFFER, instances); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * STRIDE);
    const px = inArcade() ? 1 : 0, s = canvas.width / (W - X0), H2 = canvas.height, inRow = row.sink < 1 ? clamp(Math.ceil(row.n) - 4, 0, SHEETS - 4) : 0;
    const common = (p) => {
      gl.useProgram(p); gl.uniformMatrix4fv(p.u.uCam, false, cam); gl.uniformMatrix4fv(p.u.uSunCam, false, sunCam); gl.uniform1f(p.u.uPix, px); gl.uniform1i(p.u.uShadow, 0);
      gl.uniform1f(p.u.uFlat, flat); gl.uniform3fv(p.u.uShade, tone.shade); gl.uniform3fv(p.u.uPage, tone.page);
      if (narrow) gl.uniform4f(p.u.uFade, -2, -1, H2 - topY * s - 26 * s, H2 - (topY - 6) * s); else gl.uniform4f(p.u.uFade, 0, 60 * s, 1e6, 2e6);
    };
    const slabs = (p, most) => {
      gl.uniform3fv(p.u["uRamp[0]"], tone.ramp.flat()); gl.uniform1f(p.u.uCount, row.n); gl.uniform1f(p.u.uSink, row.sink);
      if (inRow) { gl.uniform1f(p.u.uRow, 1); gl.bindVertexArray(bare); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, Math.min(most, inRow)); }
      gl.uniform1f(p.u.uRow, 0); gl.bindVertexArray(slab); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
    };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow); gl.viewport(0, 0, SIDE, SIDE); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (flat < 1) { common(dark); slabs(dark, 40); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);               // the layers are drawn from back to front
    if (flat < 1) { common(floor); gl.uniform1f(floor.u.uNight, tone.night || px ? 1.6 : 1); gl.uniform1f(floor.u.uEnd, row.sink > 0 ? 1e3 * smooth(0, .5, row.sink) - 1e3 * (1 - smooth(0, .5, row.sink)) : -row.n * GAP); gl.depthMask(false); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLES, 24, 6); gl.depthMask(true); }
    common(paper); gl.uniform3fv(paper.u.uSun, SUN); gl.uniform3fv(paper.u.uLine, tone.line); slabs(paper, SHEETS);

    for (const key in tags) {
      const t = tags[key], l = t.a > 0 || labels[key] ? label(key) : null; if (!l) continue;
      if (l.a !== t.a) { l.a = t.a; l.el.style.opacity = t.a.toFixed(3); }
      if (!t.a) continue;
      if (l.was !== t.title + t.small) { l.was = t.title + t.small; l.t.data = t.title; l.s.textContent = t.small; l.s.hidden = !t.small; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      const [x, y] = project(t.x, t.y, t.z), half = l.w / 2 + 8;
      l.el.style.transform = `translate(${clamp(x, (narrow ? 0 : words.right) + half, W - half).toFixed(1)}px, ${Math.max(y, (narrow ? topY : 92) + l.h).toFixed(1)}px) translate(-50%, -100%)`;
    }
  };

  const frame = (t) => {
    raf = 0;
    if (!near || !up || !alive) return;
    const dt = clamp((t - last) / 1000, .001, .05), to = target(), pull = 1 - Math.exp(-dt * 12); last = t;
    const still = Math.abs(to - now) < .0005 && Math.abs(mouse.tx - mouse.x) + Math.abs(mouse.ty - mouse.y) < .002;
    now = Math.abs(to - now) < .0005 ? to : now + (to - now) * pull;
    if (!still) { mouse.x += (mouse.tx - mouse.x) * pull * .4; mouse.y += (mouse.ty - mouse.y) * pull * .4; raf = requestAnimationFrame(frame); }
    draw();
    // A slow graphics chip gets a coarser picture instead of a stutter.
    slow = dt > .024 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 40 && quality > .5) { quality -= .2; slow = 0; measure(); }
  };
  const wake = () => { if (!raf && near && up) { last = performance.now() - 16; raf = requestAnimationFrame(frame); } };

  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near && !started) begin(); if (up) now = target(); measure(); }, { rootMargin: "40%" }).observe(run);
  addEventListener("scroll", wake, { passive: true });
  // Tab reaches a link whose turn it isn't: go to its turn.
  list.addEventListener("focusin", (e) => {
    const i = beats.indexOf(e.target.closest(".sheet-beat"));
    if (alive && up && i >= 0 && !(beats[i].classList.contains("on") && items[i >> 1].classList.contains("on"))) scrollTo({ top: scrollY + run.getBoundingClientRect().top + mix(turns[i], turns[i + 1] ?? WHEN.at(-1), .6) * stage.clientHeight });
  });
  if (matchMedia("(hover: hover) and (pointer: fine)").matches)
    addEventListener("pointermove", (e) => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; wake(); }, { passive: true });
  const room = matchMedia("(min-width: 900px) and (min-height: 540px), (min-height: 560px)");
  let was = "";
  addEventListener("resize", () => {
    if (!alive) return;
    if (!room.matches) return giveUp();
    const is = [html.clientWidth, stage.clientHeight, devicePixelRatio, inArcade()].join();
    if (is !== was) { was = is; measure(); }             // a phone's address bar sliding away is a resize too
  });
  addEventListener("load", measure);
  const ready = () => { settled = true; measure(); };             // (only the real fonts can say that there is no room)
  document.fonts ? document.fonts.ready.then(ready) : ready();
  const repaint = () => { if (alive && up && near) { paint(); drawn = ""; draw(); } };
  new MutationObserver(repaint).observe(html, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", repaint);
  // A phone may take the graphics away from a page in the background.
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); up = false; measure(); });
  canvas.addEventListener("webglcontextrestored", begin);
  fits(); tell(-1);
  // Getting ready can wait for a quiet moment: the opening over, no scrolling.
  const calm = (f, wait) => {
    let t; const again = () => { clearTimeout(t); t = setTimeout(go, wait); };
    const go = () => { if (html.classList.contains("intro")) return again(); removeEventListener("scroll", again); f(); };
    addEventListener("scroll", again, { passive: true }); again();
  };
  calm(() => { try { if (!started) begin(); } catch (e) { giveUp(); } }, 700);
})();

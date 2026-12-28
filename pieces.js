// Custom Claude Skills: the paper waves under Setup settle into a chess board,
// and five pieces that don't exist in chess are stacked on it, one per skill:
//   rederive                cut open to its core; it only moves once each question is answered
//   make-it-100x            crosses in one leap while the old way takes seven steps
//   tell-me-about-yourself  a pawn with one minute on its clock, promoted to fit its square
//   humanize                a square block, recut sheet by sheet into something hand-made
//   website-builder         five parts from five squares, put together into one tower
// Then you look straight down on it all, and the sheets turn into the contour
// lines of the map that Experience opens with (climb.js).
//
// Every sheet of paper is one instance of one shape, a thin slab with an outline
// that can be round, square or lobed, so all of it is two draw calls and a shadow map.
//
// html.pieces is set in the head when the browser can do this and motion is
// allowed. If anything fails the class comes off and the plain section is back.
(() => {
  const html = document.documentElement;
  if (!html.classList.contains("pieces")) return;
  const run = document.querySelector(".piece-run"), stage = run.querySelector(".piece-stage"), list = run.querySelector(".piece-list"), items = [...list.children];
  const canvas = Object.assign(document.createElement("canvas"), { className: "piece-land", width: 1, height: 1 });
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
  let alive = true, over = null;
  const giveUp = () => {
    alive = false; html.classList.remove("pieces"); canvas.remove(); over?.remove();
    items.forEach((li) => { li.classList.remove("on"); li.style.opacity = ""; });
  };
  if (!gl || getComputedStyle(stage).position !== "sticky") return giveUp();      // no WebGL 2, or pieces.css didn't arrive

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const out = (t) => 1 - (1 - t) ** 3;
  const hash = (i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
  const inArcade = () => html.classList.contains("arcade");

  // ---- The shaders ----
  const PLACE = `
  uniform mat4 uCam, uSunCam; uniform float uPix, uTime;
  float outline(float a, float square, float lobes) {
    if (uPix > .5 && square < .5) square = -1.;
    float c = abs(cos(a)), s = abs(sin(a)), n = 2. / (1. - .93 * max(square, 0.));
    float r = square < 0. ? .95 * .924 / cos(mod(a, .7854) - .3927) : pow(pow(c, n) + pow(s, n), -1. / n);
    return r * (1. + lobes * cos(5. * a));
  }
  float swell(vec2 p) { return sin(p.x * .62 + uTime * 5.) * .6 + sin(p.x * .31 - p.y * .7 + uTime * 3.) * .4; }`;
  const VERT = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aV;                         // angle, how far out (0 the hole, 1 the rim), height (-1 or 1)
  layout(location=1) in vec4 iAt;                        // where, and how big
  layout(location=2) in vec4 iCut;                       // half its thickness, hole, squareness, lobes
  layout(location=3) in vec4 iInk;                       // colour, and how far the sheet above reaches
  layout(location=4) in vec4 iTurn;                      // turn, tilt, width of the wedge cut out, thinness
  layout(location=5) in float iWave;
  ${PLACE}
  out vec3 vP, vInk; out vec2 vRim; out float vAbove, vWall, vHigh, vWave; flat out float vTop;
  void main() {
    float a = aV.x, r = mix(iCut.y, 1., aV.y) * outline(a, iCut.z, iCut.w);
    float wedge = abs(mod(a - 2.15 + 3.14159, 6.28318) - 3.14159);
    if (wedge < iTurn.z) r = min(r, .34);
    vec3 p = vec3(cos(a) * r * iAt.w, aV.z * iCut.x, sin(a) * r * iAt.w);
    p.x *= iTurn.w;
    float c = cos(iTurn.x), s = sin(iTurn.x); p.xz = mat2(c, s, -s, c) * p.xz;
    c = cos(iTurn.y); s = sin(iTurn.y); p.yz = mat2(c, s, -s, c) * p.yz;
    p += iAt.xyz;
    p.y += iWave * swell(p.xz + iAt.y * 7.);
    vP = p; vInk = iInk.rgb; vAbove = iInk.a; vRim = vec2(aV.y, iAt.w * iTurn.w); vHigh = aV.z; vWave = iWave; vTop = iAt.y;
    gl_Position = SHADOW > 0 ? uSunCam * vec4(p, 1.) : uCam * vec4(p, 1.);
  }`;
  const LIGHT = `
  uniform highp sampler2DShadow uShadow; uniform mat4 uSunCam; uniform vec3 uShade, uPage; uniform vec4 uFade; uniform float uFlat, uPix;
  float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - .5; }
  float lit(vec3 p, float soft) {
    vec3 q = (uSunCam * vec4(p, 1.)).xyz * .5 + .5;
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
  uniform vec3 uSun, uLine, uEdge, uFoot[7];
  ${LIGHT}
  in vec3 vP, vInk; in vec2 vRim; in float vAbove, vWall, vHigh, vWave; flat in float vTop;
  out vec4 o;
  void main() {
    if (SHADOW > 0) { o = vec4(1.); return; }
    float show = shown(); if (show < .004) discard;
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (n.y < -.01) n = -n;
    bool cap = abs(n.y) > .55;
    float sun = max(0., dot(n, uSun)), l = lit(vP + n * .025, .0042) * smoothstep(0., .25, sun), ao = 1.;
    if (cap && vAbove > 0.) ao = mix(.66, 1., smoothstep(-.02, .16, vRim.x - vAbove));
    if (!cap) ao = mix(.72, 1., smoothstep(-1., .6, vHigh));
    if (vTop < .5) for (int i = 0; i < 7; i++) { float d = length(vP.xz - uFoot[i].xy) - uFoot[i].z; ao *= 1. - .3 * step(.01, uFoot[i].z) * exp(-max(d, 0.) * 7.); }
    float bright = mix(.40, 1.05, l * (.35 + .65 * sun)) * ao;
    vec3 c = vInk;
    if (!cap) c = mix(c, uEdge, .14);
    c *= mix(uShade * 1.25, vec3(1.03, 1.01, .98), clamp(bright, 0., 1.06));
    c *= 1. + (1. - uPix) * (.045 * grain(vP.xz * 150. + vP.y * 90.) + .03 * grain(vP.xz * 61. + vP.y * 47.));
    if (uPix > .5) c = floor(c * 9. + .5) / 9.;
    // At the end only the rims of the sheets are left: contour lines.
    float far = (1. - vRim.x) * vRim.y, w = max(fwidth(far), 1e-5), line = cap ? 1. - smoothstep(.8, 1.9, far / w) : 1.;
    float a = 1. - uFlat; line *= smoothstep(.15, .7, uFlat) * .5;
    vec4 col = vec4(c, 1.) * a; col += vec4(uLine, 1.) * line * (1. - a);
    o = col * show;
  }`;
  const PAGE_V = `#version 300 es
  layout(location=0) in vec3 aV; uniform mat4 uCam; out vec3 vP;
  void main() { vP = vec3(aV.x * 40., 0., aV.y * 40.); gl_Position = uCam * vec4(vP, 1.); }`;
  const PAGE_F = `#version 300 es
  precision highp float; in vec3 vP; out vec4 o; uniform float uNight;
  ${LIGHT}
  void main() {
    if (max(abs(vP.x), abs(vP.z)) > 10.) discard;
    float s = (1. - lit(vP, .014)) * .34;
    vec2 q = abs(vP.xz) - 4.2; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
    s += .2 * exp(-max(d, 0.) * 2.6) * uNight; s *= (1. - uFlat) * shown() * smoothstep(0., 70., gl_FragCoord.y);
    o = vec4(uPage, 1.) * s;
  }`;
  const MARK_V = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aV; uniform vec4 uAt; uniform float uLean, uDeep; uniform vec3 uRight; uniform mat4 uCam, uSunCam; out vec2 vT; out vec3 vP;
  void main() {
    vT = vec2(aV.x * .5 + .5, .5 - aV.y * .5);
    float up = (aV.y + 1.) * .5 * uAt.w; vec3 back = cross(uRight, vec3(0, 1, 0));
    vP = uAt.xyz + uRight * aV.x * uAt.w * .5 + vec3(0, 1, 0) * up * cos(uLean) - back * (up * sin(uLean) + uDeep);
    gl_Position = SHADOW > 0 ? uSunCam * vec4(vP, 1.) : uCam * vec4(vP, 1.);
  }`;
  const MARK_F = `#version 300 es
  precision highp float; in vec2 vT; in vec3 vP; out vec4 o; uniform sampler2D uMark; uniform vec3 uInk; uniform float uDim;
  ${LIGHT}
  void main() {
    float a = smoothstep(.35, .65, texture(uMark, vT).r); if (a < .5 * float(SHADOW) + .02) discard;
    if (SHADOW > 0) { o = vec4(1.); return; }
    o = vec4(uInk * mix(uShade * 1.3, vec3(1.02), .55 + .45 * lit(vP, .004)) * uDim, 1.) * a * shown() * (1. - uFlat);
  }`;

  // ---- The pieces, as the radius of their sheets from foot to crown ----
  const S = (a, b, v) => smooth(a, b, v), dome = (y, at, r) => r * Math.sqrt(Math.max(0, 1 - ((y - at) / (1 - at)) ** 2));
  const foot = (y) => mix(mix(.46, .30, S(0, .16, y)), .17, S(.12, .42, y));
  const SHAPE = {
    owl: (y) => { const r = mix(foot(y), .27, S(.55, .60, y) * (1 - S(.62, .66, y))); return y < .655 ? r : Math.max(.07, dome(y, .80, .32)); },
    crown: (y) => {
      if (y > .885) return Math.max(.05, .13 * Math.sqrt(Math.max(0, 1 - ((y - .945) / .06) ** 2)));
      const r = mix(mix(foot(y), .13, S(.3, .6, y)), .24, S(.60, .63, y) * (1 - S(.65, .68, y)));
      return y < .67 ? r : mix(.14, .30, S(.68, .88, y));
    },
    pawn: (y) => { const r = mix(foot(y), .26, S(.56, .6, y) * (1 - S(.64, .68, y))); return y < .67 ? r : Math.max(.08, dome(y, .82, .30)); },
    fitted: (y) => mix(mix(.47, .20, S(.02, .45, y)), mix(.20, .38, S(.55, .92, y)), S(.5, .62, y)),
    carved: (y) => (y < .58 ? mix(.45, .19, S(.04, .55, y)) : Math.max(.09, dome(y, .77, .34))),
    block: () => .40,
  };

  // The five parts of website-builder: where each one starts, and its own cut.
  const PARTS = [
    { x: -2.5, z: 1.5, r: (f) => .50 - .14 * f, square: 0, lobes: 0, turn: 0, tone: .02 },
    { x: .5, z: -1.5, r: () => .29, square: .97, lobes: 0, turn: .5, tone: .24 },
    { x: -.5, z: 1.5, r: (f) => .36 - .05 * f, square: 0, lobes: .13, turn: .6, tone: .46 },
    { x: -.5, z: -2.5, r: (f) => .22 + .05 * f, square: 0, lobes: 0, turn: 0, tone: .66 },
    { x: -2.5, z: -.5, r: (f) => [.27, .27, .36, .24, .11][Math.floor(f * 5)], square: .97, lobes: 0, turn: .5, tone: .86 },      // with a roof
  ];

  // ---- What stands where ----
  const LEAP = 2.2, TOP = .47, FULL = 26, STRIDE = 17, MAX = 480;
  const data = new Float32Array(MAX * STRIDE);
  let count = 0, tone = {}, feet = new Float32Array(21), nFeet = 0;
  const put = (x, y, z, R, h, ink, { hole = 0, square = 0, lobes = 0, above = 0, turn = 0, tilt = 0, cut = 0, thin = 1, wave = 0 } = {}) => {
    if (count >= MAX || R < .004) return;
    data.set([x, y, z, R, h, hole, square, lobes, ink[0], ink[1], ink[2], above, turn, tilt, cut, thin, wave], count++ * STRIDE);
  };
  const ramp = (t) => { t = clamp(t) * 3.999; const i = Math.floor(t), a = tone.ramp[i], b = tone.ramp[i + 1]; return a.map((v, c) => mix(v, b[c], t - i)); };
  const blend = (a, b, t) => a.map((v, c) => mix(v, b[c], t));

  // A piece: `n` sheets, `built` 0 to 1 as they come down one after another.
  const piece = ({ x, z, y = TOP, tall, n, wide = 1, shape, ink, built = 1, cut = 0, lobes = 0, square = 0, turn = 0, low = 1, loose = 0 }) => {
    if (built <= 0) return;
    if (inArcade()) n = Math.round(n * .55);
    const s = tall / n * low, radius = (i) => (i >= n ? 0 : wide * (typeof shape === "function" ? shape((i + .5) / n, i, n) : 0));
    for (let i = 0; i < n; i++) {
      const t = clamp((built - i / n * .72) / .28); if (!t) continue;
      const k = out(t), f = (i + .5) / n, r = radius(i) * mix(.55, 1, k), next = clamp((built - (i + 1) / n * .72) / .28) > .6 ? radius(i + 1) / Math.max(.01, radius(i)) : 0;
      const sq = typeof square === "function" ? square(f) : square, off = loose * (hash(i + 3) - .5), off2 = loose * (hash(i + 40) - .5);
      const at = y + (i + .5) * s + (1 - k) * 1.3;
      put(x + off, at, z + off2, r, s * .46, ink(f), { square: sq, lobes, above: Math.min(.98, next), turn: turn + (1 - k) * 2.2 + loose * 6 * (hash(i + 9) - .5), cut });
      if (cut > .02 && r > .1) put(x, at, z, r * .5, s * .5, tone.gold);
    }
    if (nFeet < 7 && low > .5) { const i = nFeet++ * 3; feet[i] = x; feet[i + 1] = z; feet[i + 2] = radius(0) * smooth(0, .3, built) * smooth(.5, .05, y - TOP); }
  };
  const hop = (t) => Math.sin(Math.PI * clamp(t));       // up and down again

  // ---- The timetable, in screens scrolled since the stage came to rest ----
  const WHEN = [-.2, .72, 1.72, 2.42, 3.02, 3.70], HELD = 3.95, LAST = WHEN.length - 1;
  const part = (i, now) => clamp((now - WHEN[i]) / (WHEN[i + 1] - WHEN[i]));       // how far one skill has got
  const tags = {};
  const say = (key, x, y, z, a, title, small) => { tags[key] = { x, y, z, a, title, small }; };

  const build = (now) => {
    count = 0; nFeet = 0; feet.fill(0); for (const k in tags) tags[k].a = 0;
    const px = inArcade(), step = (v, n) => (px ? Math.floor(v * n + 1e-6) / n : v), seg = (q, a, b) => step(clamp((q - a) / (b - a)), 9), ease = (q, a, b) => smooth(0, 1, seg(q, a, b));
    const flat = smooth(HELD, HELD + .46, now), low = mix(1, .12, flat);

    // The waves lie down and are the board.
    for (let i = 3; i >= 0; i--) {               // (nearest first, here and below, so that nothing is painted twice)
      const t = step(clamp((now + .98 - i * .1) / .62), 12), k = smooth(0, 1, t);
      put(mix(5.5 + i * 1.2, 0, smooth(.1, 1, t)), .05 + .1 * i * low + (1 - k) * (.2 + .5 * i), mix(3.4 - i * 2.6, 0, k), mix(6.4, 4.42 - .11 * i, k), .045, tone.sheet[i], { square: .94, turn: (1 - k) * (.35 - .2 * i), wave: (1 - k) * .75 + .001 });
    }
    const Q = WHEN.slice(1).map((_, i) => part(i, now)), all = now > WHEN[LAST];
    // rederive: three questions on its way, and a step for each answer.
    const ASK = [.5, 1.5, 2.5], answers = ASK.map((_, i) => ease(Q[0], .46 + i * .15, .56 + i * .15)), raised = ASK.map((_, i) => ease(Q[0], .33 + i * .15, .43 + i * .15));
    // The squares come up in a ripple from the near corner.
    for (let c = 0; c < 8; c++) for (let r = 0; r < 8; r++) {
      const far = Math.hypot(c, 7 - r) / 9.9, t = step(clamp((now + .52 - far * .3) / .26), 6), light = (c + r) % 2 === 0; if (!t) continue;
      const x = c - 3.5, z = r - 3.5, h = light ? .05 : .022, up = hop(t) * .32 * (1 - flat);
      let ink = light ? tone.light : tone.dark;
      if (z === -2.5) { const i = ASK.indexOf(x); if (i >= 0) ink = blend(ink, tone.gold, answers[i] * (1 - ease(Q[1], 0, .15))); }
      put(x, .4 * low + h + up, z, .488 * mix(.3, 1, out(t)), h, ink, { square: 1 });
    }
    const top = TOP * low + .03 * (1 - low);
    const red = Q[0], going = answers.map((_, i) => ease(Q[0], .52 + i * .15, .62 + i * .15)), steps = going[0] + going[1] + going[2], air = going.reduce((h, t) => h + hop(t) * .28, 0);
    marks.length = 0;
    ASK.forEach((x, i) => { if (raised[i] > 0 && answers[i] < 1) marks.push({ x, z: -2.5, up: raised[i], lean: answers[i] }); });
    piece({ x: -.5 + steps, z: -2.5, y: top + air, tall: 2.3, n: 24, wide: 1.08, shape: SHAPE.owl, ink: (f) => ramp(.12 + f * .72), built: seg(red, .02, .30), cut: 1.0 * ease(red, .24, .36), low });

    // make-it-100x: both set off together. 47 seconds is one leap; 326 is seven steps.
    const m = Q[1], leap = seg(m, .27, .48), clock = leap < 1 ? leap * 47 : 47 + 279 * seg(m, .50, .86), walk = 7 * clock / 326, sq = Math.floor(walk + 1e-6), into = smooth(0, 1, walk - sq);
    const fly = smooth(0, 1, leap) * .35 + leap * .65, shownM = ease(m, 0, .1);
    if (m > 0) {
      const goldR = (z, s) => put(.5, top + .02 * low, z, .36 * s, .022, tone.gold, { hole: .8 });
      goldR(-3.5, shownM);
      for (let i = 0; i < 15; i++) {                     // the arc it leaves behind
        const t = (i + .5) / 15, seen = ease(fly - t, .02, .07); if (!seen || i > 12) continue;
        const lift = Math.cos(t * Math.PI) * LEAP * Math.PI / 7;
        put(.5, top + .1 + hop(t) * LEAP * (1 - flat), -3.5 + 7 * t, .17 * seen, .035, tone.gold, { square: .9, thin: .3, tilt: Math.atan(lift) * (1 - flat) });
      }
      for (let i = 1; i <= 7; i++) put(-1.5, top + .015 * low, -3.5 + i, .24 * smooth(0, .3, walk - i + .35), .02, tone.ramp[i % 2 ? 4 : 1], { hole: .7 });
      piece({ x: .5, z: -3.5 + 7 * fly, y: top + hop(fly) * LEAP, tall: 2.8, n: FULL + 2, wide: 1.16, shape: SHAPE.crown, ink: (f) => (f > .885 ? tone.gold : ramp(f * .98)), built: seg(m, .02, .25), low });
      piece({ x: -1.5, z: -3.5 + sq + into, y: top + hop(into) * .3, tall: 1.25, n: 14, wide: .74, shape: SHAPE.pawn, ink: () => tone.old, built: seg(m, .05, .24), low });
      const seen = ease(m, .25, .29) * (1 - ease(m, .985, 1));
      say("now", .5, top + hop(fly) * LEAP + 2.95, -3.5 + 7 * fly, seen, `${Math.round(leap * 47)} s`, leap < 1 ? "now" : "now: one leap");
      say("old", -1.5, top + 1.45, -3.5 + sq + into, seen, `${Math.round(clock)} s`, sq < 7 ? "before" : "before: seven steps");
    }

    // tell-me-about-yourself: one minute to cross, then it becomes what the square asks for.
    const t = Q[2], cross = seg(t, .19, .62), six = cross * 6, at = Math.floor(six + 1e-6), hopT = smooth(0, 1, six - at), fit = ease(t, .62, .80);
    if (t > 0) {
      put(-3.5, top + .02 * low, 3.5, .56 * ease(t, .03, .14), .024, tone.gold, { hole: .82, lobes: .13 });
      const h = mix(1.35, 2.35, fit);
      piece({ x: -3.5, z: -2.5 + at + hopT, y: top + hop(hopT) * .28 + hop(fit) * .35 * (1 - flat), tall: h, n: 20, wide: mix(.82, .92, fit), shape: (y) => mix(SHAPE.pawn(y), SHAPE.fitted(y), clamp(fit * 1.7 - y * .7)), lobes: .13 * fit,
        ink: (f) => blend(ramp(.95 - f * .75), f > .93 ? tone.gold : ramp(.9 - f * .8), fit), built: seg(t, .02, .18), turn: fit * 1.257, low });
      const left = Math.round(60 * (1 - cross));
      say("clock", -3.5, top + h + .2 + hop(fit) * .35, -2.5 + at + hopT, ease(t, .14, .19) * (1 - ease(t, .97, 1)), `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`, "");
    }

    // humanize: the same sheets, recut by hand from the bottom up.
    const u = Q[3], hand = step(clamp((u - .30) / .46), 14);
    if (u > 0) {
      const done = (f) => smooth(0, 1, clamp((hand * 1.35 - f) / .35));
      piece({ x: -3.5, z: -3.5, y: top, tall: 2.3, n: 24, wide: 1.06, shape: (y) => mix(SHAPE.block(y), SHAPE.carved(y), done(y)) + .055 * hop(done(y)), square: (f) => 1 - done(f), loose: .05 * hand, ink: (f) => blend(tone.old, ramp(.08 + f * .9), done(f)), built: seg(u, .02, .30), low });
    }
    // website-builder: five parts, each stacked on a square of its own, become one tower.
    const w = Q[4];
    if (w > 0) PARTS.forEach((p, j) => {
      const up = seg(w, .02 + j * .03, .16 + j * .03), go = ease(w, .28 + j * .09, .42 + j * .09), sheets = 5, s = .1 * low;
      const x = mix(p.x, -.5, go), z = mix(p.z, -.5, go), y = top + j * sheets * s * go + hop(go) * (.7 + j * .22) * (1 - flat);
      for (let i = 0; i < sheets; i++) {
        const t = out(clamp((up - i * .12) / .5)), f = (i + .5) / sheets; if (!t) continue;
        const crown = j === 4 && i > 1;
        put(x, y + (i + .5) * s + (1 - t) * .9, z, p.r(f) * mix(.5, 1, t), s * .46, crown ? tone.gold : ramp(p.tone + f * .1), { square: p.square, lobes: p.lobes, above: i < 4 ? Math.min(.98, p.r((i + 1.5) / sheets) / p.r(f)) : go > .95 && j < 4 ? .8 : 0, turn: p.turn * go + (1 - t) * 1.6 });
      }
      if (j === 0 && go > .5) { feet.set([x, z, .5], nFeet++ * 3); }
    });
    // All five, by name.
    const named = all ? smooth(WHEN[LAST], WHEN[LAST] + .1, now) * (1 - smooth(HELD - .02, HELD + .06, now)) : 0;
    if (named) [[2.5, narrow ? 3.2 : 2.55, -2.5], [.5, 3.2, 3.5], [-3.5, 2.6, 3.5], [-3.5, 2.55, -3.5], [-.5, 2.7, -.5]].forEach(([x, y, z], i) => say("n" + i, x, TOP + y, z, named, names[i], ""));
    return flat;
  };
  const marks = [], names = items.map((li) => li.querySelector("h3").textContent);

  // ---- The camera: a view for each skill, in units of the board ----
  //            look at           yaw   pitch  closer
  const VIEW = [
    { t: [0, .8, 0], yaw: -.95, pitch: .30, zoom: 1.0 },
    { t: [-.75, 1.0, -.6], yaw: -.44, pitch: .38, zoom: 1.1 },
    { t: [-.1, 1.15, .1], yaw: -.60, pitch: .36, zoom: .98 },
    { t: [-2.3, .95, .7], yaw: -.86, pitch: .40, zoom: 1.28 },
    { t: [-2.7, 1.25, -2.8], yaw: -.50, pitch: .34, zoom: 1.4 },
    { t: [-.5, 1.0, -.1], yaw: -.2, pitch: .47, zoom: 1.12 },
    { t: [-.1, 1.05, .1], yaw: -.42, pitch: .42, zoom: .95, phone: { t: [-1.1, .9, -.5], zoom: .8 } },
    { t: [0, .2, 0], yaw: 0, pitch: 1.5, zoom: .8 },
  ];
  const STOPS = [[-.95, 0], [-.25, 0], [.02, 1], [.62, 1], [.92, 2], [1.62, 2], [1.86, 3], [2.32, 3], [2.56, 4], [2.92, 4], [3.16, 5], [3.6, 5], [3.78, 6], [3.9, 6], [4.42, 7]];
  const view = (now) => {
    let i = 0; while (i < STOPS.length - 2 && now > STOPS[i + 1][0]) i++;
    const [a, va] = STOPS[i], [b, vb] = STOPS[i + 1], k = smooth(a, b, now), A = VIEW[va], B = VIEW[vb];
    const get = (V, n) => (narrow && V.phone?.[n]) || V[n];
    return { t: get(A, "t").map((v, c) => mix(v, get(B, "t")[c], k)), yaw: mix(A.yaw, B.yaw, k), pitch: mix(A.pitch, B.pitch, k), zoom: mix(get(A, "zoom"), get(B, "zoom"), k) };
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

  // ---- Getting ready ----
  let paper, dark, page, mark, markDark, vao, sheets, bare, instances, shadow, depth, glyph, up = false, started = false;
  const program = (v, f, shade) => {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([type, text]) => {
      const s = gl.createShader(type); gl.shaderSource(s, text.replace("\n", `\n#define SHADOW ${shade}\n`)); gl.compileShader(s); gl.attachShader(p, s); p.log = () => gl.getShaderInfoLog(s) || gl.getProgramInfoLog(p);
    });
    gl.linkProgram(p);
    p.u = new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(p, k)) });
    return p;
  };
  const shape = (around, rings) => {                     // a slab: its top in `rings` rings, its outer wall, its inner wall (the board gets more of its points at the corners)
    const v = [], idx = [], strip = (a, b, flip) => {
      const base = v.length / 3;
      for (let i = 0; i <= around; i++) { const e = i / around * Math.PI * 2, t = rings > 1 ? e + .2 * Math.sin(4 * e) : e; v.push(t, ...a, t, ...b); }
      for (let i = 0; i < around; i++) { const p = base + i * 2; idx.push(p, p + 1, p + 2, p + 2, p + 1, p + 3); }
    };
    for (let i = 0; i < rings; i++) strip([i / rings, 1], [(i + 1) / rings, 1]);
    strip([1, 1], [1, -1]); strip([0, 1], [0, -1]);
    const o = gl.createVertexArray(); gl.bindVertexArray(o);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    for (let i = 1; i <= 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    return { o, n: idx.length };
  };
  const from = (first) => [4, 4, 4, 4, 1].forEach((n, i) => gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, STRIDE * 4, (first * STRIDE + i * 4) * 4));
  const SUN = unit([-.62, .95, -.25]), SIDE = 2048, WIDE = 8.6;
  const sunCam = (() => {
    const r = unit(cross([0, 1, 0], SUN)), u = cross(SUN, r), k = 1 / WIDE;
    return new Float32Array([r[0] * k, u[0] * k, -SUN[0] / 14, 0, r[1] * k, u[1] * k, -SUN[1] / 14, 0, r[2] * k, u[2] * k, -SUN[2] / 14, 0, 0, -.12, 0, 1]);
  })();
  const drawGlyph = () => {
    const c = document.createElement("canvas"), n = c.width = c.height = 256, x = c.getContext("2d"), px = inArcade();
    x.fillStyle = "#000"; x.fillRect(0, 0, n, n); x.fillStyle = x.strokeStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.lineWidth = 9; x.lineJoin = "round";
    x.font = px ? '215px "Press Start 2P", monospace' : "600 300px Fraunces, serif";
    x.fillText("?", px ? 142 : 128, px ? 250 : 236); if (!px) x.strokeText("?", 128, 236);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, glyph); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  };
  const begin = () => {
    started = true;
    paper = program(VERT, FRAG, 0); dark = program(VERT, FRAG, 1); page = program(PAGE_V, PAGE_F, 0); mark = program(MARK_V, MARK_F, 0); markDark = program(MARK_V, MARK_F, 1);
    const quick = gl.getExtension("KHR_parallel_shader_compile"), five = [paper, dark, page, mark, markDark];
    const wait = () => {
      if (!alive || gl.isContextLost()) return;
      if (quick && !five.every((p) => gl.getProgramParameter(p, quick.COMPLETION_STATUS_KHR))) return setTimeout(wait, 30);
      const bad = five.find((p) => !gl.getProgramParameter(p, gl.LINK_STATUS));
      if (bad) { console.warn("pieces:", bad.log()); return giveUp(); }
      instances = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, instances); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      vao = shape(64, 1); sheets = shape(144, 12);
      bare = gl.createVertexArray(); gl.bindVertexArray(bare); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      depth = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIDE, SIDE);
      for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      shadow = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadow); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers([gl.NONE]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      glyph = gl.createTexture(); drawGlyph();
      up = true; now = target(); measure();
    };
    wait();
  };
  stage.prepend(canvas);
  over = Object.assign(document.createElement("div"), { className: "piece-tags" }); over.setAttribute("aria-hidden", "true");
  stage.append(over);
  const labels = {};
  const label = (key) => (labels[key] ??= (() => { const el = document.createElement("span"), t = document.createTextNode(""), s = document.createElement("small"); el.className = "piece-tag"; el.append(t, s); over.append(el); return { el, t, s, was: "" }; })());

  const swab = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (value) => { swab.fillStyle = value; swab.fillRect(0, 0, 1, 1); return [...swab.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
  const paint = () => {
    const css = getComputedStyle(html), get = (n) => rgb(css.getPropertyValue(n).trim()), r = [1, 2, 3, 4, 5].map((i) => get("--pc-" + i));
    tone = { ramp: r, sheet: [r[0], blend(r[0], r[1], .7), blend(r[1], r[2], .5), get("--pc-dark")], gold: get("--pc-gold"), light: get("--pc-light"), dark: get("--pc-dark"), old: blend(r[3], [.72, .74, .78], .55), shade: get("--pc-shade"), page: get("--pc-page"), line: get("--contour"), edge: r[4], night: html.dataset.theme === "dark" || (!html.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches) };
  };

  // ---- Where everything is ----
  let W, H, X0 = 0, quality = 1, narrow = false, near = false, words = { right: 0, bottoms: [] }, drawn = "";
  const measure = () => {
    if (!alive) return;
    over.hidden = !up || !near;
    if (!up || (!near && canvas.width > 1)) return;
    W = html.clientWidth; H = stage.clientHeight;
    const px = inArcade() ? 3 : Math.max(1 / Math.min(2, devicePixelRatio || 1), Math.sqrt(W * H / 2.6e6)) / quality;
    const s = stage.getBoundingClientRect(), l = list.getBoundingClientRect();
    narrow = l.width > W * .6;
    words = { right: l.right - s.left, bottoms: items.map((li) => l.top - s.top + [...li.children].at(-1).getBoundingClientRect().bottom - li.getBoundingClientRect().top) };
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
  const tell = (now) => items.forEach((li, i) => {
    const a = smooth(i ? WHEN[i] + .02 : -.3, i ? WHEN[i] + .12 : -.12, now) * (i < items.length - 1 ? 1 - smooth(WHEN[i + 1] - .08, WHEN[i + 1] + .01, now) : 1);
    li.style.opacity = a.toFixed(3); li.classList.toggle("on", a > .5);
  });
  const ground = (now) => {                              // how far down the words reach, on a phone
    const b = words.bottoms; let v = b[0];
    for (let i = 1; i < b.length; i++) v = mix(v, b[i], smooth(WHEN[i] - .12, WHEN[i] + .14, now));
    return v;
  };
  const draw = () => {
    const is = [now, mouse.x, mouse.y].join(); if (is === drawn) return; drawn = is;
    tell(now);
    const flat = build(now), V = view(now), pitch = clamp(V.pitch - mouse.y * .04 * (1 - flat), .1, 1.54), yaw = V.yaw + mouse.x * .07 * (1 - flat), D = 14.5;
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], f = back.map((v) => -v), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), eye = V.t.map((v, i) => v + back[i] * D);
    let left = words.right + 24, topY = 0, U, cx, cy;
    if (narrow) { topY = ground(now) + 14; const h = H - topY; U = Math.min(W / 7.6, h / 6.4) * V.zoom; cx = W / 2; cy = topY + h * .49; }
    else { U = Math.min((W - left) / 10.4, H / 9.7) * V.zoom; cx = (left + W) / 2; cy = H * .54; }
    // The whole board keeps clear of the words, whatever the view.
    const across = (x, z) => { const q = [x - eye[0], .2 - eye[1], z - eye[2]]; return cx + dot(q, r) / dot(q, f) * U * D; };
    if (!narrow) cx += Math.max(0, words.right + 78 - Math.min(across(-4.4, -4.4), across(-4.4, 4.4), across(4.4, 4.4)));
    const kx = U * D * 2 / (W - X0), ky = U * D * 2 / H, ox = (cx - X0) / (W - X0) * 2 - 1, oy = 1 - cy / H * 2, n = 3, F = 34, zz = (F + n) / (F - n), zw = -2 * F * n / (F - n);
    const T = [-dot(r, eye), -dot(u, eye), -dot(f, eye)], cam = new Float32Array(16);
    for (let c = 0; c < 4; c++) { const R = c < 3 ? r[c] : T[0], P = c < 3 ? u[c] : T[1], Z = c < 3 ? f[c] : T[2]; cam[c * 4] = R * kx + Z * ox; cam[c * 4 + 1] = P * ky + Z * oy; cam[c * 4 + 2] = Z * zz + (c === 3 ? zw : 0); cam[c * 4 + 3] = Z; }
    const project = (x, y, z) => { const q = [x - eye[0], y - eye[1], z - eye[2]], d = dot(q, f); return [cx + dot(q, r) / d * U * D, cy - dot(q, u) / d * U * D]; };

    gl.bindBuffer(gl.ARRAY_BUFFER, instances); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * STRIDE);
    const px = inArcade() ? 1 : 0, s = canvas.width / (W - X0), H2 = canvas.height;
    const common = (p) => {
      gl.useProgram(p); gl.uniformMatrix4fv(p.u.uCam, false, cam); gl.uniformMatrix4fv(p.u.uSunCam, false, sunCam); gl.uniform1f(p.u.uPix, px); gl.uniform1i(p.u.uShadow, 0); gl.uniform1i(p.u.uMark, 1);
      gl.uniform1f(p.u.uFlat, flat); gl.uniform3fv(p.u.uShade, tone.shade); gl.uniform3fv(p.u.uPage, tone.page); gl.uniform1f(p.u.uTime, now);
      if (narrow) gl.uniform4f(p.u.uFade, -2, -1, H2 - topY * s - 26 * s, H2 - (topY - 6) * s); else gl.uniform4f(p.u.uFade, 0, (words.right + 90 - X0) * s, 1e6, 2e6);
    };
    const slabs = () => {
      gl.bindVertexArray(vao.o); gl.bindBuffer(gl.ARRAY_BUFFER, instances); from(4); gl.drawElementsInstanced(gl.TRIANGLES, vao.n, gl.UNSIGNED_SHORT, 0, count - 4);
      gl.bindVertexArray(sheets.o); from(0); gl.drawElementsInstanced(gl.TRIANGLES, sheets.n, gl.UNSIGNED_SHORT, 0, 4);
    };
    const questions = (p, layers) => marks.forEach((m) => {
      gl.useProgram(p); gl.bindVertexArray(bare); gl.uniform3fv(p.u.uRight, r); gl.uniform1f(p.u.uLean, m.lean * 1.5);
      gl.uniform4f(p.u.uAt, m.x, TOP + .06, m.z, 1.3 * out(m.up)); gl.uniform3fv(p.u.uInk, tone.gold);
      for (let i = layers - 1; i >= 0; i--) { gl.uniform1f(p.u.uDeep, i * .022); gl.uniform1f(p.u.uDim, i ? .74 : 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    });
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, glyph); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow); gl.viewport(0, 0, SIDE, SIDE); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (flat < 1) { common(dark); slabs(); common(markDark); questions(markDark, 1); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (now < -1) return;
    common(paper); gl.uniform3fv(paper.u.uSun, SUN); gl.uniform3fv(paper.u.uLine, tone.line); gl.uniform3fv(paper.u.uEdge, tone.edge); gl.uniform3fv(paper.u["uFoot[0]"], feet); slabs();
    if (flat < 1) { common(page); gl.uniform1f(page.u.uNight, (tone.night || px ? 1.6 : 1) * smooth(-.7, -.35, now)); gl.depthMask(false); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); }
    if (marks.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); common(mark); questions(mark, 4); }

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
    const settled = Math.abs(to - now) < .0005 && Math.abs(mouse.tx - mouse.x) + Math.abs(mouse.ty - mouse.y) < .002;
    now = Math.abs(to - now) < .0005 ? to : now + (to - now) * pull;
    if (!settled) { mouse.x += (mouse.tx - mouse.x) * pull * .4; mouse.y += (mouse.ty - mouse.y) * pull * .4; raf = requestAnimationFrame(frame); }
    draw();
    // A slow graphics chip gets a coarser picture instead of a stutter.
    slow = dt > .024 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 40 && quality > .5) { quality -= .2; slow = 0; measure(); }
  };
  const wake = () => { if (!raf && near && up) { last = performance.now() - 16; raf = requestAnimationFrame(frame); } };

  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near && !started) begin(); if (up) now = target(); measure(); }, { rootMargin: "40%" }).observe(run);
  addEventListener("scroll", wake, { passive: true });
  if (matchMedia("(hover: hover) and (pointer: fine)").matches)
    addEventListener("pointermove", (e) => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; wake(); }, { passive: true });
  const room = matchMedia("(min-width: 900px) and (min-height: 540px), (min-height: 560px)");
  let was = "";
  addEventListener("resize", () => {
    if (!alive) return;
    if (!room.matches) return giveUp();
    const is = [html.clientWidth, stage.clientHeight, devicePixelRatio, inArcade()].join();
    if (is !== was) { was = is; if (up) drawGlyph(); measure(); }             // a phone's address bar sliding away is a resize too
  });
  addEventListener("load", measure);
  document.fonts?.ready.then(() => { if (up && alive) drawGlyph(); measure(); });
  const repaint = () => { if (alive && up && near) { paint(); drawn = ""; draw(); } };
  new MutationObserver(repaint).observe(html, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", repaint);
  // A phone may take the graphics away from a page in the background.
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); up = false; measure(); });
  canvas.addEventListener("webglcontextrestored", begin);
  tell(-1);
  // Getting ready can wait for a quiet moment: the opening over, no scrolling.
  const calm = (f, wait) => {
    let t; const again = () => { clearTimeout(t); t = setTimeout(go, wait); };
    const go = () => { if (html.classList.contains("intro")) return again(); removeEventListener("scroll", again); f(); };
    addEventListener("scroll", again, { passive: true }); again();
  };
  calm(() => { try { if (!started) begin(); } catch (e) { giveUp(); } }, 700);
})();

// My Claude Code Setup: a network fills the window as you scroll, one tool at a
// time, and the last stretch pulls back to show that it was a brain all along.
// Point at one of its six neurons (or tap it, or tab to it) and light runs up
// from cmux to it, its part of the brain lights up and its description is back.
//
// There is no brain picture. assets/brain.bin holds one tree of about four
// thousand points, each with the point it grows from and the moment it does.
// The brain was drawn first and the tree grown to fit it (tools/grow-brain.mjs),
// so everything here only ever grows into place. A small shader draws each
// branch as a tapered line with its glow worked out as it goes, not blurred.
//
// html.brain is set in the head when the browser can do this and motion is
// allowed. If anything fails, or the text would not fit, the class comes off
// and the plain section is back: the finished brain beside the whole list.
(() => {
  const html = document.documentElement, section = document.getElementById("setup"), run = section?.querySelector(".brain-run");
  if (!run) return;
  const swab = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (name) => { swab.fillStyle = getComputedStyle(html).getPropertyValue(`--brain-${name}`).trim(); swab.fillRect(0, 0, 1, 1); return [...swab.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
  // By day the brain is ink on paper. Otherwise it is light in the night, and while the header lies
  // over that night it takes its colours. That goes for the plain version too.
  let day = false;
  const nav = document.querySelector(".nav"), shade = () => {
    const { top, bottom } = run.getBoundingClientRect(), line = nav.offsetHeight / 2;
    nav.classList.toggle("over-night", !day && top <= line && bottom >= line);
  };
  let repaint = () => {};
  const recolour = () => { day = rgb("deep")[1] > .5; shade(); repaint(); };
  new MutationObserver(recolour).observe(html, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", recolour);
  addEventListener("restyle", recolour);
  recolour();
  addEventListener("scroll", shade, { passive: true }); addEventListener("resize", shade);
  if (!html.classList.contains("brain")) return;

  const stage = run.querySelector(".brain-stage"), win = run.querySelector(".brain-window"), title = win.querySelector("h2");
  const parts = [...win.querySelectorAll(".brain-parts > li")], names = win.querySelector(".brain-names"), tags = [...names.children];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const inArcade = () => html.classList.contains("arcade");
  let alive = true, on = true, up = false, near = false, tree = null;

  // ---- The scroll: how much of a screen each part gets ----
  const STEPS = [.45, .76, .76, .66, .66, .84], ZOOM = .7, REST = .5;       // the run in brain.css is this long, and one screen
  const START = STEPS.map((_, i) => STEPS.slice(0, i).reduce((a, b) => a + b, 0)), END = START[5] + STEPS[5], ALL = END + ZOOM + REST, WHOLE_AT = END + ZOOM * .86;
  const ARRIVE = [0, .42, .42, .42, .42, .56], TELL = ARRIVE.map((v) => [v - .18, v - .04]);        // when a branch reaches its neuron, and its words fade in
  const SIX = [[606, 868], [262, 268], [622, 176], [396, 524], [828, 336], [664, 600]], HOME = SIX[0], WHOLE = [494, 462];        // the six neurons, and the middle of the brain

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
  const plain = () => {                                                     // everything the moving version put on the page
    html.classList.remove("brain"); on = false;
    parts.forEach((li) => { li.classList.remove("on"); li.style.opacity = li.style.transform = ""; });
    tags.forEach((t) => { t.style.opacity = ""; t.classList.remove("on"); }); win.removeAttribute("style"); win.classList.remove("up");
  };
  const giveUp = () => { alive = false; plain(); canvas.remove(); win.querySelectorAll(".brain-spots, .brain-hint").forEach((el) => el.remove()); };
  if (!gl) return giveUp();
  title.before(canvas);
  // A button on each neuron, described by the words it brings back.
  const spots = document.createElement("div");
  spots.className = "brain-spots"; spots.setAttribute("role", "group"); spots.setAttribute("aria-labelledby", title.id);
  parts.forEach((li, i) => {
    const b = document.createElement("button"), text = li.querySelector("p");
    text.id = `setup-part-${i + 1}`; b.type = "button"; b.style.cssText = tags[i].style.cssText;
    b.setAttribute("aria-label", tags[i].textContent); b.setAttribute("aria-describedby", text.id); spots.append(b);
  });
  const hovers = matchMedia("(hover: hover)"), hint = document.createElement("p");
  hint.className = "brain-hint"; hint.setAttribute("aria-hidden", "true"); hint.textContent = `${hovers.matches ? "Hover over" : "Tap"} a tool to read about it`;
  win.append(hint, spots);

  // ---- The tree, unpacked ----
  const hash = (i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
  const unpack = (buffer) => {
    const d = new DataView(buffer), count = d.getUint16(0, true), links = d.getUint16(2, true), N = [];
    for (let i = 0, o = 4; i < count; i++, o += 12) {
      const p = d.getUint16(o + 4, true), f = d.getUint8(o + 10), g = d.getUint8(o + 11);
      N.push({ x: d.getUint16(o, true) / 10, y: d.getUint16(o + 2, true) / 10, p: p === 65535 ? -1 : p, t: d.getUint16(o + 6, true) / 65535,
        rad: d.getUint8(o + 8) / 50, b: d.getUint8(o + 9) / 255, r: f & 7, leaf: f & 8, fork: f & 16, fold: f & 32, limb: f & 64, stem: f & 128, join: g & 1, strand: g & 2 });
    }
    // Each branch runs on into its strongest child, so a signal can follow it to the tip.
    const next = N.map(() => -1), best = N.map(() => 0), rank = (n) => (n.join || n.strand ? -1 : n.limb ? 3 : n.fold ? 2 : 1);
    N.forEach((n, i) => { if (n.p >= 0 && rank(n) > best[n.p]) { best[n.p] = rank(n); next[n.p] = i; } });
    const chain = N.map(() => -1), head = (i) => (chain[i] < 0 ? (chain[i] = N[i].p >= 0 && next[N[i].p] === i && !N[N[i].p].limb ? head(N[i].p) : i) : chain[i]);
    // A part fills in outward from its neuron: what leaves the limb further back starts later.
    const wait = N.map(() => -1), late = (i) => {
      const n = N[i], p = N[n.p];
      return wait[i] < 0 ? (wait[i] = p && !p.limb && p.r === n.r ? late(n.p) : clamp(Math.hypot((p ?? n).x - SIX[n.r][0], (p ?? n).y - SIX[n.r][1]) / 300) * .5) : wait[i];
    };
    N.map((n, i) => (n.limb || !n.r || n.r > 5 ? n.t : 1 - (1 - n.t) * (1 - late(i)))).forEach((t, i) => (N[i].t = t));
    const branches = [], thick = [], dots = [];
    N.forEach((n, i) => {
      if (n.p < 0) return;
      const a = N[n.p], z = a.p >= 0 ? N[a.p] : a, c = next[i] >= 0 ? N[next[i]] : n, pieces = n.join ? 1 : 3;
      const bend = (k, t) => .5 * (2 * a[k] + (n[k] - z[k]) * t + (2 * z[k] - 5 * a[k] + 4 * n[k] - c[k]) * t * t + (3 * a[k] - z[k] - 3 * n[k] + c[k]) * t * t * t);
      const wide = n.limb ? a.rad : Math.min(a.rad, n.rad * 1.35), from = a.r === n.r ? Math.min(a.t, n.t) : Math.max(0, n.t - .03), lit = a.limb && !n.limb ? n.b : a.b;
      for (let k = 0; k < pieces; k++) {
        const t = k / pieces, u = (k + 1) / pieces;
        (n.limb ? thick : branches).push(bend("x", t), bend("y", t), bend("x", u), bend("y", u), mix(wide, n.rad, t), mix(wide, n.rad, u), mix(from, n.t, t), mix(from, n.t, u), mix(lit, n.b, t), mix(lit, n.b, u), n.r + hash(head(i)) * .9, n.limb ? 1 : 0);
      }
    });
    for (let i = 0, o = 4 + count * 12; i < links; i++, o += 4) {           // the fine links between neighbours
      const a = N[d.getUint16(o, true)], b = N[d.getUint16(o + 2, true)];
      branches.push(a.x, a.y, b.x, b.y, .3, .3, Math.min(.98, Math.max(a.t, b.t)), 1, .22, .22, a.r + .95, 0);
    }
    let seed = 3; const any = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    N.forEach((n, i) => {
      const s = any(), z = any();
      if (n.limb || n.join || !(n.leaf ? s < .9 : n.fork ? true : s < (n.stem ? .06 : n.fold ? .17 : .3))) return;
      dots.push(n.x, n.y, n.leaf || n.fork ? 1.15 + 1.9 * z ** 3 : .95 + .9 * z * z, n.t, n.r + hash(head(i)) * .9, any(), 0, 1);
    });
    // The six limbs, for the camera and the signals: where each leaves the one before it, and how long it is.
    const limbs = [0, 1, 2, 3, 4, 5].map((r) => {
      const L = N.filter((n) => n.limb && !n.strand && n.r === r).sort((a, b) => a.t - b.t), off = N[L[0].p] ?? L[0], pts = [off, ...L];
      const far = [0]; for (let i = 1; i < pts.length; i++) far[i] = far[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      return { r, pts, far, long: far.at(-1), from: r ? off.r : -1, at: r ? off.t : 0, end: L.at(-1) };
    });
    return { branches: new Float32Array(branches), thick: new Float32Array(thick), dots: new Float32Array(dots), limbs };
  };
  const along = (limb, t) => {                                              // the point a limb has reached
    const P = limb.pts; let i = 1; while (i < P.length - 1 && P[i].t < t) i++;
    const a = P[i - 1], b = P[i], from = i === 1 && limb.r ? 0 : a.t, k = clamp((t - from) / Math.max(1e-4, b.t - from));
    return [mix(a.x, b.x, k), mix(a.y, b.y, k)];
  };

  // ---- The drawing ----
  const COMMON = `#version 300 es
  precision highp float;
  uniform vec2 uSize, uAt; uniform vec3 uCam; uniform float uPx, uPix, uInk, uBeat, uAct, uRipple;
  uniform float uGrown[7], uLit[7], uPath[7], uPick[7]; uniform vec2 uRun[7]; uniform vec4 uText, uTitle, uSoft;
  uniform vec3 uDeep, uMid, uTwig, uFold, uEdge, uGlow, uGold, uLamp, uCore;
  const vec2 HOME = vec2(${HOME.map((v) => v.toFixed(1))});
  // Lighter in the middle; the top and bottom are always the same dark as the cut paper's edge.
  vec3 ground(vec2 f) {
    vec2 q = f / uSize, u = (q - vec2(uAt.x, 1. - uAt.y)) * vec2(uSize.x / uSize.y, 1.);
    float grain = fract(52.9829 * fract(dot(floor(f), vec2(.06711, .00584)))) - .5;                                  // too fine to see, but without it so soft a change shows rings
    return mix(uMid, uDeep, max(smoothstep(0., 1.05, length(u)), smoothstep(.34, .02, min(q.y, 1. - q.y)))) + grain * (1. - uPix) / 200.;
  }
  // The branches part around the words and thin out under the header: 1 in the open, 0 behind text.
  float clearOf(vec2 p, vec4 box, float soft) { return smoothstep(0., soft, length(max(max(box.xy - p, p - box.zw), 0.))); }
  float open(vec2 f) {
    vec2 p = vec2(f.x, uSize.y - f.y) / uPx;
    return mix(1., clearOf(p, uText, uSoft.x), uSoft.y) * clearOf(p, uTitle, uSoft.z) * smoothstep(uSoft.w * .55, uSoft.w * 1.4, p.y);
  }
  float fired(float t, float who) { return who < .42 ? smoothstep(.06, 0., abs(t - fract(uBeat + who * 7.) * 1.1)) * uAct : 0.; }
  // Twigs wait for the limb to reach its neuron (.4), then spread out from there.
  float spread(int part) { float g = uGrown[part]; return part > 5 ? g : g < .4 ? 0. : .34 + (g - .4) * 1.1; }
  float wave(vec2 p) { float d = (length(p - HOME) - uRipple) / 60.; return exp(-d * d); }
  `;
  const CORNER = "vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2. - 1.;";
  const GROUND = [`void main() { ${CORNER} gl_Position = vec4(corner, 0, 1); }`, `out vec4 o; void main() { o = vec4(ground(gl_FragCoord.xy), 1); }`];
  const BRANCH = [`layout(location = 0) in vec4 aEnds; layout(location = 1) in vec4 aGrow; layout(location = 2) in vec4 aKind;
  out vec2 vP; flat out vec4 vEnds, vSize; flat out vec3 vMore;
  void main() {
    ${CORNER}
    int part = int(floor(aKind.z + .001)); float who = fract(aKind.z + .001) / .9, limb = aKind.w, grown = limb > .5 ? uGrown[part] : spread(part), t = aGrow.w;
    float k = clamp((grown - aGrow.z) / max(aGrow.w - aGrow.z, 1e-4), 0., 1.);
    vec2 mid = uSize * uAt, a = (aEnds.xy - uCam.xy) * uCam.z + mid, b = (mix(aEnds.xy, aEnds.zw, k) - uCam.xy) * uCam.z + mid;
    // Light: at the growing tip, in signals passing through, and in the one ripple at the end.
    float tip = grown < .995 ? smoothstep(mix(.1, .05, limb), 0., grown - t) * step(aGrow.z, grown) : 0.;
    vec2 pass = abs(uRun[part] - t); float light = max(tip * .8 * step(who, 1.), wave(aEnds.zw));
    light = max(light, limb > .5 ? max(smoothstep(.05, 0., min(pass.x, pass.y)), smoothstep(uPath[part] + .001, uPath[part] - .02, t) * .8) : max(fired(t, who), uPick[part] * .34));
    float young = mix(.45, 1., smoothstep(0., .16, grown - aGrow.z)), slim = inversesqrt(max(uCam.z / uPx, .6));     // close up, lines stay fine
    vec2 r = max(aGrow.xy * uCam.z * slim * young * (1. + limb * light * .8), vec2(mix(.42 * uPx, .55, uPix)));
    float halo = uPix > .5 ? .5 : uInk > 1.5 ? 1.5 * uPx : mix(7., 16., limb) * uPx + max(r.x, r.y) * 2.;
    vec2 d = b - a; float l = length(d); d = l > .001 ? d / l : vec2(1, 0);
    vec2 q = (corner.x < 0. ? a - d * (halo + r.x) : b + d * (halo + r.y)) + vec2(-d.y, d.x) * corner.y * (halo + max(r.x, r.y));
    vP = q; vEnds = vec4(a, b); vSize = vec4(r, min(aKind.xy * mix(.62, 1., uLit[part]) + light * .55, vec2(1))); vMore = vec3(halo, limb, light);
    bool none = grown <= aGrow.z || (uPix > .5 && limb < .5 && aKind.y < smoothstep(.85, .8, uCam.z) * .28 + smoothstep(.3, .18, uCam.z) * .3);         // big pixels only have room for the main lines
    gl_Position = none ? vec4(2, 2, 2, 1) : vec4(q / uSize * 2. - 1., 0, 1); gl_Position.y *= -1.;
  }`, `in vec2 vP; flat in vec4 vEnds, vSize; flat in vec3 vMore; out vec4 o;
  void main() {
    vec2 pa = vP - vEnds.xy, ba = vEnds.zw - vEnds.xy; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.);
    float r = mix(vSize.x, vSize.y, h), b = mix(vSize.z, vSize.w, h), d = length(pa - ba * h), limb = vMore.y, light = vMore.z;
    float soft = mix(.6 * uPx, .02, uPix), core = smoothstep(r + soft, r - soft, d), e = max(d - r, 0.) / vMore.x, spine = smoothstep(r, 0., d);
    float halo = uPix > .5 ? 0. : exp(-e * 5.) * (1. - smoothstep(.75, 1., e)) * (1. - core);
    if (uPix > .5 && core < .5) discard;
    float warm = max(limb, light * .75), seen = open(gl_FragCoord.xy); vec3 g = ground(gl_FragCoord.xy);
    if (uInk > .5) {                                      // on paper: first the washes and the thin lines (1), then the limbs over them (2)
      vec3 c = mix(mix(uTwig, uFold, smoothstep(.12, .55, b)), uEdge, smoothstep(.5, 1., b));
      c = mix(c, mix(uGold, uLamp, smoothstep(.35, .9, b)), max(limb, smoothstep(.36, .6, light))); c = mix(g, c, mix(.3 + .7 * b, .25 + .75 * b, limb));
      if (uInk > 1.5) { o = vec4(mix(g, c, seen), core); return; }
      o = vec4(mix(g, mix(c, g, limb), core * seen) - seen * halo * b * b * mix((g - uGlow) * .3, (g - uGold) * .5, max(limb, light)), 1); return;
    }
    vec3 c = mix(mix(uTwig, uFold, smoothstep(.3, .8, b)), uEdge, spine * smoothstep(.7, 1., b) * .7);
    c = mix(c, mix(uGold, uLamp, (.55 + .45 * spine) * smoothstep(.45, .9, b)), warm);
    if (uPix > .5) c *= mix(1., smoothstep(.1, .72, b), limb);                                                       // no glow to dim there, so the line itself dims
    float full = uPix > .5 ? 1. : mix(.3 + .6 * b, b * .94, limb);
    o = vec4(g + seen * (halo * b * b * mix(uGlow * .3, uGold * .2, max(limb, light)) * (1. + light) + (c - g) * core * full), 1);
  }`];
  // aNode: where, how big, and when it grows (or, for the six, how far its bloom is). aHow: part, chance, one of the six, how far it is there.
  const NEURON = [`layout(location = 0) in vec4 aNode; layout(location = 1) in vec4 aHow; out vec2 vP; flat out vec4 vI; flat out vec3 vMore;
  void main() {
    ${CORNER}
    int part = int(floor(aHow.x + .001)); float who = fract(aHow.x + .001) / .9, main = aHow.z, grown = spread(part);
    float there = main > .5 ? aHow.w : smoothstep(aNode.w, aNode.w + .05, grown);
    float light = max(main > .5 ? 0. : max(fired(aNode.w, who), uPick[part] * .3), wave(aNode.xy)), pop = main > .5 || grown > .97 ? 0. : exp(-(grown - aNode.w) * 26.);
    float r = max(aNode.z * uCam.z * (main > .5 ? 1. : pow(max(uCam.z / uPx, .6), -.42)), mix(.9 * uPx, .8, uPix)) * mix(.2, 1., there) * (1. + pop * .7 + light * .5);
    float R = uPix > .5 ? r + (main > .5 ? 10. : 1.) : main > .5 ? r * 11. : r * 5. + 3. * uPx;
    if (uPix > .5 && main > .5) r = floor(r) + .5; vP = corner * R; vI = vec4(r, aHow.y, main, min(1.2, uLit[part] + light * .5)); vMore = vec3(R, aNode.w, light);
    vec2 q = (aNode.xy - uCam.xy) * uCam.z + uSize * uAt; if (uPix > .5 && main > .5) q = floor(q) + .5; q += vP;
    gl_Position = there <= 0. || (uPix > .5 && main < .5 && aHow.y < smoothstep(.3, .18, uCam.z) * .8) ? vec4(2, 2, 2, 1) : vec4(q / uSize * 2. - 1., 0, 1); gl_Position.y *= -1.;
  }`, `in vec2 vP; flat in vec4 vI; flat in vec3 vMore; out vec4 o;
  void main() {
    float r = vI.x, lit = vI.w, seen = open(gl_FragCoord.xy); vec3 tint = mix(uFold, uGold, step(.86, vI.y));
    if (uPix > .5) {                                      // the arcade's are square, with no glow, and the six are cut out of what is behind them
      float d = max(abs(vP.x), abs(vP.y)), on = 1.; vec3 c = mix(tint, uEdge, .5) * mix(.7, 1., min(lit, 1.));
      if (vI.z < .5) on = step(d, r);
      else {
        float ping = r + 2. + floor(fract(uBeat * 4.) * 9.);                                                          // now and then a square goes out from it
        c = d < r - 1. ? mix(uCore, uEdge, step(max(abs(vP.x + r * .36), abs(vP.y + r * .36)), r * .17)) : d < r ? uEdge : d < r + 1. ? uDeep : uLamp;
        on = d < r + 1. ? 1. : max(step(d, r + 2.), step(ping, d) * step(d, ping + 1.) * step(.01, uAct) * step(ping, r + 5.) * step(.9, lit));
        c = mix(uTwig, c, max(step(.3, lit), step(r, d) * step(d, r + 1.)));
      }
      o = vec4(c, 1) * on * seen; return;
    }
    float d = length(vP), core = smoothstep(r + .6 * uPx, r - .6 * uPx, d), e = clamp((d - r) / (vMore.x - r), 0., 1.);
    if (uInk > .5) {                                      // on paper: a drop of ink, or a gold bead in a pale wash of its own colour
      float wash = vI.z < .5 ? exp(-e * 4.5) * (1. - e) * .3 : (exp(-e * 9.) * .75 + exp(-e * 3.2) * .5) * (1. - e) * (1. - e) * mix(.5, 1., lit);
      vec3 body = vI.z < .5 ? mix(mix(uEdge, uLamp, step(.86, vI.y)), uLamp, smoothstep(.32, .6, vMore.z)) : mix(mix(uGold, uLamp, smoothstep(.3, 1., d / r)), vec3(1), smoothstep(.8, 0., length(vP - vec2(-.26, -.3) * r) / r) * .9);
      float line = vI.z < .5 ? 0. : smoothstep(1.3 * uPx, 0., abs(d - r * 1.85)) * .7 * lit + smoothstep(2. * uPx, 0., abs(d - r * mix(1., 7., vMore.y))) * .6 * (1. - vMore.y) * step(.001, vMore.y) * step(vMore.y, .999);
      float rim = vI.z < .5 ? 0. : smoothstep(r - 2.2 * uPx, r - 1. * uPx, d), a = mix(.4, 1., min(lit, 1.));
      vec4 under = mix(vec4(vI.z < .5 ? tint : uGold, 1) * wash, vec4(uEdge, 1), clamp(line, 0., 1.));
      o = mix(under, vec4(mix(ground(gl_FragCoord.xy), mix(body, uEdge, rim), a), 1), core) * seen; return;
    }
    if (vI.z < .5) { o = vec4((core * mix(mix(tint, uLamp, vMore.z * .6), uEdge, smoothstep(r, 0., d)) + exp(-e * 4.5) * (1. - e) * tint * .38) * mix(.55, 1., lit) * seen, 0.); return; }
    vec3 body = mix(uLamp, mix(uGold, uLamp, .25), smoothstep(.35, 1., d / r));
    body = mix(body, vec3(1), smoothstep(.75, 0., length(vP - vec2(-.26, -.3) * r) / r) * .95);                      // the shine
    float bloom = vMore.y, halo = (exp(-e * 11.) * .6 + exp(-e * 3.6) * .24) * (1. - e) * (1. - e) * mix(.55, 1., lit) * (1. + sin(bloom * 3.1416) * .9);
    float ring = smoothstep(1.4 * uPx, 0., abs(d - r * 1.95)) * .34 * lit;
    ring += smoothstep(2. * uPx, 0., abs(d - r * mix(1., 7., bloom))) * .5 * (1. - bloom) * step(.001, bloom) * step(bloom, .999);
    o = vec4((core * body * mix(.86, 1., min(lit, 1.)) + (1. - core) * (halo * mix(uGold, uLamp, .25) + ring * uLamp)) * seen, 0.);
  }`];
  let kits = [], sixBuffer;
  const begin = () => {
    const make = ([v, f]) => {
      const p = gl.createProgram();
      [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([type, text]) => { const s = gl.createShader(type); gl.shaderSource(s, COMMON + text); gl.compileShader(s); gl.attachShader(p, s); });
      gl.linkProgram(p);
      return { p, u: new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(p, k)) }) };
    };
    const lay = (data, stride, how = gl.STATIC_DRAW) => {
      const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, how);
      for (let i = 0; i < stride / 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
      return [v, b];
    };
    kits = [GROUND, BRANCH, NEURON].map(make);
    const bad = kits.find((k) => !gl.getProgramParameter(k.p, gl.LINK_STATUS));
    if (bad) { if (!gl.isContextLost()) { console.warn("brain:", gl.getProgramInfoLog(bad.p)); giveUp(); } return; }
    kits[1].lays = [tree.branches, tree.thick].map((data) => [lay(data, 12)[0], data.length / 12]);
    kits[2].lay = lay(tree.dots, 8)[0]; kits[2].count = tree.dots.length / 8;
    [kits[2].six, sixBuffer] = lay(new Float32Array(48), 8, gl.DYNAMIC_DRAW);
    up = true; paint(); now = target(); measure();
  };

  // ---- Colours, from the theme's own tokens ----
  const colours = {}, paint = () => { for (const name of ["Deep", "Mid", "Twig", "Fold", "Edge", "Glow", "Gold", "Lamp", "Core"]) colours["u" + name] = rgb(name.toLowerCase()); };
  repaint = () => { paint(); drawn = ""; draw(); };

  // ---- Where everything is. False if the words would not fit. ----
  const narrow = matchMedia("(max-width: 759px), (max-width: 999px) and (orientation: portrait)");       // the words go under the drawing, as in brain.css
  let W, H, stacked = false, quality = 1, views = [], wide, whole, read, over = 0, flies = false, under = [], words, dot = [17, 8];
  const measure = () => {
    if (!alive || !on) return false;
    const bar = nav.offsetHeight; win.style.setProperty("--nav", bar + "px");
    W = win.clientWidth; H = win.clientHeight; stacked = narrow.matches;
    const phone = innerWidth < 760, high = parts.map((li) => li.offsetHeight), tall = Math.max(...high), roof = title.offsetTop + title.offsetHeight;
    const top = stacked ? Math.max(Math.min(H - tall - (phone ? 24 : 40), H * (phone ? .68 : .75)), roof + 150) : Math.max(roof + 24, (H + bar) / 2 - tall / 2);
    if (top + tall > H - 16) return false;
    win.style.setProperty("--say", top.toFixed(1) + "px");
    const left = parts[0].offsetLeft, right = left + parts[0].offsetWidth;
    words = { left, right, top, high, roof, bar };

    // Close up: a neuron sits in the middle of the room the words leave.
    const mid = (roof + top) / 2 / H, fx = (right + W) / 2 / W, fy = (H + bar) / 2 / H, close = stacked ? 1.9 * clamp(W / 362, .8, 2.2) ** .5 : 2.9 * (W * H / 1.06e6) ** .35;
    const at = stacked ? [[.5, mid + .1], [.5, mid], [.5, mid], [.5, mid], [.5, mid], [.42, mid]] : [[fx, fy + .2], [fx + .02, fy], [fx, fy - .03], [fx + .02, fy], [fx - .02, fy], [fx - .14, fy - .02]];
    views = SIX.map(([x, y], i) => ({ x, y, z: close * (i ? 1 : .86), fx: at[i][0], fy: at[i][1] }));
    wide = stacked ? { x: 640, y: 262, z: close * .74, fx: .5, fy: mid } : { x: 548, y: 300, z: Math.min(close * .74, W * .82 / 566), fx: .53, fy };

    // The whole brain, with its names: 827 units across and 844 from pstack's name to cmux.
    const base = { x: WHOLE[0], y: WHOLE[1] };
    over = 0; flies = false; under = [];
    if (stacked) {                                                          // under the heading, moving up to make room for the words
      const from = roof + 38, z = Math.min(W / 870, (H - from - 62) / 844), fit = (top - 34 - from) / 844, slack = Math.max(0, H - from - 62 - 844 * z);
      const put = (z, down) => ({ ...base, z, fx: .505, fy: (from + down + 438 * z) / H });
      over = fit < Math.min(z, .39) ? 1 : 0; flies = over && !hovers.matches;                     // no room for both: a tap flies in to the neuron, a mouse gets the words over the stem
      read = put(over ? z : Math.min(z, fit), 0); whole = hovers.matches ? read : put(z, slack * .42);
      if (over) under = tags.map((t, i) => flies || H * read.fy + (SIX[i][1] - WHOLE[1] + (t.classList.contains("down") ? +t.style.getPropertyValue("--far") : 0)) * z > top - 50);
    } else {                                                                // beside the words, so they never meet
      const z = Math.min((H - bar - 88) / 844, (W - 84 - right) / 827);
      whole = read = { ...base, z, fx: (right + 48 + W - 36) / 2 / W, fy: (bar + 46 + (H - bar - 88 - 844 * z) / 2 + 438 * z) / H };
    }
    dot = phone ? [11, 5] : [17, 8];
    const px = inArcade() ? (W < 600 ? 2 : 3) : Math.max(1 / Math.min(2, devicePixelRatio || 1), Math.sqrt(W * H / 4.8e6)) / quality;
    const [cols, rows] = [W, H].map((v) => Math.max(1, Math.round(v / px)));
    if (up && near) {
      if (canvas.width !== cols) canvas.width = cols;
      if (canvas.height !== rows) canvas.height = rows;
      canvas.style.imageRendering = inArcade() ? "pixelated" : "";
    }
    drawn = said = pinned = ""; draw();
    return true;
  };

  // ---- State: below 0 it comes into view, then ALL screens of growing, then it lets go ----
  let now = -1, last = 0, slow = 0, raf = 0, drawn = "", said = "", pinned = "", clock = 0, moved = 0, signal = { to: 0, d: 0, wait: 0 };
  const target = () => {
    const tall = stage.clientHeight, t = -run.getBoundingClientRect().top, held = run.offsetHeight - tall;
    return t < 0 ? Math.max(-1, t / tall) : Math.min(ALL, t / held * ALL);
  };
  const route = (to) => {                                                   // the way from the root to a neuron, limb by limb
    const way = []; let k = to, end = .4;
    while (k >= 0) { const l = tree.limbs[k]; way.unshift({ r: k, end, long: l.long * end / .4 }); end = l.at; k = l.from; }
    return way;
  };
  const place = (way, d) => { for (const leg of way) { if (d <= leg.long) return [leg.r, leg.end * d / leg.long]; d -= leg.long; } return null; };
  const say = (step, s, z) => {                                             // the words: one description at a time, then the names, then whichever you point at
    const is = [step, s.toFixed(3), z.toFixed(3), sel.map((v) => v.toFixed(2))].join(), any = Math.max(...sel);
    if (is === said) return;
    said = is;
    parts.forEach((li, i) => {
      const come = i > step ? 0 : i < step ? 1 : i ? smooth(...TELL[i], s) : 1, go = i < step - 1 ? 1 : i === step - 1 ? smooth(0, .13, s) : i === 5 ? smooth(0, .13, z) : 0;
      const back = smooth(.45, 1, sel[i]), seen = Math.max(come * (1 - go), back);
      li.style.opacity = seen.toFixed(3); li.style.transform = seen < 1 ? `translateY(${(z === 1 || back ? (1 - back) * 8 : (1 - come) * 12 - go * 12).toFixed(1)}px)` : "";
      li.classList.toggle("on", seen > .5);
    });
    tags.forEach((t, i) => { t.style.opacity = (smooth(.66 + i * .025, .8 + i * .025, z) * (under[i] ? 1 - any : mix(1, .5, any * (1 - sel[i])))).toFixed(3); t.classList.toggle("on", sel[i] > .5); });
    hint.style.opacity = (smooth(.9, 1, z) * (1 - smooth(0, .5, any))).toFixed(3);
    win.classList.toggle("up", now >= WHOLE_AT && !(flies && any));
  };
  const pin = (cam) => {                                                    // the names and the buttons stay on their neurons
    const is = [cam.z.toFixed(4), (W * cam.fx - cam.x * cam.z).toFixed(1), (H * cam.fy - cam.y * cam.z).toFixed(1)];
    if (is.join() === pinned) return;
    pinned = is.join(); ["--zoom", "--ox", "--oy"].forEach((name, i) => win.style.setProperty(name, is[i] + "px"));
  };

  // ---- Pointing at a neuron ----
  let picked = -1, kept = false, leaving = 0, entering = 0; const sel = [0, 0, 0, 0, 0, 0], path = [0, 0, 0, 0, 0, 0, 0];
  const pick = (i, keep = false) => { clearTimeout(leaving); clearTimeout(entering); kept = keep; if (i !== picked) { picked = i; reached = false; } moved = clock; wake(); };
  const leave = () => { clearTimeout(leaving); if (!kept) leaving = setTimeout(() => pick(-1), 900); };          // long enough to reach the words, which hold it open
  let reached = false;
  const follow = (dt) => {                                                  // ease towards what is picked; true while anything still moves
    let busy = false;
    for (let i = 0; i < 6; i++) { const to = i === picked && now >= WHOLE_AT ? 1 : 0; if (sel[i] !== to) { sel[i] = clamp(sel[i] + Math.sign(to - sel[i]) * dt / .26); busy = true; } }
    const way = picked >= 0 && now >= WHOLE_AT ? route(picked) : []; let open = true;
    for (const leg of way) if (open) {                                      // the light has to come up from cmux, limb by limb
      const by = dt * 2600 * leg.end / leg.long, gap = leg.end + .02 - path[leg.r];
      if (Math.abs(gap) > .0005) { path[leg.r] += clamp(gap, -by, by); busy = true; }
      open = Math.abs(gap) <= by;
    }
    for (let i = 0; i < 6; i++) if (path[i] && !way.some((l) => l.r === i)) { path[i] = Math.max(0, path[i] - dt * 1.5); busy = true; }
    if (way.length && open && !reached) { reached = true; signal = { to: picked, d: -1, wait: .9, hit: picked, when: clock }; }
    return busy;
  };
  const glide = (a, b, t) => {                                              // zoom evenly, and pan only as fast as the zoom allows
    const z = Math.exp(mix(Math.log(a.z), Math.log(b.z), t)), w = Math.abs(a.z - b.z) < .01 ? t : (1 / z - 1 / a.z) / (1 / b.z - 1 / a.z);
    return { x: mix(a.x, b.x, w), y: mix(a.y, b.y, w), z, fx: mix(a.fx, b.fx, t), fy: mix(a.fy, b.fy, t) };
  };
  const draw = () => {
    if (!on || !views.length) return;
    let step = 0; while (step < 5 && now >= START[step + 1]) step++;
    const s = clamp((now - START[step]) / STEPS[step]), z = clamp((now - END) / ZOOM), enter = smooth(-.7, -.1, now);
    say(step, s, z);
    if (!up || !near) return;

    // How far each part has grown, and how bright it is.
    const grown = [0, 0, 0, 0, 0, 0, 0], lit = [0, 0, 0, 0, 0, 0, 0], bloom = [0, 0, 0, 0, 0, 0], any = Math.max(...sel), runs = new Float32Array(14).fill(-9), all = smooth(.3, .75, z);
    for (let i = 0; i < 6; i++) {
      const v = clamp((now - START[i]) / STEPS[i]), begins = i === 5 ? .28 : 0;                                      // AWS waits for the light to go back to gstack
      grown[i] = !i ? .34 * enter + .66 * clamp(now / STEPS[0] / .95) : v < ARRIVE[i] ? .4 * smooth(-.15, 1.1, (v - begins) / (ARRIVE[i] - begins)) * (v > begins ? 1 : 0) : .4 + .6 * (1 - (1 - clamp((v - ARRIVE[i]) / (.92 - ARRIVE[i]))) ** 1.5);
      const after = i < 5 ? smooth(.1, .45, (now - START[i + 1]) / STEPS[i + 1]) : 0;
      lit[i] = mix(mix(mix(1, .35, after), 1, all), mix(-.4, 1.3, sel[i]), any);
      bloom[i] = i ? clamp((v - ARRIVE[i] + .02) / .26) : clamp((now + .55) / .4);
    }
    grown[6] = smooth(.16, .72, z); lit[6] = mix(1, 0, any);
    // gstack also finishes the feature: before AWS, the light goes back to it.
    if (step === 5 && s < .27) {
      const out = route(4), home = route(1), split = out.findIndex((l, i) => l.r !== home[i]?.r), back = [];
      out.slice(split).reverse().forEach((l) => back.push([l.r, l.end, 0, l.long]));
      const fork = home[split - 1], turn = out[split - 1]; if (fork && turn) back.push([fork.r, turn.end, fork.end, Math.abs(fork.end - turn.end) / .4 * tree.limbs[fork.r].long]);
      let d = clamp((s - .06) / .2) * back.reduce((a, l) => a + l[3], 0);
      for (const l of back) { if (d <= l[3]) { runs[l[0] * 2 + 1] = mix(l[1], l[2], d / l[3]); break; } d -= l[3]; }
    }
    if (step === 5) lit[1] = Math.max(lit[1], smooth(.2, .27, s) * (1 - smooth(.5, .8, s)));
    // Now and then a signal runs up from cmux to where you are.
    const act = clamp(1 - (clock - moved - 20) / 3), here = signal.to, arrived = grown[here] >= .4;
    if (act > 0 && signal.d >= 0 && arrived) { const p = place(route(here), signal.d); if (p) runs[p[0] * 2] = p[1]; }

    // The camera stays on the tip of what is growing.
    let cam = views[step];
    if (step === 5 && s < .58) {                                            // back a little to see the light reach gstack, then in to AWS
      const a = s < .27 ? views[4] : wide, b = s < .27 ? wide : views[5], e = s < .27 ? smooth(0, .17, s) : smooth(.27, .58, s);
      cam = Object.fromEntries(["x", "y", "z", "fx", "fy"].map((k) => [k, mix(a[k], b[k], e)]));
    } else if (step && s < .5) {
      const a = views[step - 1], b = views[step], [tx, ty] = along(tree.limbs[step], grown[step]), w = smooth(0, .34, s), e = smooth(0, .46, s), k = smooth(.3, .46, s);
      const far = Math.hypot(b.x - a.x, b.y - a.y), dip = 1 - Math.sin(Math.PI * e) * clamp(far / 1100, 0, .34);
      cam = { x: mix(mix(a.x, tx, w), b.x, k), y: mix(mix(a.y, ty, w), b.y, k), z: mix(a.z, b.z, e) * dip, fx: mix(a.fx, b.fx, e), fy: mix(a.fy, b.fy, e) };
    }
    let out = smooth(0, .74, z); const room = smooth(0, 1, any);
    if (z > 0) cam = glide(views[5], whole, out);
    if (room && flies) {
      const sum = sel.reduce((a, b) => a + b), at = Object.fromEntries(Object.keys(whole).map((k) => [k, views.reduce((a, v, i) => a + v[k] * sel[i] / sum, 0)]));
      cam = glide(cam, { ...at, z: at.z * .8 }, room); out *= 1 - room;
    } else if (room && whole !== read) cam = glide(cam, read, room);
    if (z > .5) pin(cam);
    // The clearing the words stand in: it fits the description on show, and closes when there is none.
    const lift = step === 5 && !stacked ? Math.max(smooth(.06, .4, z), smooth(.06, .17, s) * (1 - smooth(.27, .4, s))) : smooth(.06, .4, z);
    const { left, right, top, high, roof, bar } = words, deep = step ? mix(high[step - 1], high[step], smooth(.1, .3, s)) : high[0];
    const text = stacked ? [-W, top - 14, W * 2, H * 2] : [left - 26, roof, right + 4, top + deep + 4], head = stacked ? [-W, 0, W * 2, roof + 2] : [left - 26, 0, left + title.offsetWidth - 20, roof - 6];
    const soft = [stacked ? H * .1 : 120, Math.max(1 - lift, over * any), stacked ? 46 : 110, bar];
    const ripple = z > .7 && z < 1 ? mix(-160, 1080, (z - .7) / .3) : -999;
    const is = [now.toFixed(4), act > 0 ? clock.toFixed(3) : 0, any && sel.concat(path).map((v) => v.toFixed(3))].join();
    if (is === drawn) return;
    drawn = is;

    const px = canvas.width / W, size = mix(dot[0], dot[1], out), six = [];
    views.forEach((v, i) => {
      const b = bloom[i], there = i ? smooth(0, .3, b) : smooth(0, .5, b), kick = signal.hit === i ? Math.max(0, 1 - (clock - signal.when) / .5) ** 2 * act : 0;
      six.push(v.x, v.y, (inArcade() ? mix(9.5, dot[1] + 2.5, out) : size) / cam.z * (1 + Math.sin(Math.PI * b) * (1 - b) * 1.1 + kick * mix(.22, .5, any) + sel[i] * .4) * mix(.8, 1, Math.max(0, Math.min(1, lit[i]))), b, i, 0, 1, there);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, sixBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(six));
    gl.viewport(0, 0, canvas.width, canvas.height);
    const use = ({ p, u }) => {
      gl.useProgram(p);
      gl.uniform2f(u.uSize, canvas.width, canvas.height); gl.uniform2f(u.uAt, cam.fx, cam.fy); gl.uniform3f(u.uCam, cam.x, cam.y, cam.z * px);
      gl.uniform1f(u.uPx, px); gl.uniform1f(u.uPix, inArcade() ? 1 : 0); gl.uniform1f(u.uInk, day ? 1 : 0); gl.uniform1f(u.uBeat, clock * .16); gl.uniform1f(u.uAct, act); gl.uniform1f(u.uRipple, ripple);
      gl.uniform1fv(u["uGrown[0]"], grown); gl.uniform1fv(u["uLit[0]"], lit); gl.uniform2fv(u["uRun[0]"], runs); gl.uniform1fv(u["uPath[0]"], path); gl.uniform1fv(u["uPick[0]"], [...sel, 0]);
      gl.uniform4fv(u.uText, text); gl.uniform4fv(u.uTitle, head); gl.uniform4fv(u.uSoft, soft);
      for (const k in colours) gl.uniform3fv(u[k], colours[k]);
    };
    const [ground, branch, neuron] = kits;
    gl.disable(gl.BLEND); use(ground); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const lines = ([lay, count]) => { gl.bindVertexArray(lay); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); };
    use(branch); if (!inArcade()) gl.enable(gl.BLEND);
    gl.blendEquation(day ? gl.MIN : gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); branch.lays.forEach(lines);                 // the brightest light wins, or the darkest ink, so joints never count twice
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
    if (day) { gl.uniform1f(branch.u.uInk, 2); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); lines(branch.lays[1]); }
    gl.blendFunc(gl.ONE, day || inArcade() ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE_MINUS_SRC_COLOR);
    use(neuron); gl.bindVertexArray(neuron.lay); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, neuron.count);
    gl.bindVertexArray(neuron.six); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 6);
  };

  const frame = (t) => {
    raf = 0;
    if (!near || !on || !alive) return;
    const dt = clamp((t - last) / 1000, .001, .05), to = target(); last = t; clock += dt;
    now = Math.abs(to - now) < .0004 ? to : now + (to - now) * (1 - Math.exp(-dt * 14));
    if (picked >= 0 && to < WHOLE_AT && !spots.querySelector(":focus-visible")) pick(-1);
    const busy = follow(dt);
    if (up) {
      const at = picked >= 0 ? picked : now >= END + ZOOM * .8 ? 1 + Math.floor(clock / 3) % 5 : START.findLastIndex((v) => now >= v), long = route(signal.to).reduce((a, l) => a + l.long, 0);
      if (signal.wait > 0) { if ((signal.wait -= dt) <= 0) signal = { ...signal, to: Math.max(0, at), d: 0 }; }
      else if ((signal.d += dt * 520) > long) { if (now >= START[signal.to]) signal = { ...signal, hit: signal.to, when: clock }; signal.d = -1; signal.wait = 1.1; }
    }
    draw();
    // A slow graphics chip gets a coarser picture instead of a stutter.
    slow = dt > .024 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 40 && quality > .5 && up) { quality -= .2; slow = 0; measure(); }
    if (now !== to || busy || (up && clock - moved < 23)) raf = requestAnimationFrame(frame);        // left alone, it settles and stops
  };
  const wake = () => { if (!raf && near && on && alive) { last = performance.now() - 16; raf = requestAnimationFrame(frame); } };

  // ---- Getting ready, and keeping up with the window ----
  let asked = false;
  const fetchTree = async () => {
    if (asked) return; asked = true;
    try {
      const r = await fetch("assets/brain.bin?v=1"); if (!r.ok) throw new Error(r.status);
      tree = unpack(await r.arrayBuffer()); if (alive) { begin(); wake(); }
    } catch (e) { console.warn("brain:", e); giveUp(); }
  };
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const decide = () => {
    if (!alive) return;
    html.classList.add("brain"); on = true;
    if (still.matches || !measure()) plain(); else wake();
  };
  let was = "";
  const changed = () => {
    const is = [html.clientWidth, on ? stage.clientHeight : innerHeight, devicePixelRatio, inArcade()].join();
    if (is !== was) { was = is; paint(); decide(); }                        // a phone's address bar sliding away is a resize too
  };
  decide();
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { fetchTree(); moved = clock; now = target(); measure(); wake(); } }, { rootMargin: "40%" }).observe(run);
  addEventListener("scroll", () => { moved = clock; wake(); }, { passive: true });
  addEventListener("resize", changed);
  addEventListener("load", decide);
  const calm = () => {                                                      // unpack it early, but never during the opening or a scroll
    let t; const go = () => { if (html.classList.contains("intro")) return again(); removeEventListener("scroll", again); fetchTree(); };
    const again = () => { clearTimeout(t); t = setTimeout(go, 500); };
    addEventListener("scroll", again, { passive: true }); again();
  };
  calm();
  document.fonts?.ready.then(decide);
  still.addEventListener("change", decide);
  // Reaching a link with the keyboard brings its part into view.
  parts.forEach((li, i) => li.addEventListener("focusin", (e) => {
    if (!on || li.classList.contains("on") || !e.target.matches(":focus-visible")) return;
    scrollTo({ top: run.getBoundingClientRect().top + scrollY + (START[i] + STEPS[i] * .8) / ALL * (run.offsetHeight - stage.clientHeight) });
  }));
  // The neurons and their names: hover shows, a click or a tap keeps, anywhere else lets go.
  [...spots.children].forEach((b, i) => {
    for (const el of [b, tags[i].firstElementChild]) {
      el.addEventListener("pointerenter", (e) => {                          // brushing past another on the way to the words does not switch to it
        if (e.pointerType === "touch") return;
        clearTimeout(entering); entering = setTimeout(() => pick(i, kept && i === picked), picked < 0 || picked === i ? 0 : 140);
      });
      el.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") { clearTimeout(entering); leave(); } });
      el.addEventListener("click", () => pick(i, true));
    }
    b.addEventListener("focus", () => {
      if (!on || !b.matches(":focus-visible")) return;
      if (now < WHOLE_AT) scrollTo({ top: run.getBoundingClientRect().top + scrollY + (END + ZOOM + .1) / ALL * (run.offsetHeight - stage.clientHeight) });
      pick(i, true);
    });
    b.addEventListener("blur", () => { if (picked === i) pick(-1); });
    parts[i].addEventListener("pointerenter", () => { if (picked === i) clearTimeout(leaving); });
    parts[i].addEventListener("pointerleave", (e) => { if (picked === i && e.pointerType !== "touch") leave(); });
  });
  win.addEventListener("pointermove", (e) => { if (picked >= 0 && e.pointerType !== "touch" && !e.target.closest("button, .brain-names b, .brain-parts") && (stacked ? e.movementY > 0 : e.movementX < 0)) leave(); });       // still on its way to them
  win.addEventListener("click", (e) => { if (picked >= 0 && !e.target.closest("button, .brain-names b, .brain-parts")) pick(-1); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && picked >= 0) pick(-1); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); up = false; });
  canvas.addEventListener("webglcontextrestored", () => { if (tree && alive) { begin(); wake(); } });
})();

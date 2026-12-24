// Experience: the page turns into a trail map, and the mountain on it stands up
// out of fifteen sheets of paper. A trail runs down it past a flag for each
// stop and becomes the line of the timeline underneath.
//
// Like the tunnel (dive.js) it is one small shader: for each pixel it walks down
// through the sheets until it meets paper, then shades it with the shadows of
// the sheets above. The land is worked out once, in a worker (this same file).
//
// html.climb is set in the head when the browser can do this and motion is
// allowed. If anything fails the class comes off and the plain section is back.
(() => {
  const K = 15, SIZE = [4.6, 3.6], TEX = [644, 504], RISE = [64, 50];     // sheets of paper; the map in its own units and in texels; the skip map
  const LEVEL = (k) => .07 + .885 * (k - 1) / K;         // the height sheet k is cut at, as a part of the summit's
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

  if (!self.document) {                                  // ---- In the worker: the land ----
    const lattice = Float32Array.from({ length: 4096 }, (_, i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); });
    const noise = (x, y) => {
      const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y;
      const a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10);
      const at = (i, j) => lattice[((X + i) & 63) + (((Y + j) & 63) << 6)], p = at(0, 0), q = at(1, 0), r = at(0, 1);
      return p + (q - p) * a + (r - p) * b + (p - q - r + at(1, 1)) * a * b;
    };
    const ridge = (x, y) => 1 - Math.abs(noise(x, y) * 2 - 1);
    const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.max(a, b) + h * h * k * .25; };
    const land = (x, y) => {                             // height, 0 to about 1
      const wx = x + .22 * (noise(x * 1.6 + 9, y * 1.6 + 2) - .5) + .07 * (noise(x * 4 + 3, y * 4) - .5);
      const wy = y + .22 * (noise(x * 1.6 + 31, y * 1.6 + 17) - .5) + .07 * (noise(x * 4, y * 4 + 8) - .5);
      const cone = (cx, cy, r, h, e) => { const d = Math.hypot(wx - cx, (wy - cy) * 1.12) / r; return d < 1 ? h * (1 - d) ** e : 0; };
      // The summit, two shoulders and a foothill, each with spurs running down it.
      const spur = (cx, cy, n, o, r) => { const X = wx - cx, Y = wy - cy, d = Math.hypot(X, Y);
        return 1 + .3 * smooth(.04, r, d) * (Math.abs(Math.sin(Math.atan2(Y, X) * n + o + 1.1 * noise(wx * 1.5 + o, wy * 1.5))) - .62); };
      let h = cone(0, .05, 1.5, 1.09, 1.3) * spur(0, .05, 2.5, .5, .5);
      h = smax(h, cone(-.9, .16, .92, .52, 1.15) * spur(-.9, .16, 1.5, 2, .35), .14);
      h = smax(h, cone(.95, .3, .98, .62, 1.15) * spur(.95, .3, 2, .9, .35), .14);
      h = smax(h, cone(.4, -.66, .66, .3, 1.05), .12);
      h = Math.max(0, h - .1) / .97 * (.9 + .2 * ridge(wx * 2.7, wy * 2.7 + 4));
      return h + .05 * noise(x * 1.5 + 40, y * 1.5 + 12);
    };
    const [w, h] = TEX, map = new Float32Array(w * h * 4);         // height, steepness, distance to the trail, how far along it
    const X = (i) => ((i + .5) / w - .5) * SIZE[0], Y = (j) => (.5 - (j + .5) / h) * SIZE[1], cell = SIZE[0] / w;
    const top = { h: 0, x: 0, y: 0 };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = land(X(i), Y(j)); map[(j * w + i) * 4] = v;
      if (v > top.h) Object.assign(top, { h: v, x: X(i), y: Y(j) });
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const at = (I, J) => map[(clamp(J, 0, h - 1) * w + clamp(I, 0, w - 1)) * 4], k = (j * w + i) * 4;
      map[k + 1] = Math.max(.015, Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * cell));
      map[k + 2] = 1;
    }
    // How steeply the land can possibly rise from each spot on, so that a line of
    // sight high above it can skip the sheets it cannot touch. Coarse, and never too low.
    const [cw, ch] = RISE, high = new Float32Array(cw * ch), low = high.slice().fill(9), slope = high.slice(), rise = high.slice();
    for (let J = 0; J < ch; J++) for (let I = 0; I < cw; I++) {
      const c = J * cw + I;
      for (let y = Math.max(0, Math.floor(J * h / ch) - 1); y < Math.min(h, (J + 1) * h / ch + 1); y++) for (let x = Math.max(0, Math.floor(I * w / cw) - 1); x < Math.min(w, (I + 1) * w / cw + 1); x++) {
        const k = (y * w + x) * 4;
        high[c] = Math.max(high[c], map[k]); low[c] = Math.min(low[c], map[k]); slope[c] = Math.max(slope[c], map[k + 1]);
      }
    }
    const NEAR = 4, over = Array.from({ length: cw * ch }, (_, n) => 1 / Math.max(1e-3, Math.hypot(Math.max(0, n % cw - 1) * SIZE[0] / cw, Math.max(0, Math.floor(n / cw) - 1) * SIZE[1] / ch)));
    for (let J = 0; J < ch; J++) for (let I = 0; I < cw; I++) {
      const c = J * cw + I, from = I && J && I < cw - 1 && J < ch - 1 ? low[c] : 0; let most = .05;
      for (let y = 0; y < ch; y++) { const dy = Math.abs(y - J); for (let x = 0; x < cw; x++) {
        const n = y * cw + x, dx = Math.abs(x - I), v = dx <= NEAR && dy <= NEAR ? slope[n] : (high[n] - from) * over[dy * cw + dx];
        if (v > most) most = v;
      } }
      rise[c] = most;
    }
    // The trail, from the summit down. It walks along the middle of one sheet's
    // ledge, then takes the stairs: [sheet, from, to], in degrees (0 is towards you).
    const LEDGES = [[13, 30, 26], [11, 26, -34], [8, -40, 40], [5, 46, -16], [2, -24, -46]];
    const stops = [[top.x, top.y]];
    const stand = (deg, k) => {                          // the point in this direction where the slope is that high
      const a = deg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), want = LEVEL(k + .5) * top.h; let r = .02;
      while (r < 2 && land(top.x + dx * r, top.y + dy * r) > want) r += .003;
      stops.push([top.x + dx * r, top.y + dy * r]);
    };
    const flat = [];                                     // which bends lie along a ledge
    LEDGES.forEach(([k, from, to]) => { flat.push(stops.length); const n = Math.max(1, Math.round(Math.abs(to - from) / 7)); for (let i = 0; i <= n; i++) stand(from + (to - from) * i / n, k); flat.push(stops.length - 1); });
    stand(-48, .4);
    const path = [], n = stops.length;
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < 20; s++) {
      const t = s / 20, p = [stops[Math.max(0, i - 1)], stops[i], stops[i + 1], stops[Math.min(n - 1, i + 2)]];
      path.push([0, 1].map((c) => .5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t ** 3)));
    }
    path.push(stops[n - 1]);
    const run = [0]; for (let i = 1; i < path.length; i++) run[i] = run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    const long = run[run.length - 1], R = Math.ceil(.07 / cell);
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i], len = (bx - ax) ** 2 + (by - ay) ** 2;
      const ci = Math.round((ax / SIZE[0] + .5) * w), cj = Math.round((.5 - ay / SIZE[1]) * h);
      for (let J = Math.max(0, cj - R); J <= Math.min(h - 1, cj + R); J++) for (let I = Math.max(0, ci - R); I <= Math.min(w - 1, ci + R); I++) {
        const x = X(I), y = Y(J), t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len), d = Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t), k = (J * w + I) * 4;
        if (d < map[k + 2]) { map[k + 2] = d; map[k + 3] = mix(run[i - 1], run[i], t) / long; }
      }
    }
    const way = path.map(([x, y], i) => [x, y, land(x, y), run[i] / long]);
    return postMessage({ map, rise, peak: top.h, long, way, flat: flat.map((i) => run[i * 20] / long) }, [map.buffer]);
  }

  const html = document.documentElement;
  if (!html.classList.contains("climb")) return;
  const run = document.querySelector(".climb-run"), stage = run.querySelector(".climb-stage"), wrap = document.querySelector(".timeline-wrap");
  const src = document.currentScript.src, canvas = Object.assign(document.createElement("canvas"), { className: "climb-land", width: 1, height: 1 });
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
  let alive = true, over = null;
  const giveUp = () => { alive = false; html.classList.remove("climb"); canvas.remove(); over?.remove(); };
  if (!gl || getComputedStyle(stage).position !== "sticky") return giveUp();      // no WebGL 2, or climb.css didn't arrive

  const FRAG = `#version 300 es
  precision highp float;
  uniform sampler2D uMap, uRise;
  uniform vec2 uRes, uAt, uSize, uSun;                   // uAt: where the camera's target is on the canvas; uSun: towards the light, per unit of height
  uniform float uPx, uU, uFar, uLevel[${K + 1}], uZ[${K + 1}], uFill[${K + 1}], uInk, uWalked, uLong, uPix, uFlat[10], uTall;
  uniform mat3 uEye;
  uniform vec3 uTarget, uCol[${K + 1}], uShade, uEdge, uLine, uPath, uBand;
  out vec4 o;
  vec4 at(vec2 p) {
    if (uPix > .5) p = (floor(p * 26.) + .5) / 26.;
    vec2 uv = vec2(p.x, -p.y) / uSize + .5;
    return max(uv.x, uv.y) > 1. || min(uv.x, uv.y) < 0. ? vec4(0., 1., 1., 0.) : textureLod(uMap, uv, 0.);
  }
  float edge(vec4 m, int k) { return (m.r - uLevel[k]) / max(m.g, .12); }      // distance to the cut edge of sheet k: above zero there is paper
  float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - .5; }
  float lit(vec2 p, float z, int k) {                    // how much sun gets past the sheets above
    float l = 1.;
    for (int j = k + 1; j <= min(k + 7, ${K}); j++) {
      float gap = uZ[j] - z; if (gap < .002) continue;
      float soft = .006 + .16 * gap;
      l *= 1. - (j == k + 1 ? .62 : .34) * smoothstep(-soft, soft, edge(at(p + uSun * gap), j));
    }
    return l;
  }
  vec4 trail(vec4 m, float aa) {                         // dashes on a strip of paper
    if (m.a > uWalked || m.b > .05) return vec4(0.);
    float s = abs(fract(m.a * uLong / .085) - .5) * .085;
    float strip = clamp((.0195 - m.b) / aa + .5, 0., 1.), dash = clamp((.0088 - length(vec2(max(0., s - .013), m.b))) / aa + .5, 0., 1.);
    return vec4(mix(uBand, uPath, dash), strip);
  }
  vec3 dir, from;
  vec2 on(float z) { return (from + dir * (z - from.z) / dir.z).xy; }        // where the ray is at this height
  void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) * uPx, p = px - uAt;
    dir = uEye * vec3(p.x, -p.y, uU * uFar); from = uTarget - uEye[2] * uFar;
    vec3 col = vec3(0.); float a = 0., rem = 1.;
    float slant = mix(1., 1. / max(.25, -normalize(dir).z), .6);
    float reach = length(dir.xy) / -dir.z;               // how far the ray gets while it sinks by 1
    // From the top sheet down, looking no closer than needed: most sheets
    // are skipped, or ruled out by a glance at the land on either side.
    int k = ${K}; vec2 w = on(uZ[${K}]); vec4 M = at(w);
    for (int i = 0; i < ${K} && k > 0 && rem > .01; i++) {
      if (uFill[k] <= 0.) break;
      float drop = uZ[k] - uZ[k - 1], under = uLevel[k] - M.r - .01, climb = reach * textureLod(uRise, vec2(w.x, -w.y) / uSize + .5, 0.).r;
      if (uPix < .5 && under > climb * drop) {           // far below this sheet: on to the first one it could possibly meet
        k = max(0, k - max(1, int(under / (climb * uTall + uLevel[2] - uLevel[1])))); w = on(uZ[k]); M = at(w);
        continue;
      }
      float aa = (uZ[k] - from.z) / dir.z * uPx * slant;
      vec2 below = on(uZ[k - 1]); vec4 N = at(below);
      float g = max(M.g, N.g);                           // could the land reach up to it in between? (a tip can hide between two looks)
      bool hit = uPix > .5 || .5 * (M.r + N.r + g * distance(w, below)) > uLevel[k] - aa * max(.12, g);
      for (int m = 0; hit && m < 3 && rem > .01; m++) {  // the top of the sheet, then two steps down its side
        if (m > 0 && drop < .004) break;
        float s = float(m) * .3; vec2 v = mix(w, below, s); vec4 L = m == 0 ? M : at(v);
        float d = edge(L, k), cover = uPix > .5 ? step(0., d) : clamp(d / (1.4 * aa) + .5, 0., 1.);
        if (cover <= 0.) continue;
        vec3 c = uCol[k];
        float l = lit(v, uZ[k] - drop * s, k);
        if (m == 0) {
          vec4 way = trail(L, aa);
          c = mix(c, way.rgb, way.a) * mix(uShade, vec3(1.), l);
          float rim = 1. - smoothstep(.8 * aa, 2.6 * aa, d);
          if (rim > 0. && uPix < .5) c = mix(c, uEdge, (.1 + .55 * l) * rim * smoothstep(0., .008, d - edge(at(v + uSun * .02), k)));
        } else {
          vec4 way = trail(L, aa);
          for (int i = 0; i < 10; i += 2) way.a *= 1. - step(uFlat[i], L.a) * step(L.a, uFlat[i + 1]);     // it only hangs over the edge on the stairs
          c = mix(c, way.rgb, way.a);
          c = mix(c * uShade, c, .25 + .2 * l) * (m == 1 ? .94 : .8);
        }
        c += grain(p * 1.3 + float(k) * 17.) * .02 * (1. - uPix);
        cover *= uFill[k];
        col += rem * cover * c; a += rem * cover; rem *= 1. - cover;
      }
      k--; w = below; M = N;
    }
    if (rem > .01) {                                     // the page itself: shadows and the printed map
      float aa = -from.z / dir.z * uPx * slant; vec2 page = on(0.);
      if (w != page) { w = page; M = at(w); }
      float s = (1. - lit(w, 0., 0)) * .55;
      col += rem * s * uShade * uShade * .55; a += rem * s; rem *= 1. - s;
      float line;
      if (uPix > .5) {                                   // blocks: wherever the next one over is on another sheet
        vec3 n = vec3(M.r, at(w + vec2(.0385, 0.)).r, at(w - vec2(0., .0385)).r) / uLevel[1];
        n = floor(mix(n, 1. + (n - 1.) * .5 * uLevel[1] / (uLevel[2] - uLevel[1]), step(1., n)));
        line = max(step(.5, abs(n.x - n.y)), step(.5, abs(n.x - n.z)));
      } else {
        float n = M.r / uLevel[1] * 5., i = floor(n + .5), near = abs(n - i) * uLevel[1] / 5. / M.g, bold = step(mod(i, 5.), .5);
        line = (1. - smoothstep((.35 + .35 * bold) * aa, (1.3 + .5 * bold) * aa, near)) * step(.3, n) * mix(.3, .52, bold);
      }
      line *= smoothstep(1.04 - 1.1 * uInk, 1.12 - 1.1 * uInk, M.r / uLevel[${K}] * .955);                   // drawn from the summit outwards
      vec2 rim = 1. - abs(w) / uSize * 2.;                // the map has no edge
      line *= smoothstep(0., .16, min(rim.x, rim.y)) * smoothstep(0., .16, px.y / (uRes.y * uPx)) * smoothstep(1., .86, px.y / (uRes.y * uPx));
      col += rem * line * uLine; a += rem * line; rem *= 1. - line;
      vec4 way = trail(M, aa);
      col += rem * way.a * way.rgb; a += rem * way.a;
    }
    o = vec4(col, a);
  }`;
  // ---- The land arrives from the worker while the shader is being compiled ----
  let u, prog, land = null, up = false;
  const begin = () => {
    const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(made, s); return s; };
    const made = prog = gl.createProgram();
    shader(gl.VERTEX_SHADER, "#version 300 es\nin vec2 v;void main(){gl_Position=vec4(v,0,1);}");
    const fs = shader(gl.FRAGMENT_SHADER, FRAG);
    gl.bindAttribLocation(prog, 0, "v"); gl.linkProgram(prog);
    const worker = new Worker(src);
    worker.onerror = giveUp;
    worker.onmessage = ({ data: { map, rise, ...rest } }) => {
      worker.terminate();
      if (!alive || prog !== made) return;
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) { console.warn("climb:", gl.getShaderInfoLog(fs)); giveUp(); } return; }
      land = rest; land.way.forEach((p) => { p[4] = 0; while (p[4] < K && p[2] >= LEVEL(p[4] + 1) * land.peak) p[4]++; });      // the sheet it stands on
      u = new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(prog, k)) });
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      [[gl.RGBA16F, TEX, gl.RGBA, map, gl.LINEAR], [gl.R16F, RISE, gl.RED, rise, gl.NEAREST]].forEach(([kind, size, parts, data, look], i) => {
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, kind, ...size, 0, parts, gl.FLOAT, data);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, look], [gl.TEXTURE_MAG_FILTER, look], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      });
      gl.uniform1i(u.uMap, 0); gl.uniform1i(u.uRise, 1);
      gl.uniform2f(u.uSize, ...SIZE); gl.uniform1f(u.uLong, land.long); gl.uniform1fv(u["uFlat[0]"], land.flat);
      up = true; now = target(); measure();
    };
  };
  stage.prepend(canvas);

  // ---- The flags: one for each stop of the timeline, in its order ----
  over = Object.assign(document.createElement("div"), { className: "climb-flags" });
  over.setAttribute("aria-hidden", "true");
  over.innerHTML = '<svg class="climb-way"><path/></svg>';
  const way = over.querySelector("path");
  const SPOTS = [0, .27, .56, .86], PHONE = [0, .27, .64, .87];             // how far down the trail each one stands
  const flags = [...wrap.querySelectorAll(".timeline .at")].map((at, i) => {
    const el = Object.assign(document.createElement("span"), { className: "climb-flag" }), name = at.textContent.split(" · ")[0].trim();
    el.append(document.createElement("i"), Object.assign(document.createElement("b"), { textContent: name }));
    over.append(el);
    return { el, i, at: null, wide: 0 };
  });
  stage.append(over);

  // ---- Colours, from the theme's own tokens ----
  const inArcade = () => html.classList.contains("arcade");
  const swab = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (value) => { swab.fillStyle = value; swab.fillRect(0, 0, 1, 1); return [...swab.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
  const paint = () => {
    const css = getComputedStyle(html), get = (n) => rgb(css.getPropertyValue(n).trim());
    const tones = [5, 4, 3, 2, 1].map((i) => get("--cut-" + i)), snow = get("--cut-edge"), cols = [0, 0, 0];
    for (let k = 1; k <= K; k++) {
      const f = Math.min(3.999, (k - 1) / (K - 3) * 4), i = Math.floor(f);
      cols.push(...(k > K - 2 ? snow : tones[i].map((v, c) => mix(v, tones[i + 1][c], f - i))));
    }
    gl.uniform3fv(u["uCol[0]"], cols); gl.uniform3fv(u.uShade, get("--cut-shade")); gl.uniform3fv(u.uEdge, snow);
    gl.uniform3fv(u.uLine, get("--contour")); gl.uniform3fv(u.uPath, get("--trail")); gl.uniform3fv(u.uBand, get("--trail-bed"));
    gl.uniform1f(u.uPix, inArcade() ? 1 : 0);
  };

  // ---- Where everything is ----
  const FAR = 4.2;                                       // how far away the camera is
  let W, H, U, quality = 1, left = 0, narrow = false, size = 1, rail = { x: 0, y: 0 }, near = false, pellets = [];
  const measure = () => {
    if (!alive) return;
    over.hidden = !up || !near;
    // Safari stops for a moment to make room for a picture this big, so that
    // happens once, while nothing moves; far away it is only tucked in.
    const tuck = () => { canvas.style.width = canvas.style.left = ""; };
    if (!up || !near && canvas.width > 1) return tuck();
    W = html.clientWidth; H = stage.clientHeight; left = stage.getBoundingClientRect().left; narrow = W < 760;
    canvas.style.width = W + "px"; canvas.style.left = -left + "px";
    const px = inArcade() ? 3 : Math.max(1 / Math.min(1.75, devicePixelRatio || 1), Math.sqrt(W * H / 4.2e6)) / quality;      // (a big screen gets no more dots than a laptop)
    const [cols, rows] = [W, H].map((v) => Math.ceil(v / px));
    if (canvas.width !== cols) canvas.width = cols;
    if (canvas.height !== rows) canvas.height = rows;
    // As big as fits: the mountain may run off the sides of a phone.
    U = narrow ? Math.min(W / 2.5, H / 3.2) : Math.min(W / 3.75, H / 2.62);
    const r = wrap.querySelector(".rail").getBoundingClientRect(), b = run.getBoundingClientRect();
    rail = { x: r.left + r.width / 2, y: r.top - (b.bottom - H) };           // where the timeline's line starts, once the stage has let go
    size = narrow ? clamp(W / 430, .72, .95) : clamp(U / 330, .85, 1.15);
    flags.forEach((f) => { const spot = (narrow ? PHONE : SPOTS)[f.i] ?? 1; f.wide = f.el.lastChild.offsetWidth; f.at = land.way.find((p) => p[3] >= spot) ?? land.way.at(-1); });
    gl.useProgram(prog); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform1f(u.uPx, W / canvas.width);
    // The arcade lays its trail in pellets, evenly spaced up hill and down.
    pellets = [];
    if (inArcade()) land.way.reduce((s, p, i, all) => {
      const q = all[Math.max(0, i - 1)]; s += Math.hypot(p[0] - q[0], p[1] - q[1], (p[4] - q[4]) * tall() / K);
      return s < .1 ? s : (pellets.push(p), 0);
    }, 0);
    paint(); drawn = laid.is = ""; draw();
    if (!near) tuck();
  };
  const tall = () => (narrow ? 1.3 : 1.05);              // how high the finished mountain is
  const pellet = (x, y, near) => { const s = near > 1.15 ? 9 : 6, n = (v) => Math.round((v - s / 2) / 3) * 3; return `M${n(x - left)} ${n(y)}h${s}v${s}h${-s}z`; };

  // ---- State: 0 to 1 it comes into view, 1 to 2 it is held, then it lets go ----
  let now = 0, last = 0, slow = 0, raf = 0, drawn = "", trail = "", laid = { is: "", dashes: [] };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const target = () => {
    const tall = stage.clientHeight, t = -run.getBoundingClientRect().top, held = run.offsetHeight - tall;
    return t < 0 ? 1 + t / tall : t < held ? 1 + t / held : 2 + (t - held) / tall;
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const draw = () => {
    const step = (v, n) => (inArcade() ? Math.floor(v * n + 1e-6) / n : v);  // the arcade moves in frames
    const rise = step(clamp((now - .82) / .83), 14), tilt = smooth(0, 1, clamp((now - .72) / .8)), mx = mouse.x * tilt, my = mouse.y * tilt;
    const go = step(clamp((now - 1.4) / .58), 40), walked = 1 - (1 - go) ** 1.4;
    // The camera, tipping over from a map to a view.
    const pitch = mix(0, narrow ? .84 : .95, tilt) - my * .05, yaw = mix(-.22, 0, tilt) + mx * .09;
    const u1 = U * mix(1.42, 1, tilt), cx = W * mix(.5, narrow ? .48 : .54, tilt), cy = H * mix(.52, narrow ? .58 : .56, tilt);
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cw = Math.cos(yaw), sw = Math.sin(yaw);
    const fwd = [sw * sp, cw * sp, -cp], right = [cw, -sw, 0], above = [sw * cp, cw * cp, sp];
    // The sheets lift off one after another, the summit first.
    const Z = tall(), z = [0], fill = [0], level = [0];
    for (let k = 1; k <= K; k++) {
      const t = clamp((rise - (K - k) / K * .55) / .45);
      fill[k] = smooth(0, .3, t); level[k] = LEVEL(k) * land.peak; z[k] = z[k - 1] + Z / K * (1 - (1 - t) ** 3);
    }
    const aim = [0, 0, z[K] * .3], from = aim.map((v, i) => v - fwd[i] * FAR);
    const project = (x, y, h) => { const q = [x - from[0], y - from[1], h - from[2]], d = dot(q, fwd); return [cx + dot(q, right) / d * u1 * FAR, cy - dot(q, above) / d * u1 * FAR, FAR / d]; };
    const is = [Math.min(now, 2), mx, my].join();        // once it lets go, only the trail over the page still moves
    if (is !== drawn) {
      drawn = is;
      gl.uniformMatrix3fv(u.uEye, false, [...right, ...above, ...fwd]); gl.uniform3fv(u.uTarget, aim);
      gl.uniform2f(u.uAt, cx, cy); gl.uniform1f(u.uU, u1); gl.uniform1f(u.uFar, FAR); gl.uniform1f(u.uTall, Z / K);
      gl.uniform2f(u.uSun, mix(-1.3, -.62, rise) - mx * .3, mix(.2, .6, rise) - my * .2);  // the sun comes up with it
      gl.uniform1fv(u["uLevel[0]"], level); gl.uniform1fv(u["uZ[0]"], z); gl.uniform1fv(u["uFill[0]"], fill);
      gl.uniform1f(u.uInk, smooth(.3, 1.02, now)); gl.uniform1f(u.uWalked, go && !inArcade() ? walked : -1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      flags.forEach((f) => {
        const [x, y, close] = project(f.at[0], f.at[1], z[f.at[4]]), s = close * size;
        f.el.style.transform = `translate(${(x - left).toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(3)})`;
        f.el.classList.toggle("back", x + f.wide * s > W - 4 && x - f.wide * s > 4);       // no room: it flies the other way
        f.el.classList.toggle("up", go > 0 && walked >= f.at[3]);
      });
      trail = go ? pellets.filter((p) => p[3] <= walked).map((p) => pellet(...project(p[0], p[1], z[p[4]]))).join("") : "";
    }
    // Off the mountain, over the page and into the timeline's own line.
    if (go === 1 && laid.is !== is) laid = { is, dashes: lay(project, (X, Y) => {
      const d = [0, 1, 2].map((i) => right[i] * (X - cx) + above[i] * (cy - Y) + fwd[i] * u1 * FAR), t = -from[2] / d[2];
      return [from[0] + d[0] * t, from[1] + d[1] * t];
    }) };
    const out = go < 1 ? 0 : clamp((now - 2) * H / Math.max(1, rail.y - innerHeight * .62));
    const d = trail + laid.dashes.filter((dash) => dash.at < out).map((dash) => dash.d).join("");
    if (way.getAttribute("d") !== d) way.setAttribute("d", d);
  };
  // The dashes on the page, in the same perspective as those on the mountain:
  // a curve from the foot of the trail to where the timeline starts.
  const lay = (project, ground) => {
    const foot = land.way.at(-1), prev = land.way.at(-8), end = ground(rail.x, rail.y), before = ground(rail.x, rail.y - H * .1);
    const after = [0, 1].map((i) => foot[i] + (foot[i] - prev[i]) * 3), N = 260, dashes = [];
    const bend = (t) => [0, 1].map((i) => (1 - t) ** 3 * foot[i] + 3 * (1 - t) ** 2 * t * after[i] + 3 * (1 - t) * t * t * before[i] + t ** 3 * end[i]);
    const pts = Array.from({ length: N + 1 }, (_, i) => bend(i / N)), far = [0];
    for (let i = 1; i <= N; i++) far[i] = far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (inArcade()) {
      for (let i = 1, s = 0; i <= N; i++) if ((s += far[i] - far[i - 1]) > .1) { s = 0; dashes.push({ at: far[i] / far[N], d: pellet(...project(...pts[i], 0)) }); }
      return dashes;
    }
    let sides = [[], []];
    const close = (i) => { if (sides[0].length > 1) dashes.push({ at: far[i] / far[N], d: `M${sides[0].join("L")}L${sides[1].reverse().join("L")}Z` }); sides = [[], []]; };
    for (let i = 1; i <= N; i++) {
      const a = pts[i - 1], b = pts[i], l = far[i] - far[i - 1] || 1;
      if (Math.abs(((land.long + far[i]) / .085) % 1 - .5) * .085 > .0225) { close(i); continue; }
      [1, -1].forEach((side, j) => { const [x, y] = project(b[0] - (b[1] - a[1]) / l * .0092 * side, b[1] + (b[0] - a[0]) / l * .0092 * side, 0); sides[j].push(`${(x - left).toFixed(1)} ${y.toFixed(1)}`); });
    }
    close(N);
    return dashes;
  };

  const frame = (t) => {
    raf = 0;
    if (!near || !up || !alive) return;
    const dt = clamp((t - last) / 1000, .001, .05), to = target(), pull = 1 - Math.exp(-dt * 14); last = t;
    const settled = Math.abs(to - now) < .0005 && Math.abs(mouse.tx - mouse.x) + Math.abs(mouse.ty - mouse.y) < .002;
    now = Math.abs(to - now) < .0005 ? to : now + (to - now) * pull;
    if (!settled) { mouse.x += (mouse.tx - mouse.x) * pull * .4; mouse.y += (mouse.ty - mouse.y) * pull * .4; raf = requestAnimationFrame(frame); }
    draw();
    // A slow graphics chip gets a coarser picture instead of a stutter.
    slow = dt > .024 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 40 && quality > .5) { quality -= .2; slow = 0; measure(); }
  };
  const wake = () => { if (!raf && near && up) { last = performance.now() - 16; raf = requestAnimationFrame(frame); } };

  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near && !prog) begin(); if (up) now = target(); measure(); }, { rootMargin: "60%" }).observe(run);
  addEventListener("scroll", wake, { passive: true });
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
  document.fonts?.ready.then(measure);
  const repaint = () => { if (alive && up && near) { paint(); drawn = ""; draw(); } };
  new MutationObserver(repaint).observe(html, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", repaint);
  // A phone may take the graphics away from a page in the background.
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); up = false; measure(); });
  canvas.addEventListener("webglcontextrestored", begin);
  // Getting ready can wait for a quiet moment: the opening over, no scrolling.
  const calm = (f, wait) => {
    let t; const again = () => { clearTimeout(t); t = setTimeout(go, wait); };
    const go = () => { if (html.classList.contains("intro")) return again(); removeEventListener("scroll", again); f(); };
    addEventListener("scroll", again, { passive: true }); again();
  };
  calm(() => { try { if (!prog) begin(); } catch (e) { giveUp(); } }, 500);
})();

// Projects: each screenshot arrives as a folded map and opens out into its
// card. The creases are a Miura fold, the one used for real maps: every facet
// stays rigid and the whole sheet opens in both directions at once. Each
// project is creased differently.
//
// foldOut(card, creases) returns draw(p), 0 folded to 1 flat, for scenes.js to
// drive, or nothing if the browser can't; then the card is simply there.
(() => {
  const html = document.documentElement;
  const VERT = `#version 300 es
  in vec2 v;                                             // column and row of the crease pattern
  uniform vec4 uSheet;                                   // columns, side a, side b, angle between them
  uniform float uFold, uWide, uMid, uPlane, uDepth;
  uniform mat3 uTurn;
  uniform vec3 uMove, uLight;
  uniform vec4 uView;                                    // px per unit and camera distance; canvas centre
  uniform vec2 uCanvas;
  out vec2 uv, cell; out vec3 at; out float high;
  void main() {
    float t = tan(uSheet.w), c = cos(uFold), s = sin(uFold), k = sqrt(1. + c * c * t * t), g = sin(uSheet.w);
    float S = uSheet.z * c * t / k, V = uSheet.z / k, L = uSheet.y * sqrt(1. - s * s * g * g), Z = uSheet.y * s * g;
    float odd = mod(v.x, 2.), up = mod(v.y, 2.), V0 = uSheet.z * cos(uSheet.w);
    vec3 p = vec3((v.x - uSheet.x * .5) * S, (v.y - uMid) * L + (odd - .5) * V, (up - .5) * Z);
    uv = vec2(v.x / uSheet.x, v.y * uSheet.y - V0 + odd * V0);
    cell = v; high = mix(.5, up, smoothstep(0., .6, uFold));
    p.y = -p.y; at = uTurn * p + uMove;
    vec3 q = at;
    if (uPlane > .5) q = vec3(at.xy - uLight.xy / uLight.z * at.z, 0.);        // its shadow on the page
    float w = 1. - q.z / uView.y;
    gl_Position = vec4((q.xy * uView.x + uView.zw) / uCanvas * 2., uPlane > .5 ? uDepth * w : -q.z * .2 * w, w);
  }`;
  const FRAG = `#version 300 es
  precision highp float;
  in vec2 uv, cell; in vec3 at; in float high;
  uniform sampler2D uPic;
  uniform float uPlane, uFold, uAlpha, uRound, uCrease, uPix;
  uniform vec3 uLight, uShade, uEdge, uBack, uInk;
  uniform vec2 uSize;                                    // of the flat sheet, in px
  out vec4 o;
  float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - .5; }
  void main() {
    vec2 px = (uv - .5) * uSize, q = abs(px) - uSize * .5 + uRound;
    float d = uRound - length(max(q, 0.)) - min(max(q.x, q.y), 0.);             // how far in from the edge of the sheet
    float aa = max(fwidth(px.x), fwidth(px.y)), cover = clamp(d / aa + .5, 0., 1.);
    if (cover <= 0.) discard;
    if (uPlane > .5) { o = vec4(uAlpha * cover); return; }
    vec3 n = normalize(cross(dFdx(at), dFdy(at)));
    n *= sign(n.z);
    vec3 c = gl_FrontFacing ? uBack : texture(uPic, uv).rgb;                   // (the page counts downwards, so front is back)
    float sun = dot(n, normalize(uLight)) / normalize(uLight).z;               // 1 when it lies flat
    float l = clamp(.42 + .58 * sun, 0., 1.35) * mix(1., mix(.7, 1.06, high), smoothstep(0., .5, uFold));
    c = l < 1. ? c * mix(uShade * .55, vec3(1.), max(0., (l - .1) / .9)) : mix(c, uEdge, min(.5, (l - 1.) * 1.1));
    // Worn creases and the cut edge catch the light.
    vec2 f = abs(fract(cell + .5) - .5), w = fwidth(cell);
    float line = 1. - min(smoothstep(0., 1.3, f.x / w.x), smoothstep(0., 1.3, f.y / w.y));
    c = mix(c, uPix > .5 ? uInk : uEdge, line * uCrease * (uPix > .5 ? .9 : .3));
    c = mix(c, uEdge, (1. - smoothstep(.6 * aa, 2. * aa, d)) * .6 * smoothstep(0., .25, uFold));
    c += grain(gl_FragCoord.xy) * .025 * smoothstep(0., .2, uFold) * (1. - uPix);
    o = vec4(c, 1.) * cover;
  }`;
  // The shadow, softened a little more and laid over the page.
  const FILL = "#version 300 es\nin vec2 v; out vec2 uv; void main() { uv = v * .5 + .5; gl_Position = vec4(v, .999, 1.); }";
  const SOFT = `#version 300 es
  precision highp float;
  in vec2 uv; uniform sampler2D uPic; uniform vec2 uStep; uniform vec4 uTone; out vec4 o;
  void main() {
    float a = 0., all = 0.;
    for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { float w = exp(-float(x * x + y * y) * .3); a += w * texture(uPic, uv + vec2(x, y) * uStep).r; all += w; }
    a *= uTone.a / all; o = vec4(uTone.rgb * a, a);
  }`;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const swab = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (value) => { swab.fillStyle = value; swab.fillRect(0, 0, 1, 1); return [...swab.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };

  // Getting ready can wait for a quiet moment: the opening over, no scrolling.
  const calm = (f, wait) => {
    let t; const again = () => { clearTimeout(t); t = setTimeout(go, wait); };
    const go = () => { if (html.classList.contains("intro")) return again(); removeEventListener("scroll", again); f(); };
    addEventListener("scroll", again, { passive: true }); again();
  };
  let queue = 500;                                       // ms; each card a little later than the last
  window.foldOut = (card, { cols, rows, angle, turn = 1 }) => {
    if (!window.WebGL2RenderingContext) return;
    const img = card.querySelector(".shot img"), g = angle * Math.PI / 180;
    const canvas = Object.assign(document.createElement("canvas"), { className: "fold", width: 1, height: 1, hidden: true });
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position: absolute; pointer-events: none";
    card.parentNode.append(canvas);
    let gl, paper, soft, u, pic, dim, depth, small, full = 0, up = false, near = false;
    let W = 0, H = 0, w = 0, h = 0, sw = 1, sh = 1, now = -1, dark = false, arcade = false;

    const build = (vert, frag) => {
      const prog = gl.createProgram();
      const parts = [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); return s; });
      gl.bindAttribLocation(prog, 0, "v"); gl.linkProgram(prog);
      const works = () => gl.getProgramParameter(prog, gl.LINK_STATUS) || (console.warn("fold:", ...parts.map((s) => gl.getShaderInfoLog(s))), false);
      return { prog, works, u: new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(prog, k)) }) };
    };
    // First only what the browser can do on the side (compiling) ...
    const begin = () => {
      // The outline is soft already; the rest only needs smoothing where dots are big.
      gl ??= canvas.getContext("webgl2", { alpha: true, antialias: devicePixelRatio < 1.5, failIfMajorPerformanceCaveat: true });
      if (gl && !paper) { paper = build(VERT, FRAG); soft = build(FILL, SOFT); }
    };
    // ... and the rest when the card comes near.
    const setUp = () => {
      begin();
      if (up || !gl || !paper.works() || !soft.works()) return;
      u = paper.u; gl.useProgram(paper.prog);
      // The crease pattern, for a sheet 1.6 wide and 1 tall. The zigzag needs
      // spare rows above and below; what lies outside the picture isn't drawn.
      const b = 1.6 / cols / Math.sin(g), a = 1 / rows, spare = b * Math.cos(g), lines = rows + Math.ceil(spare / a), pts = [];
      for (let i = 0; i < lines; i++) for (let j = 0; j < cols; j++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) pts.push(j + x, i + y);
      full = pts.length / 2;                             // after the facets, one triangle that covers everything
      pts.push(-1, -1, 3, -1, -1, 3);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      dim = gl.createTexture(); depth = gl.createRenderbuffer(); small = gl.createFramebuffer();
      gl.uniform4f(u.uSheet, cols, a, b, g); gl.uniform1f(u.uMid, (.5 + spare / 2) / a);
      pic = gl.createTexture();                          // plain paper until the screenshot is there
      gl.bindTexture(gl.TEXTURE_2D, pic);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 253, 249, 255]));
      up = true;
      img.complete && img.naturalWidth ? print() : img.addEventListener("load", () => { if (up) { print(); draw(now); } }, { once: true });
    };
    const print = () => {
      gl.bindTexture(gl.TEXTURE_2D, pic);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    };

    const measure = () => {
      arcade = html.classList.contains("arcade"); dark = arcade || getComputedStyle(html).colorScheme === "dark";
      const box = card.parentNode.getBoundingClientRect(), r = card.getBoundingClientRect(), page = html.clientWidth;
      const css = getComputedStyle(card), pad = parseFloat(css.paddingLeft), top = parseFloat(css.paddingTop);
      w = card.clientWidth - pad * 2; h = w / 1.6;
      const over = Math.min(w * .22, 130), x0 = Math.max(0, r.left - over), x1 = Math.min(page, r.right + over), y0 = r.top - over, y1 = r.bottom + over;
      const cx = r.left + card.clientLeft + pad + w / 2 - x0, cy = r.top + card.clientTop + top + h / 2 - y0;
      W = x1 - x0; H = y1 - y0;
      Object.assign(canvas.style, { left: x0 - box.left + "px", top: y0 - box.top + "px", width: W + "px", height: H + "px" });
      const px = arcade ? 3 : 1 / Math.min(1.75, devicePixelRatio || 1);
      canvas.width = Math.ceil(W / px); canvas.height = Math.ceil(H / px);
      sw = Math.ceil(W / 4); sh = Math.ceil(H / 4);
      gl.bindTexture(gl.TEXTURE_2D, dim);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, sw, sh, 0, gl.RED, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, sw, sh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, small);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, dim, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(paper.prog);
      const root = getComputedStyle(html), get = (n) => rgb(root.getPropertyValue(n).trim());
      gl.uniform2f(u.uCanvas, W, H); gl.uniform2f(u.uSize, w, h); gl.uniform1f(u.uRound, arcade ? 0 : 10); gl.uniform1f(u.uPix, arcade ? 1 : 0);
      gl.uniform3fv(u.uShade, get("--cut-shade")); gl.uniform3fv(u.uEdge, get("--cut-edge")); gl.uniform3fv(u.uBack, get("--surface"));
      gl.uniform3fv(u.uInk, rgb(css.getPropertyValue("--g").trim() || "#4db5ff"));
      gl.uniform4f(u.uView, h, 2.9, cx - W / 2, H / 2 - cy);
    };

    const draw = (p) => {
      now = p;
      const open = p >= 1 || !up;                        // flat: the page's own picture takes over
      card.classList.toggle("folded", !open);
      canvas.hidden = open || !near;
      if (canvas.hidden) return void (canvas.width > 1 && (canvas.width = canvas.height = 1));       // give the memory back
      if (canvas.width < 2) measure();
      fold(p);
    };
    const fold = (p) => {
      const q = arcade ? Math.floor(p * 12) / 12 : p;
      // How far open it is across; the fold angle follows from that.
      const s = Math.sin(g) * Math.min(.99999, 1 - .8 * (1 - q) ** 1.6 * (1 - .9 * q * q)), bent = Math.acos(clamp(s / (Math.tan(g) * Math.sqrt(1 - s * s))));
      const rx = -1.0 * (1 - smooth(.05, .92, q)), ry = .5 * turn * (1 - smooth(0, .85, q)), rz = -.42 * turn * (1 - smooth(0, .8, q));
      const [a1, b1, a2, b2, a3, b3] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
      gl.useProgram(paper.prog); gl.bindTexture(gl.TEXTURE_2D, pic);
      gl.uniformMatrix3fv(u.uTurn, false, [a2 * a3, a1 * b3 + b1 * b2 * a3, b1 * b3 - a1 * b2 * a3, -a2 * b3, a1 * a3 - b1 * b2 * b3, b1 * a3 + a1 * b2 * b3, b2, -b1 * a2, a1 * a2]);
      gl.uniform3f(u.uMove, 0, .1 * (1 - smooth(0, .8, q)), .7 * (1 - smooth(.1, 1, q)) + .02); gl.uniform1f(u.uFold, bent);
      gl.uniform1f(u.uCrease, smooth(1, .85, q));
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.depthFunc(gl.LESS);
      // The shadow: the sheet flattened onto the page from many points of a wide
      // sun, averaged in a small picture. Each pass lies a hair nearer, so that
      // facets never darken a spot twice.
      const N = arcade ? 1 : 36;
      gl.bindFramebuffer(gl.FRAMEBUFFER, small); gl.viewport(0, 0, sw, sh);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1f(u.uPlane, 1); gl.uniform1f(u.uAlpha, 1 / N);
      for (let i = 0; i < N; i++) {
        const r = Math.sqrt((i + .5) / N) * .27, t = i * 2.39996;
        gl.uniform3f(u.uLight, -.34 + r * Math.cos(t), .62 + r * Math.sin(t), 1); gl.uniform1f(u.uDepth, .98 - i * .004);
        gl.drawArrays(gl.TRIANGLES, 0, full);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(soft.prog); gl.bindTexture(gl.TEXTURE_2D, dim); gl.depthMask(false);
      gl.uniform2f(soft.u.uStep, arcade ? 0 : 1 / sw, arcade ? 0 : 1 / sh);
      gl.uniform4f(soft.u.uTone, ...(dark ? [0, 0, 0, .6] : [.16, .13, .14, .4]));
      gl.drawArrays(gl.TRIANGLES, full, 3); gl.depthMask(true);

      gl.useProgram(paper.prog); gl.bindTexture(gl.TEXTURE_2D, pic);
      gl.uniform1f(u.uPlane, 0); gl.uniform3f(u.uLight, -.55, .75, 1);
      gl.drawArrays(gl.TRIANGLES, 0, full);
    };
    // The first picture takes the longest, so it is drawn where nobody sees it.
    const rehearse = () => { if (up || near) return; setUp(); if (up) { measure(); fold(.3); canvas.width = canvas.height = 1; } };
    calm(() => { begin(); calm(rehearse, 300); }, queue += 200);       // (compiling happens on the side meanwhile)
    new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { img.loading = "eager"; setUp(); } if (now >= 0) draw(now); }, { rootMargin: "50%" }).observe(card);
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); up = false; paper = null; draw(now); });
    canvas.addEventListener("webglcontextrestored", () => { if (near) setUp(); draw(now); });
    return { draw, measure: () => { if (canvas.width > 1) measure(); } };      // scenes.js draws again afterwards
  };
})();

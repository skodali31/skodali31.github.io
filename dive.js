// The top of the page: a tunnel cut down through layers of paper. Each ring is
// one drawing bent into a circle (pines, runners, Ann Arbor, chessmen, a
// network); the working Tempo demo waits on the floor. Scrolling drops you
// through it. Everything is drawn by one small shader: for each pixel it walks
// down through the sheets until it meets paper, then shades it with the
// shadows of the sheets above.
//
// html.dive is set in the head when the browser can do this and motion is
// allowed. If anything fails here the class comes off and the plain hero is back.
(() => {
  const html = document.documentElement;
  if (!html.classList.contains("dive")) return;
  const hero = document.querySelector(".hero"), stage = hero.querySelector(".stage");
  const text = hero.querySelector(".hero-text"), h1 = hero.querySelector("h1");
  const side = hero.querySelector(".hero-side"), demo = hero.querySelector(".demo"), now = hero.querySelector(".now");
  const hint = hero.querySelector(".dive-hint");
  const canvas = document.createElement("canvas");
  canvas.className = "tunnel"; canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, failIfMajorPerformanceCaveat: true });
  const giveUp = () => { html.classList.remove("dive"); canvas.remove(); side.append(...[now, demo]); side.style.cssText = text.style.cssText = ""; window.dive = null; };
  if (!gl) return giveUp();

  const DEPTH = [0, .1, .34, .68, 1.12, 1.7, 2.4], FLOOR = 6, N = 6;
  // The opening (opening.js) uses the same shader with the lines marked OPENING
  // added: there the sheets start out unrolled, as a landscape you stand in.
  const FRAG = (opening) => `#version 300 es
  ${opening ? "#define OPENING" : ""}
  precision highp float;
  uniform sampler2D uA, uT;
  uniform vec2 uRes, uS, uM, uL;
  uniform float uU, uCam, uPx, uText, uLand, uPix, uOpen[6], uRot[6];
  uniform vec4 uBox;
  uniform vec3 uCol[7], uGlow, uEdge, uShade, uWarm, uGold;
  out vec4 o;
  const float D[7] = float[7](${DEPTH.map((d) => d.toFixed(2)).join(",")});
#ifdef OPENING
  uniform float uBend, uGround[6], uBig[6], uTravel, uRise, uBlocks, uSoft, uSky, uDim, uReach, uLamps, uStars, uTrail, uRays, uTime, uNameAt, uPop, uStop, uInk, uFoot, uLit;
  uniform vec4 uSun, uName, uShoot;
  uniform vec3 uSunCol, uSunLow, uSkyFrom;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float spring(float t) { return t <= 0. ? 0. : 1. - exp(-5.5 * t) * cos(8.5 * t); }
  // How far round a sheet goes each way: its two ends come up and meet overhead.
  float reachUp() { return 3.1416 * (1. + (1. - uBend) * (.6 + .6 * smoothstep(.72, .93, uBend))); }
  // Where a point is on a sheet that is bent this much (0 flat, 1 a full ring):
  // along the ground, and up from it.
  vec2 along(vec2 w, float big, float ground) {
    vec2 d = (w - vec2(0., ground)) / big;
    float x = 2. * d.y + uBend * dot(d, d), b = max(uBend, 1e-4);
    return vec2(atan(b * d.x, 1. + b * d.y) / b, -x / (1. + sqrt(max(0., 1. + uBend * x))));
  }
#endif

  // Distance to the cut edge of sheet i: above zero there is paper.
  float sheet(int i, vec2 w, float px) {        // px: how much of the sheet one pixel covers
    float k = uOpen[i];
#ifdef OPENING
    vec2 g = along(w, uBig[i], uGround[i]);
    float ends = reachUp() - abs(g.x);
    if (ends < 0. && uBend < .999) return ends * uBig[i];
    if (i == 0) { w = max(1e-3, 1. - g.y) * vec2(sin(g.x), cos(g.x)); k = 1.; }   // the page is the ground nearest you
#endif
    if (i == 0) {                                   // the page itself, torn open
      float t = atan(w.y, w.x), c = 1. - clamp(k, 0., 1.);
      float r = 1. + .034 * sin(3. * t + .6) + .022 * sin(5. * t + 2.) + .004 * sin(31. * t) + .003 * sin(53. * t + 1.);
      r *= 1. - c * (.55 * abs(sin(4. * t + .4)) + .2 * abs(sin(7. * t)));
      return length(w) - r * k + .02 * step(k, .001);
    }
    if (k < .01) return .12;
#ifdef OPENING
    if (uBlocks < 9.) {                             // the arcade loads its level a column at a time
      float col = floor(g.x * 9.), wait = hash(vec2(col, float(i))) * .7 + float(6 - i) * .1;
      g.y += 1.6 * (1. - clamp(floor((uBlocks - wait) * 24.) / 7., 0., 1.));
    } else if (uRise < 9.) {                        // a pop-up book: it stands up in a wave
      float up = spring(uRise - abs(w.x) * .012 - float(6 - i) * .055);
      g.y += 1.3 * (1. - min(1., up));
      if (g.y > 0.) g.y /= max(.05, up);
    }
    if (g.y > .7) return -.1;
    float f = g.x + uTravel / uBig[i] + uRot[i];
    vec2 q = max(0., 1. - g.y) * vec2(sin(f), cos(f)); k = uBig[i];
#else
    float c = cos(uRot[i]), s = sin(uRot[i]);
    vec2 q = vec2(w.x * c + w.y * s, w.y * c - w.x * s) / k;
#endif
    if (max(abs(q.x), abs(q.y)) > 1.13) return .12;
    vec2 at = vec2((i - 1) % 3, (i - 1) / 3);        // five drawings on one picture, three to a row
    float a = textureLod(uA, (q / 2.3 + .5 + at) / vec2(3., 2.), log2(max(1., px / k * 445.))).r;
    return (a - .5) * .24 * k;
  }
  vec2 name(vec2 w) {                               // the name, cut out of the page: sharp, blurred
    vec2 uv = (w * uU - uBox.xy) / uBox.zw;
    if (uText <= 0. || min(uv.x, uv.y) < 0. || max(uv.x, uv.y) > 1.) return vec2(0.);
    return textureLod(uT, uv, 0.).rg * uText;
  }
  float shade(int i, vec2 w, float px) {            // shadows of the two sheets above
    float lit = 1.;
    for (int j = i - 1; j >= max(0, i - 2); j--) {
      float gap = D[i] - D[j], soft = min(.11, .008 + .085 * gap);
      vec2 q = w + uL * gap;
      float s = smoothstep(-soft, soft, sheet(j, q, px));
      if (j == 0) { float cut = name((w - uM * D[i]) * uCam / (uCam + D[i])).g; s *= (1. - name(q).g) * (1. - .72 * step(.02, cut)); }
      if (uPix > .5) s = step(.5, s);
      lit *= 1. - (j == i - 1 ? .72 : .3) * s;
    }
    return lit;
  }
  float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - .5; }

#ifdef OPENING
  vec4 letters(vec2 p) {                            // the name, standing in the landscape: ink, blurred
    vec2 uv = (p - uName.xy) / uName.zw;
    if (uv.x < 0. || uv.x > 1.) return vec4(0.);
    float n = floor(textureLod(uT, vec2(uv.x, .5), 0.).b * 25.5 + .5);
    float up = n > 9.5 ? uStop : spring(uPop - n * .07), glow = 1.;
    if (uLit > .5) { glow = n > 9.5 ? 1. : smoothstep(0., .5, uPop - n * .09); up = n > 9.5 ? uStop : 1.; }   // by night they light up instead
    if (up < .01) return vec4(0.);
    uv.y = uFoot - (uFoot - uv.y) / up;                 // each letter stands up on the baseline
    return uv.y < 0. || uv.y > 1. ? vec4(0.) : textureLod(uT, uv, 0.) * glow;
  }
  vec3 sky(vec2 p, vec2 w) {
    vec2 c = (p - uSun.xy) / uU;
    float far = length(c), dist = uCam + D[6];
    vec3 s = mix(uSkyFrom, uCol[6], uSky);
    float ray = smoothstep(.47, .53, abs(fract(atan(c.y, c.x) * 14. / 6.2832 + uTime * .06) - .5) * 2.);
    s = mix(s, uGlow, ray * uRays * exp(-far * .55));
    s = mix(s, uGlow, exp(-dot(c, c) * dist * dist * 3.) * uSky);
    if (uStars > 0.) {
      vec2 g = along(w, 1., mix(uGround[5], 1., uBend));
      for (int j = 0; j < 2; j++) {
        float rows = j == 0 ? 34. : 15., row = floor(g.y * rows), every = 1.1 + hash(vec2(row, 3.)) * .9;
        float x = mod(g.x + uTravel * .3 + hash(vec2(row, float(j))) * 9., every), y = (fract(g.y * rows) - .5) / rows;
        float r = (j == 0 ? .0045 : .0075) * (uPix > .5 ? 1.6 : 1.), px = dist * uPx / uU;
        float tail = uTrail * (.4 + .6 * hash(vec2(row, 7.)));
        float at = length(vec2(max(0., x - tail) + min(0., x - 0.), y));
        float on = clamp((r - at) / px + .5, 0., 1.) * (tail > .01 ? 1. - .85 * clamp(x / tail, 0., 1.) : 1.);
        on *= .55 + .45 * sin(uTime * (2. + 3. * hash(vec2(row, 5.))) + row);
        s = mix(s, uEdge, on * uStars * smoothstep(-.05, .3, g.y));
      }
    }
    // The sun, the moon or the arcade's striped one.
    float edge = (uSun.z / uU - far) * uU / uPx;
    float disc = clamp(edge + .5, 0., 1.);
    vec2 on = (p - uSun.xy) / uSun.z;
    vec3 face = mix(uSunCol, uSunLow, smoothstep(-1., 1., on.y));
    if (uPix > .5) disc = step(0., edge) * (on.y > .1 ? step(on.y * .55, fract(on.y * 5.)) : 1.);
    else if (uLit > .5) {                             // the moon has seas
      float sea = smoothstep(.36, .3, length(on - vec2(-.3, -.22))) + smoothstep(.24, .19, length(on - vec2(.36, .1))) + smoothstep(.17, .13, length(on - vec2(-.12, .46))) + smoothstep(.11, .08, length(on - vec2(.3, -.48)));
      face = mix(face, uSunLow * .88, .55 * min(1., sea));
    }
    if (uShoot.w > 0.) {                              // a falling star: head, and which way its tail points
      vec2 q = p - uShoot.xy, dir = vec2(cos(uShoot.z), sin(uShoot.z));
      float back = dot(q, dir), side = abs(dot(q, vec2(-dir.y, dir.x))), len = uU * .55;
      s = mix(s, uEdge, uShoot.w * step(0., back) * pow(max(0., 1. - back / len), 2.) * smoothstep(3.2 * (1. - back / len) + .6, 0., side));
      s = mix(s, uEdge, uShoot.w * smoothstep(9., 2., length(q)));
    }
    s = mix(s, mix(s, uSunCol, .5), (1. - disc) * exp(-max(0., far - uSun.z / uU) * 7.) * uSun.w * .7 * smoothstep(.03, .2, uSun.z / uU));
    return mix(s, face, disc * uSun.w);
  }
#endif

  void main() {
    vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) * uPx;
    vec3 col = vec3(0.); float a = 0., rem = 1.;
#ifdef OPENING
    float reach = mix(uDim, 1., smoothstep(uReach, uReach - .9, length(p - uSun.xy) / uU)), under = 1.;
#endif
    for (int i = 0; i < 6; i++) {
#ifdef OPENING
      if (uInk > 0. && float(i) == uNameAt) {
        vec4 n = letters(p); float ink = n.r * uInk;
        float lift = clamp(n.g - letters(p - vec2(2., 3.)).g, 0., 1.);
        vec3 c = mix(uCol[1] * mix(.45, 1., reach), uEdge, lift * .5);
        if (ink > 0. && i == 0) {                     // over the dark sheets it takes the light colour, and the other way round
          float d1 = uCam + D[1], d2 = uCam + D[2];
          float on = max(step(0., sheet(1, (p - uS) * d1 / uU + uM * D[1], .003)), step(0., sheet(2, (p - uS) * d2 / uU + uM * D[2], .003)));
          on *= 1. - step(0., sheet(0, (p - uS) * uCam / uU, .003));
          c = mix(c, uCol[6], on);
        }
        col += rem * ink * c; a += rem * ink; rem *= 1. - ink;
        under = 1. - .38 * letters(p - vec2(.011, .0155) * uName.z).g * uInk;
      }
#endif
      float dist = uCam + D[i];
      if (dist < .05) continue;
      vec2 w = (p - uS) * dist / uU + uM * D[i];
      float aa = dist * uPx / uU, d = sheet(i, w, aa) + uPix * .3 * aa * step(1., float(i));
      float cover = uPix > .5 ? step(0., d) : clamp(d / (1.4 * aa) + .5, 0., 1.);
#ifdef OPENING
      if (i == 1 && uSoft > 0.) cover = smoothstep(-uSoft, uSoft, d);      // the nearest trees are out of focus
#endif
      cover *= smoothstep(.05, .2, dist) * (i > 0 ? 1. - uLand : 1.);
      if (i == 0) {
        float edge = cover * (1. - smoothstep(0., 2.2 * aa, d)) * step(.02, uOpen[0]) * (1. - uPix);
        col += rem * edge * uEdge; a += rem * edge;   // the thickness of the paper
        rem *= 1. - cover * (1. - name(w).r);
      } else if (cover > 0.) {
        float lit = shade(i, w, aa), rim = 1. - smoothstep(.8 * aa, 2.2 * aa, d);
#ifdef OPENING
        float gold = i == 2 ? smoothstep(.107, .112, along(w, uBig[2], uGround[2]).y) : 0.;
#else
        float gold = i == 2 ? 1. - smoothstep(.888, .893, length(w) / max(.01, uOpen[2])) : 0.;   // the runners
#endif
        vec3 c = mix(uCol[i], uGold, gold) * mix(mix(mix(uShade, vec3(1.), D[i] * .26), uWarm, gold), vec3(1.), lit);
        if (rim > 0. && uPix < .5) {                  // the cut edge catches the light on one side
          float toward = d - sheet(i, w + uL * .025, aa);
          c = mix(c, uEdge, (.12 + .5 * lit) * rim * smoothstep(0., .006, toward));
        }
        c += grain(p * 1.3 + float(i) * 17.) * .022 * (1. - uPix);
#ifdef OPENING
        c *= reach * under * mix(vec3(.7, .9, 1.3), vec3(1.), reach);   // the dark is blue
#endif
        col += rem * cover * c; a += rem * cover; rem *= 1. - cover;
      }
#ifdef OPENING
      if (i == 3 && uLamps > 0. && rem > .01) {      // lamplight behind the town's windows
        vec2 g = along(w, uBig[3], uGround[3]);
        float on = step(hash(vec2(floor(g.x * 34.), 1.)), uLamps * 1.1) * smoothstep(.3, .1, g.y) * step(-.01, g.y) * step(abs(g.x), reachUp()) * min(1., uLamps * 2.) * smoothstep(1., .6, uBend);
        col += rem * on * .85 * mix(uGold, uGlow, .15); a += rem * on * .85; rem *= 1. - on * .85;
      }
#endif
      if (rem < .004) break;
    }
    float dist = uCam + D[6];
    vec2 w = (p - uS) * dist / uU + uM * D[6];
    float lit = shade(6, w, dist * uPx / uU);
#ifdef OPENING
    vec3 c = sky(p, w) * mix(uWarm, vec3(1.), mix(1., lit, smoothstep(.0, 1., uBend))) * under;
#else
    vec3 c = mix(uCol[6], uGlow, exp(-dot(w, w) * 3.)) * mix(mix(uWarm, vec3(1.), lit), vec3(1.), uLand);
#endif
    float f = 1. - uLand;
    col += rem * f * c; a += rem * f;
    o = vec4(col, a);
  }`;
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const build = (opening) => {                          // starts the work; ready() waits for it
    const prog = gl.createProgram(), fs = compile(gl.FRAGMENT_SHADER, FRAG(opening));
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, "#version 300 es\nin vec2 v;void main(){gl_Position=vec4(v,0,1);}"));
    gl.attachShader(prog, fs); gl.bindAttribLocation(prog, 0, "v"); gl.linkProgram(prog);
    const ready = () => gl.getProgramParameter(prog, gl.LINK_STATUS) || (console.warn("tunnel:", gl.getShaderInfoLog(fs)), false);
    return { prog, ready, u: new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(prog, k)) }) };
  };
  let u;
  const use = (program) => { gl.useProgram(program.prog); u = program.u; gl.uniform1i(u.uA, 0); gl.uniform1i(u.uT, 1); };
  const plain = build(false), special = html.classList.contains("intro") && build(true);
  if (!plain.ready()) return giveUp();
  use(plain);
  const texture = (unit, source, mips) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture[unit] ??= gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    source ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  };
  [0, 1].forEach((i) => texture(i));                    // solid paper until the drawings arrive
  stage.prepend(canvas);

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const narrow = matchMedia("(max-width: 899px)");
  const inArcade = () => html.classList.contains("arcade");

  // ---- Colours, from the theme's own tokens ----
  let ground;                                           // the sky before anything has happened
  const swab = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (value) => { swab.fillStyle = value; swab.fillRect(0, 0, 1, 1); return [...swab.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
  const paint = () => {
    const css = getComputedStyle(html), get = (n) => rgb(css.getPropertyValue(n).trim());
    gl.uniform3fv(u["uCol[0]"], [[0, 0, 0], ...[1, 2, 3, 4, 5].map((i) => get("--cut-" + i)), get("--cut-floor")].flat());
    gl.uniform3fv(u.uGlow, get("--cut-glow")); gl.uniform3fv(u.uShade, get("--cut-shade")); gl.uniform3fv(u.uWarm, get("--cut-warm")); gl.uniform3fv(u.uGold, get("--cut-gold")); gl.uniform3fv(u.uEdge, get("--cut-edge"));
    gl.uniform1f(u.uPix, inArcade() ? 1 : 0);
    ground = get("--cut-sky");
  };

  // The headline's letters (Fraunces 600 at its display size), because a canvas
  // cannot ask a variable font for its optical size.
  const GLYPHS = {
    "S": "M608 -21Q515 -21 456 6Q396 33 363 60Q330 86 318 86Q311 86 296 70Q280 53 262 31Q244 9 228 -8Q213 -25 204 -25Q198 -25 192 -20Q186 -15 184 -8L108 423Q107 429 108 432Q108 436 110 437Q113 439 116 437Q120 435 122 431Q206 260 284 166Q363 72 438 35Q513 -2 586 -2Q695 -2 760 58Q824 117 824 232Q824 302 795 361Q766 420 696 470Q627 521 507 564Q349 620 255 688Q161 755 119 836Q77 918 77 1020Q77 1139 138 1229Q198 1319 303 1370Q408 1420 543 1420Q627 1420 682 1400Q737 1379 769 1358Q801 1338 816 1338Q829 1338 856 1360Q882 1381 907 1402Q932 1424 942 1424Q947 1424 951 1421Q955 1418 957 1411L1063 982Q1064 976 1064 973Q1063 970 1061 968Q1059 967 1056 968Q1052 970 1049 974Q959 1142 878 1234Q797 1327 719 1364Q641 1401 560 1401Q456 1401 388 1334Q321 1266 321 1148Q321 1075 348 1014Q376 953 442 902Q509 852 624 809Q789 750 884 683Q978 616 1018 538Q1058 460 1058 366Q1058 258 1004 170Q951 83 850 31Q750 -21 608 -21Z",
    "a": "M559 93V102L548 92V736Q548 808 518 846Q488 884 432 884Q370 884 339 853Q308 822 308 782V701Q308 651 273 617Q238 583 182 583Q143 583 118 606Q92 630 92 678Q92 731 134 782Q176 832 258 865Q341 898 461 898Q625 898 706 830Q788 761 788 635V116Q788 81 800 66Q812 50 830 50Q848 50 862 61Q876 72 880 98Q880 101 882 102Q883 104 885 104Q887 104 888 102Q890 101 890 98Q890 79 872 52Q855 25 816 4Q777 -18 712 -18Q632 -18 596 13Q559 44 559 93ZM42 194Q42 303 132 370Q222 436 418 436Q479 436 518 424Q558 411 592 393L584 386Q550 402 515 411Q480 420 436 420Q361 420 320 370Q280 320 280 229Q280 141 319 96Q358 50 420 50Q462 50 502 70Q543 89 570 126L581 120Q537 53 460 18Q384 -18 296 -18Q183 -18 112 42Q42 101 42 194Z",
    "i": "M367 884V55Q367 42 372 34Q378 26 391 24L446 14Q452 14 454 12Q456 9 456 6Q456 4 454 2Q452 0 448 0H45Q42 0 40 2Q37 4 37 6Q37 9 39 10Q41 12 47 13L104 24Q117 26 122 34Q128 42 128 54V785Q128 791 125 794Q122 798 115 798H50Q45 798 43 800Q41 802 41 805Q41 808 44 810Q46 811 49 812L336 892Q345 895 348 896Q352 896 356 896Q361 896 364 892Q367 889 367 884ZM243 1022Q180 1022 140 1064Q101 1106 101 1166Q101 1227 140 1269Q180 1311 243 1311Q306 1311 346 1269Q387 1227 387 1166Q387 1106 346 1064Q306 1022 243 1022Z",
    "K": "M427 494 980 1135Q1030 1188 1044 1238Q1057 1288 1038 1326Q1019 1363 968 1377L916 1386Q911 1388 909 1390Q907 1391 907 1394Q907 1397 909 1398Q911 1400 915 1400H1332Q1336 1400 1338 1398Q1340 1397 1340 1394Q1340 1391 1337 1389Q1334 1387 1330 1386Q1302 1377 1272 1362Q1241 1347 1204 1320Q1167 1292 1118 1247Q1068 1202 1001 1132L434 478ZM642 741 841 940 1288 99Q1311 56 1332 37Q1353 18 1394 14Q1399 14 1402 12Q1404 10 1404 7Q1404 4 1401 2Q1398 0 1394 0H897Q894 0 892 2Q889 4 889 7Q889 11 892 12Q894 14 898 15L977 25Q992 27 996 40Q1001 54 985 85ZM480 54Q480 42 490 36Q500 30 519 26L600 14Q606 13 609 12Q612 10 612 6Q612 4 610 2Q607 0 602 0H78Q73 0 70 2Q68 4 68 6Q68 12 80 14L161 26Q181 30 190 36Q200 42 200 54V1346Q200 1358 190 1364Q181 1371 161 1374L80 1386Q68 1388 68 1394Q68 1396 70 1398Q73 1400 78 1400H602Q607 1400 610 1398Q612 1396 612 1394Q612 1388 600 1386L519 1374Q500 1371 490 1364Q480 1358 480 1346Z",
    "o": "M502 898Q634 898 736 839Q838 780 896 676Q954 571 954 435Q954 301 894 198Q835 96 730 38Q625 -20 490 -20Q358 -20 256 38Q155 95 98 198Q40 300 40 435Q40 570 99 674Q158 778 262 838Q367 898 502 898ZM551 -3Q613 3 652 57Q692 111 706 212Q719 313 702 459Q685 607 649 702Q613 798 561 842Q509 887 444 880Q380 874 341 819Q302 764 290 663Q278 562 295 418Q312 273 348 178Q385 82 437 36Q489 -9 551 -3Z",
    "d": "M679 115V120V1373Q679 1379 676 1382Q673 1386 666 1386H601Q596 1386 594 1388Q592 1390 592 1393Q592 1397 594 1398Q597 1400 600 1401L887 1481Q896 1483 900 1484Q903 1484 907 1484Q912 1484 915 1481Q918 1478 918 1473V55Q918 42 924 34Q929 26 942 24L997 14Q1003 14 1005 12Q1007 9 1007 6Q1007 4 1005 2Q1003 0 999 0H705Q693 0 686 7Q679 14 679 29ZM45 413Q45 563 101 672Q157 780 252 839Q346 898 461 898Q560 898 624 860Q687 821 725 754L707 745Q679 801 631 834Q583 866 517 866Q453 866 401 824Q349 782 318 688Q287 593 287 435Q287 296 314 207Q340 118 386 75Q433 32 493 32Q543 32 595 60Q647 88 695 152L706 140Q634 53 566 16Q498 -20 414 -20Q306 -20 222 32Q139 85 92 182Q45 279 45 413Z",
    "l": "M373 1473V55Q373 42 378 34Q384 26 397 24L452 14Q458 14 460 12Q462 9 462 6Q462 4 460 2Q458 0 454 0H51Q48 0 46 2Q43 4 43 6Q43 9 46 12Q49 14 56 15L110 24Q123 26 128 34Q134 42 134 54V1373Q134 1379 131 1382Q128 1386 121 1386H56Q51 1386 49 1388Q47 1390 47 1393Q47 1397 50 1398Q52 1400 55 1401L342 1481Q351 1483 354 1484Q358 1484 362 1484Q367 1484 370 1481Q373 1478 373 1473Z",
    ".": "M199 -18Q159 -18 127 2Q95 23 76 57Q58 91 58 132Q58 172 77 206Q96 240 128 260Q160 280 200 280Q240 280 272 260Q305 240 324 206Q343 173 343 133Q343 91 324 57Q305 23 273 2Q241 -18 199 -18Z",
  };
  const EM = 2000;

  // ---- Where everything is ----
  let W, H, U, hole, land, fit, px, quality = 1, box = null;
  let world = null;                                     // set while the opening is playing
  const cutName = () => {                               // draw the headline where the page has it
    const r = h1.getBoundingClientRect(), s = stage.getBoundingClientRect(), pad = 24, dpr = Math.min(2, devicePixelRatio || 1) * 1.25;
    if (text.style.transform) return false;
    const c = document.createElement("canvas"), w = r.width + pad * 2, h = r.height + pad * 2;
    const sharp = world ? Math.min(3200 / w, dpr * 2) : dpr;   // the opening shows it much bigger
    c.width = Math.round(w * sharp); c.height = Math.round(h * sharp);
    const x = c.getContext("2d"), style = getComputedStyle(h1), node = h1.firstChild, range = document.createRange();
    x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
    x.scale(sharp, sharp); x.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const em = parseFloat(style.fontSize) / EM, m = x.measureText("S");
    const sturdier = Math.max(0, 90 - parseFloat(style.fontSize)) * .9;   // the font thickens its letters at small sizes
    x.globalCompositeOperation = "lighter";
    let foot = .77;
    for (const soft of [false, true]) {
      x.fillStyle = soft ? "#0f0" : "#f00";
      if (soft) { x.shadowColor = "#0f0"; x.shadowBlur = 7 * sharp; x.shadowOffsetX = 4000 * sharp; }
      [...node.data].forEach((ch, i) => {
        range.setStart(node, i); range.setEnd(node, i + 1);
        const b = range.getBoundingClientRect();
        const base = b.top + (b.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
        if (!GLYPHS[ch]) return;
        if (world && !soft) {                           // which letter this is, so they can stand up one by one
          foot = (base - r.top + pad) / h;
          x.fillStyle = `rgb(0 0 ${(ch === "." ? 10 : i) * 10})`;
          x.fillRect(i ? b.left - r.left + pad : 0, 0, ch === "." ? w : b.width + (i ? 0 : pad), h);
          x.fillStyle = "#f00";
        }
        x.save(); x.translate(b.left - r.left + pad - (soft ? 4000 : 0), base - r.top + pad); x.scale(em, -em);
        const shape = new Path2D(GLYPHS[ch]);
        x.fill(shape);
        if (sturdier) { x.strokeStyle = x.fillStyle; x.lineWidth = sturdier; x.lineJoin = "round"; x.stroke(shape); }
        x.restore();
      });
    }
    texture(1, c, false);
    box = { x: r.left - s.left - pad, y: r.top - s.top - pad, w, h, foot, pad };
    gl.uniform4f(u.uBox, box.x - hole.x, box.y - hole.y, w, h);
    return true;
  };
  const nav = document.querySelector(".nav");
  const measure = () => {
    html.style.setProperty("--nav-h", nav.offsetHeight + "px");
    W = stage.clientWidth; H = stage.clientHeight;
    if (narrow.matches !== (now.parentNode === hero)) narrow.matches ? hero.append(now) : side.prepend(now);
    text.style.transform = side.style.transform = ""; 
    const s = stage.getBoundingClientRect(), t = text.getBoundingClientRect(), d = demo.getBoundingClientRect();
    if (narrow.matches) {
      const room = H - (t.bottom - s.top);
      U = Math.min(W * .56, Math.max(room * .62, W * .4));
      hole = { x: W / 2, y: Math.max(t.bottom - s.top + U * 1.08 + 14, H - U * .8) };
    } else {
      U = Math.min(H * .5, W * .31);
      hole = { x: Math.min(W - U * .82, Math.max(t.left - s.left + 495 + U * 1.06, (W + 1120) / 2 - U * .72)), y: H * .5 + 26 };
    }
    land = { x: d.left - s.left + d.width / 2, y: d.top - s.top + d.height / 2 };
    fit = Math.min(1, (.6 * U) / Math.hypot(d.width / 2, d.height / 2));   // small enough for the last ring
    side.style.transformOrigin = `${d.left - side.getBoundingClientRect().left + d.width / 2}px ${d.top - side.getBoundingClientRect().top + d.height / 2}px`;
    const arcade = inArcade();
    px = arcade ? 3 : 1 / (Math.min(1.75, devicePixelRatio || 1) * quality);
    canvas.width = Math.ceil(W / px); canvas.height = Math.ceil(H / px);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform1f(u.uU, U); gl.uniform1f(u.uPx, W / canvas.width);
    named = !arcade && cutName();
    if (world) world = { ...world, uFoot: box?.foot ?? 0 };
    html.classList.toggle("name-cut", named && cut > .5);
    paint(); draw();
  };

  // ---- State ----
  const open = new Float32Array(N).fill(1), spin = new Float32Array(N), rot = new Float32Array(N);
  let named = false, cut = 1, cam = 1, at = 0, seen = true, last = 0, clock = 0;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const travel = () => hero.querySelector(".stage-run").offsetHeight - H;
  const target = () => clamp(-hero.getBoundingClientRect().top / travel());

  const draw = () => {
    const e = 1 - (1 - clamp(at / .9)) ** 1.5;          // eases onto the floor, then rests there
    cam = 1 - DEPTH[FLOOR] * e;
    const go = smooth(0, .62, e), sx = mix(hole.x, land.x, go), sy = mix(hole.y, land.y, go);
    const ease = 1 - smooth(.7, 1, e), mx = mouse.x * ease, my = mouse.y * ease;
    const step = Math.floor(clock * 11) % 16;           // one notch a frame: the zoetrope
    let U1 = U, x1 = sx, y1 = sy;
    if (world) {
      ({ cam, U: U1, x: x1, y: y1 } = world);
      for (const k of WORLD) gl.uniform1f(u[k], world[k]);
      gl.uniform1fv(u["uBig[0]"], world.uBig); gl.uniform4fv(u.uName, world.uName); gl.uniform4fv(u.uShoot, world.uShoot);
      gl.uniform1fv(u["uGround[0]"], world.uGround); gl.uniform3fv(u.uSunCol, world.uSunCol); gl.uniform3fv(u.uSunLow, world.uSunLow); gl.uniform3fv(u.uSkyFrom, world.uSkyFrom ?? ground);
      const lean = .17 * DEPTH[FLOOR] * U1 / (cam + DEPTH[FLOOR]) * world.uBend, [sunX, sunY, ...sun] = world.uSun;
      gl.uniform4f(u.uSun, sunX - mx * lean, sunY - my * lean, ...sun);   // follows the mouse once it is the tunnel's own light
      open.fill(1); cut = world.cut;
      if (named && cut > .5) html.classList.add("name-cut");
      gl.uniform1f(u.uU, U1);
    }
    [0, clock * .012 + e * .5, step * Math.PI / 8 - clock * .05 - e * .4, Math.sin(clock * .25) * .05 + e * .16, -clock * .02 - e * .7, clock * .03 + e * .9]
      .forEach((r, i) => (rot[i] = r + spin[i]));
    gl.uniform2f(u.uS, x1, y1); gl.uniform2f(u.uM, mx * .17, my * .17); gl.uniform2f(u.uL, -.12 - mx * .12, -.17 - my * .12);
    gl.uniform1f(u.uCam, cam); gl.uniform1f(u.uLand, smooth(.62, .97, e));
    gl.uniform1f(u.uText, named ? cut : 0);
    gl.uniform1fv(u["uOpen[0]"], open); gl.uniform1fv(u["uRot[0]"], rot);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // The words are printed on the page, so they rush past with it.
    const gone = cam < .3;
    text.style.visibility = gone ? "hidden" : "";
    if (!gone) {
      const k = 1 / cam;
      text.style.transform = e ? `translate(${sx - hole.x * k}px, ${sy - hole.y * k}px) scale(${k})` : "";
      text.style.opacity = e ? smooth(.32, .7, cam) : "";
    }
    hint.style.opacity = open[0] < .9 || world ? 0 : 1 - smooth(0, .1, e);
    const dist = cam + DEPTH[FLOOR], k = mix(fit, 1, smooth(.35, 1, e)) / dist;
    const fx = x1 - mx * .17 * DEPTH[FLOOR] * U / dist, fy = y1 - my * .17 * DEPTH[FLOOR] * U / dist;
    side.style.transform = e > .999 ? "" : `translate(${fx - land.x}px, ${fy - land.y}px) scale(${k})`;
    side.style.opacity = world ? world.demo : open[5] < .5 ? 0 : "";
    side.style.pointerEvents = stage.style.cursor = "";
    if (e < .8) { side.style.pointerEvents = "none"; if (e < .3) stage.style.cursor = "pointer"; }
    if (now.parentNode === side) now.style.opacity = e > .97 ? "" : smooth(.72, .97, e);
  };

  const WORLD = ["uBend", "uTravel", "uRise", "uBlocks", "uSoft", "uSky", "uDim", "uReach", "uLamps", "uStars", "uTrail", "uRays", "uTime", "uNameAt", "uPop", "uStop", "uInk", "uFoot", "uLit"];

  let slow = 0, drawn = 0;
  const frame = (t) => {
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    if (!seen || !window.dive) return;
    requestAnimationFrame(frame);
    clock += dt;
    const to = target(), pull = 1 - Math.exp(-dt * 14);
    at = Math.abs(to - at) < .0004 ? to : at + (to - at) * pull;
    mouse.x += (mouse.tx - mouse.x) * pull * .4; mouse.y += (mouse.ty - mouse.y) * pull * .4;
    if (at < 1 || drawn < 1) draw();                    // nothing left to see once you have landed
    drawn = at;
    // A slow graphics chip gets a coarser picture instead of a stutter.
    slow = dt > .024 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 40 && quality > .5) { quality -= .2; slow = 0; measure(); }
  };
  new IntersectionObserver(([e]) => {
    const was = seen; seen = e.isIntersecting;
    if (seen && !was) { at = target(); last = performance.now(); requestAnimationFrame(frame); }
  }).observe(hero);

  if (matchMedia("(hover: hover) and (pointer: fine)").matches)
    addEventListener("pointermove", (e) => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });

  // Click the hole, or tab into the demo, and you are taken to the bottom.
  const drop = (behavior = "smooth") => dispatchEvent(new Event("glide")) && scrollTo({ top: scrollY + hero.getBoundingClientRect().top + travel(), behavior });
  stage.addEventListener("click", (e) => {
    if (e.target.closest("a, button") || at > .3) return;
    if (e.target.closest(".dive-hint") || Math.hypot(e.clientX - hole.x, e.clientY - stage.getBoundingClientRect().top - hole.y) < U) drop();
  });
  side.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible") && target() < .85) drop("instant"); });

  // ---- The opening ----
  const run = (ms, fn) => new Promise((done) => {
    const t0 = performance.now(), tick = () => { const t = clamp((performance.now() - t0) / ms); fn(t); t < 1 && !over ? requestAnimationFrame(tick) : done(); };
    tick();
  });
  let over = false;
  const showAll = () => { over = true; stopPlaying(); open.fill(1); spin.fill(0); cut = 1; html.classList.toggle("name-cut", named); };
  const shut = () => { over = false; open.fill(0); cut = 0; html.classList.remove("name-cut"); };

  // Plays an opening: scene(t) says what the world looks like t milliseconds in.
  // It has to end on the ordinary view, which then takes over. Resolves to
  // whether it got there.
  const play = async (length, scene) => {
    if (over || !special || !special.ready()) return false;
    draw();                                             // wakes the ordinary shader up now rather than at the end
    world = scene(0); use(special); measure(); world = scene(0); draw();
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);   // the first picture is slow: start the clock after it
    await run(length, (t) => { if (!over) world = scene(t * length); });
    if (over) return false;
    spin.fill(world.uTravel, 1);                        // the rings stay where the journey left them
    cut = 1; stopPlaying();
    return true;
  };
  const stopPlaying = () => { if (!world) return; world = null; use(plain); open.fill(1); measure(); };
  const view = () => ({ W, H, U, hole, box });

  window.dive = {
    showAll, play, view,
  };

  const rings = new Image();
  window.dive.ready = new Promise((ok) => {
    rings.onload = () => { texture(0, rings, true); draw(); ok(true); };
    rings.onerror = () => { giveUp(); ok(false); };
  });
  rings.src = "assets/cut/rings.webp?v=1";
  if (html.classList.contains("intro")) shut();
  measure(); at = target(); draw();
  requestAnimationFrame(frame);
  document.fonts?.ready.then(() => window.dive && measure());
  // A phone's address bar sliding away is a resize too, but nothing here moves.
  const room = matchMedia("(min-width: 900px) and (min-height: 540px), (min-height: 560px)");
  let was = "";
  addEventListener("resize", () => {
    if (!window.dive) return;
    if (!room.matches) { over = true; return giveUp(); }
    const is = [stage.clientWidth, stage.clientHeight, devicePixelRatio, inArcade()].join();
    if (is !== was) { was = is; measure(); }
  });
  new MutationObserver(() => { if (window.dive) { paint(); draw(); } }).observe(html, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (window.dive) { paint(); draw(); } });
})();

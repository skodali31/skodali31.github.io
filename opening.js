// The opening, for browsers that can draw the paper tunnel (dive.js). You begin
// inside the landscape the tunnel's rings are made of, with the whole screen to
// itself. Then the ground bends, the world rolls up around the sun, and the page
// closes in around it: everything you were standing in is the hole in the page.
//
// Each theme tells it its own way:
//   day     the full stop lands, a paper world stands up around it, and rises as the sun
//   night   a falling star, silhouettes, then the moon comes up, lamps go on and the stars leave trails
//   arcade  insert coin, the level loads in blocks, and the run ends in a warp
//
// A scene is a function of time only, so it can be stopped and looked at anywhere.
(() => {
  if (!window.dive || !document.documentElement.classList.contains("intro")) return;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const part = (t, from, to) => clamp((t - from) / (to - from));
  const smooth = (t) => t * t * (3 - 2 * t), glide = (t) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
  const out = (t) => 1 - (1 - t) ** 3;
  const spring = (t) => t <= 0 ? 0 : 1 - Math.exp(-5.5 * t) * Math.cos(8.5 * t);
  const colour = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

  // Standing in it: how far below your eye each sheet's ground is, and how big it is
  // drawn, so that together they make a view. Rolled up they are all alike again.
  const GROUND = [.42, .4, .3, .3, .3, .3], SIZE = [1, 1.6, 1.12, 1.6, 2.4, 3.3];
  const stand = () => {
    const v = dive.view(), tall = v.H > v.W * 1.1;
    return { ...v, tall, U0: tall ? v.H * .4 : Math.max(v.H * .5, v.W * .3), x0: v.W / 2, y0: v.H * (tall ? .64 : .62), nameY: v.H * (tall ? .27 : .22), nameW: v.W * (tall ? .86 : .6) };
  };
  // Everything between the landscape (0) and the ordinary view (1).
  const world = (v, roll) => {
    const back = 1 - (1 - roll) ** 2.2;                // you step back first, then it closes
    return {
      cam: mix(.3, 1, back), U: mix(v.U0, v.U, back), x: mix(v.x0, v.hole.x, back), y: mix(v.y0, v.hole.y, back), demo: 0, cut: 0,
      uBend: roll, uGround: GROUND.map((g) => mix(g, 1, back)), uBig: SIZE.map((k) => mix(k, 1, back)),
      uTravel: 0, uRise: 10, uBlocks: 10, uSoft: .014 * (1 - back), uSky: 1, uDim: 1, uReach: 9, uLamps: 0, uStars: 0, uTrail: 0, uRays: 0, uTime: 0, uLit: 0,
      uSun: [0, 0, 1, 0], uSunCol: [1, 1, 1], uSunLow: [1, 1, 1], uShoot: [0, 0, 0, 0],
      uName: [0, 0, 1, 1], uNameAt: 3, uPop: 10, uStop: 1, uInk: 0, uFoot: v.box?.foot ?? 0,
    };
  };
  // The headline, from filling the sky to its own place on the page.
  const nameAt = (v, home) => {
    const b = v.box; if (!b) return [0, 0, 1, 1];
    const k = v.nameW / (b.w - b.pad * 2), w = b.w * k, h = b.h * k;
    return [mix((v.W - w) / 2, b.x, home), mix(v.nameY - h * .5, b.y, home), mix(w, b.w, home), mix(h, b.h, home)];
  };
  // The middle of the full stop, and its size, for a name in that place.
  const stopAt = (v, n) => { const k = n[2] / (v.box?.w || 1); return [n[0] + n[2] - ((v.box?.pad ?? 0) + 9) * k, n[1] + n[3] * (v.box?.foot ?? 0) - 6 * k, 6 * k]; };

  // length: all of it. words: when the hero's words and the bar at the top come in.
  // The view is at rest a little before the end, while the name turns from paper
  // letters lying on the page into letters cut out of it.
  const REST = 330;
  const settle = (t, length) => ({ cut: smooth(part(t, length - REST, length - REST * .45)), uInk: 1 - smooth(part(t, length - REST * .5, length)) });

  // Blue ink to gold by way of a red dawn; straight across is the colour of mud.
  const dawn = (to, t) => t < .4 ? blend(colour("#2f5d8a"), colour("#ef8a62"), t / .4) : blend(colour("#ef8a62"), colour(to), (t - .4) / .6);

  const day = {
    length: 3500, words: 2500,
    at(t) {
      const HIT = 430, ROLL = 1350, DONE = this.length - REST;
      const v = stand(), w = world(v, glide(part(t, ROLL, DONE)));
      const home = glide(part(t, ROLL - 50, DONE - 200)), [sx, , sr] = stopAt(v, nameAt(v, 0)), floor = v.H * .93;
      // The full stop drops, the ground takes the blow, and it comes back up as the sun.
      const fall = part(t, 170, HIT), up = (t - HIT) / 1000, warm = smooth(part(t, HIT, HIT + 200));
      const x = t < HIT ? sx : mix(sx, mix(v.W * .69, w.x, smooth(part(t, ROLL, DONE - 200))), smooth(part(t, HIT, HIT + 700)));
      const y = t < HIT ? mix(-40, floor, fall * fall) : mix(floor, mix(v.H * .47, w.y, smooth(part(t, ROLL, DONE - 200))), spring(up * 1.1));
      const r = mix(sr * 1.4, Math.min(v.H, v.W * 1.2) * .16, out(part(t, HIT, HIT + 700)));
      return Object.assign(w, settle(t, this.length), {
        uTime: t / 1000, uRise: up * 1.5, uSky: smooth(part(t, HIT, HIT + 450)),
        uRays: .7 * smooth(part(t, HIT + 100, HIT + 700)) * (1 - smooth(part(t, 2300, DONE))),
        uTravel: 2.2 * smooth(part(t, HIT, this.length)),
        uSun: [x, y, r * (1 + .4 * smooth(part(t, 2300, DONE))), (t > 160) * (1 - smooth(part(t, 2450, DONE)))],
        uSunCol: dawn("#ffd873", warm), uSunLow: dawn("#fbb94b", warm),
        uName: nameAt(v, home), uNameAt: home > .004 ? 0 : 3, uPop: t / 1000 * 1.7, uStop: spring(part(t, 2650, 3400) * 1.1),
        demo: smooth(part(t, 2900, 3400)),
      });
    },
  };

  const night = {
    length: 3700, words: 2700,
    at(t) {
      const RISE = 480, ROLL = 1500, DONE = this.length - REST;
      const v = stand(), w = world(v, glide(part(t, ROLL, DONE)));
      const home = glide(part(t, ROLL - 50, DONE - 200)), [sx, sy] = stopAt(v, nameAt(v, 0));
      // A star falls into place as the full stop, and the moon comes up behind the town.
      const shot = part(t, 60, RISE), far = v.W * .62 * (1 - shot), slope = -.5, moon = out(part(t, RISE - 60, RISE + 900));
      const go = smooth(part(t, ROLL, DONE - 200));
      return Object.assign(w, settle(t, this.length), {
        uTime: t / 1000, uLit: 1, uSky: smooth(part(t, 2300, DONE)),
        uTravel: 1.3 * smooth(part(t, 0, this.length)),
        uStars: .95 * part(t, 0, 300) * (1 - smooth(part(t, 2550, 3050))), uTrail: 1.5 * smooth(part(t, ROLL - 250, 3000)),
        uDim: mix(.13, 1, smooth(part(t, 2200, 3000))), uReach: 3.8 * smooth(part(t, RISE, RISE + 1050)), uLamps: part(t, RISE + 250, RISE + 1050),
        uSun: [mix(v.W * .72, w.x, go), mix(v.H * .9, mix(v.H * .49, w.y, go), moon), Math.min(v.H, v.W * 1.2) * .13, (t > RISE - 60) * (1 - smooth(part(t, 2700, DONE)))],
        uSunCol: colour("#fff3d2"), uSunLow: colour("#eccb8c"),
        uShoot: [sx + far, sy + far * slope, Math.atan2(slope, 1), shot > 0 && shot < 1 ? Math.min(1, shot * 6) : 0],
        uName: nameAt(v, home), uNameAt: home > .004 ? 0 : 3, uPop: (t - RISE + 30) / 1000 * 2.2, uStop: t < RISE ? 0 : mix(1.9, 1, out(part(t, RISE, RISE + 350))),
        demo: smooth(part(t, 3100, 3600)),
      });
    },
  };

  // Follows INSERT COIN (script.js). warp: when the name leaves for the headline.
  const arcade = {
    length: 2500, words: 1950, warp: 950,
    at(ms) {
      const t = Math.min(this.length, Math.ceil(ms / 66) * 66), ROLL = 850, DONE = 2300;     // fifteen frames a second
      const v = stand(), w = world(v, smooth(part(t, ROLL, DONE))), set = smooth(part(t, ROLL, DONE - 200));
      return Object.assign(w, {
        cut: 0, uTime: t / 1000, uBlocks: t / 1000 * 1.7 + .35, uSoft: 0,
        uTravel: 5 * part(t, 100, this.length) ** 1.4,
        uStars: .9 * (1 - part(t, 1700, 2100)), uTrail: .05 + 1.4 * part(t, 450, 1400),
        uSun: [mix(v.W * .5, w.x, set), mix(v.H * .52, w.y, set), Math.min(v.H, v.W * 1.2) * .27 * mix(1, .8, set), +(t < 2050)], uSunCol: colour("#ffd23f"), uSunLow: colour("#ff3d7f"),
        demo: +(t > 2150),
      });
    },
  };
  // Nobody came to watch an opening: all of it a little faster than it was drawn.
  const PACE = 1.1;
  const brisk = (s) => ({ length: s.length / PACE, words: s.words / PACE, warp: s.warp / PACE, at: (t) => s.at(t * PACE) });
  window.opening = { day: brisk(day), night: brisk(night), arcade: brisk(arcade) };
})();

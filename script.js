// Footer year
document.getElementById("year").textContent = new Date().getFullYear();

// Theme toggle (remembers choice)
const root = document.documentElement;
document.querySelector(".theme-toggle").addEventListener("click", () => {
  const isDark =
    root.dataset.theme === "dark" ||
    (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  const next = isDark ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch (e) {}
});

// Mobile menu
const menuBtn = document.querySelector(".menu-toggle");
const links = document.querySelector(".nav-links");
menuBtn.addEventListener("click", () => {
  const open = links.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", open);
});
const closeMenu = () => {
  links.classList.remove("open");
  menuBtn.setAttribute("aria-expanded", "false");
};
links.addEventListener("click", (e) => { if (e.target.closest("a")) closeMenu(); });
// Close on Escape (returning focus to the button) or on a tap outside the menu
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && links.classList.contains("open")) { closeMenu(); menuBtn.focus(); }
});
document.addEventListener("click", (e) => {
  if (links.classList.contains("open") && !e.target.closest(".nav nav")) closeMenu();
});

// Copy email address
const copyBtn = document.querySelector(".copy-btn");
copyBtn?.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(document.querySelector(".email").textContent);
    copyBtn.textContent = "Copied ✓";
  } catch (e) {
    getSelection().selectAllChildren(document.querySelector(".email"));   // fall back to selecting it
    copyBtn.textContent = "Selected";
  }
  clearTimeout(copyBtn._t);
  copyBtn._t = setTimeout(() => (copyBtn.textContent = "Copy"), 1800);
});

// Highlight the nav link for the section currently on screen
const navLinks = [...document.querySelectorAll(".nav-links a")];
const sections = navLinks.map((a) => document.querySelector(a.getAttribute("href")));
const spy = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
  }),
  { rootMargin: "-45% 0px -50% 0px" }
);
sections.forEach((s) => s && spy.observe(s));

// Runner bar: the page is a 5K cross-country course. Draws a rolling
// elevation profile, fills the covered part as you scroll, and moves the
// runner along the terrain. The runner strides while you move, turns
// around when you scroll up, and shows the distance covered.
const race = document.querySelector(".race");
const H = 14;                                        // course height in px
const terrain = (t) =>                               // gentle rolling hills, y in px
  H - 4 - 2.6 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (1.6 * t - 0.15)))
        - 1.6 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (4.3 * t + 0.4)));
const pts = [];
for (let i = 0; i <= 200; i++) pts.push(`${(i / 200) * 1000},${terrain(i / 200).toFixed(2)}`);
const d = "M" + pts.join(" L");
race.querySelector(".trail").setAttribute("d", d);
race.querySelector(".trail-done").setAttribute("d", d);
const coveredRect = race.querySelector(".covered-rect");
const runnerPos = race.querySelector(".runner-pos");
const pace = race.querySelector(".pace");

// course flags at 1K, 2K, 3K, 4K
const flags = [1, 2, 3, 4].map((k) => {
  const f = document.createElement("span");
  f.className = "km";
  f.style.left = k * 20 + "%";
  f.style.top = terrain(k / 5) + "px";
  race.appendChild(f);
  return f;
});

let lastY = scrollY, idle, wasStart = true, goUntil = 0, goTimer;
const updateRace = (moving) => {
  const max = document.documentElement.scrollHeight - innerHeight;
  const pct = max > 0 ? Math.min(1, scrollY / max) : 0;
  const w = race.clientWidth;
  const x = Math.min(w - 10, Math.max(10, pct * w));
  runnerPos.style.transform = `translate(${x}px, ${terrain(x / w)}px)`;
  coveredRect.setAttribute("width", (x / w) * 1000);
  flags.forEach((f, i) => f.classList.toggle("passed", pct >= (i + 1) / 5));
  const done = pct >= 0.995;
  const atStart = pct <= 0.002;
  if (wasStart && !atStart) {            // just left the start line: flash "Go!"
    goUntil = performance.now() + 900;
    clearTimeout(goTimer);
    goTimer = setTimeout(() => updateRace(false), 950);
  }
  wasStart = atStart;
  const going = !done && !atStart && performance.now() < goUntil;
  pace.textContent = done ? "5K done 🎉" : atStart ? "On your marks" : going ? "Go!" : (pct * 5).toFixed(1) + " km";
  race.classList.toggle("done", done);
  race.classList.toggle("start", atStart);
  race.classList.toggle("go", going);
  race.classList.toggle("early", x < 140);
  if (scrollY !== lastY) race.classList.toggle("back", scrollY < lastY);
  lastY = scrollY;
  if (moving) {
    race.classList.add("moving");
    clearTimeout(idle);
    idle = setTimeout(() => race.classList.remove("moving"), 300);
  }
};
addEventListener("scroll", () => updateRace(true), { passive: true });
addEventListener("resize", () => updateRace(false));
updateRace(false);

// Tempo demo in the hero. Types one rule at a time into the little editor;
// when a rule is finished the board lights every square that rule can reach,
// staggered outward, and the status line counts them. Then the rule is
// rewritten and the board answers again. Pauses off screen, on a hidden tab,
// or with the button. Reduced motion shows the knight's finished state.
(() => {
  const demo = document.querySelector(".demo");
  if (!demo) return;
  const board = demo.querySelector(".demo-board");
  const nameEl = demo.querySelector(".nm"), letterEl = demo.querySelector(".lt"), l2 = demo.querySelector(".l2");
  const count = demo.querySelector(".demo-count"), sub = demo.querySelector(".demo-sub");
  const btn = demo.querySelector(".demo-toggle");
  const N = 7, MID = 3;

  const cells = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const d = document.createElement("span");
    d.className = "c" + ((r + c) % 2 ? " dk" : "");
    board.appendChild(d); cells.push(d);
  }
  const piece = document.createElement("span");
  piece.className = "pc"; cells[MID * N + MID].appendChild(piece);

  const leap = (a, b) => [[a, b], [b, a], [-a, b], [-b, a], [a, -b], [b, -a], [-a, -b], [-b, -a]];
  const ok = (c, r) => c >= 0 && c < N && r >= 0 && r < N;
  const slide = (dirs) => dirs.flatMap(([dc, dr]) => { const out = []; for (let k = 1; ok(MID + dc * k, MID + dr * k); k++) out.push([dc * k, dr * k]); return out; });
  const ALL = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const scenes = [
    { name: "knight", letter: "N", rule: ["leap", " (1, 2)"], moves: leap(1, 2) },
    { name: "camel", letter: "C", rule: ["leap", " (1, 3)"], moves: leap(1, 3) },
    { name: "zebra", letter: "Z", rule: ["leap", " (2, 3)"], moves: leap(2, 3) },
    { name: "queen", letter: "Q", rule: ["slide", " all"], moves: slide(ALL) },
  ];

  const setRule = (kw, rest) => { l2.innerHTML = "  " + (kw ? `<span class="kw">${kw}</span>` : "") + rest; };
  const show = (s, stagger) => {
    const sq = s.moves.map(([dc, dr]) => [MID + dc, MID + dr]).filter(([c, r]) => ok(c, r));
    sq.forEach(([c, r], i) => {
      const el = cells[r * N + c];
      el.style.setProperty("--d", stagger ? Math.round(Math.hypot(c - MID, r - MID) * 70 + i * 12) + "ms" : "0ms");
      el.classList.add("on");
    });
    count.textContent = sq.length + " legal moves";
    sub.textContent = "from one line of Tempo";
  };
  const clear = () => cells.forEach((el) => { el.style.setProperty("--d", "0ms"); el.classList.remove("on"); });

  const first = scenes[0];
  piece.textContent = first.letter;
  show(first, false);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // A sleep that only counts time while the demo is allowed to run
  let userPaused = false, onScreen = true;
  const running = () => !userPaused && onScreen && !document.hidden;
  const sleep = (ms) => new Promise((done) => {
    let left = ms, last = performance.now();
    const tick = (now) => { if (running()) left -= now - last; last = now; left <= 0 ? done() : requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const type = async (setter, text, speed) => { for (let i = 1; i <= text.length; i++) { setter(text.slice(0, i)); await sleep(speed); } };
  const erase = async (setter, text, speed) => { for (let i = text.length - 1; i >= 0; i--) { setter(text.slice(0, i)); await sleep(speed); } };

  const loop = async () => {
    let i = 0;
    await sleep(2600);                                  // let the hero settle on the knight first
    for (;;) {
      const cur = scenes[i], next = scenes[(i + 1) % scenes.length];
      demo.classList.add("typing");
      clear();
      count.textContent = "Writing a new piece…";
      sub.textContent = "";
      // erase the old rule and name, then type the new ones
      const ruleText = cur.rule.join("");
      await erase((t) => setRule(t.slice(0, cur.rule[0].length), t.slice(cur.rule[0].length)), ruleText, 26);
      await erase((t) => (nameEl.textContent = t), cur.name, 30);
      demo.classList.add("swap");
      letterEl.textContent = next.letter; piece.textContent = next.letter;
      await type((t) => (nameEl.textContent = t), next.name, 62);
      demo.classList.remove("swap");
      const full = next.rule.join("");
      await type((t) => setRule(t.slice(0, next.rule[0].length), t.slice(next.rule[0].length)), full, 58);
      demo.classList.remove("typing");
      await sleep(260);
      show(next, true);
      await sleep(3200);
      i = (i + 1) % scenes.length;
    }
  };

  new IntersectionObserver(([e]) => (onScreen = e.isIntersecting)).observe(demo);
  btn.addEventListener("click", () => {
    userPaused = !userPaused;
    btn.setAttribute("aria-pressed", userPaused);
    btn.setAttribute("aria-label", (userPaused ? "Play" : "Pause") + " the Tempo demo");
    demo.classList.toggle("paused", userPaused);
  });
  loop();
})();

// Experience rail: drawn by scroll. The line follows a point 62% down the
// viewport; each stop lights up as the line reaches its marker.
(() => {
  const wrap = document.querySelector(".timeline-wrap");
  if (!wrap) return;
  const rail = wrap.querySelector(".rail");
  const fill = wrap.querySelector(".rail-fill");
  const items = [...wrap.querySelectorAll(".timeline > li")];
  // End the rail exactly at the last marker's centre.
  const size = () => {
    const last = items[items.length - 1];
    rail.style.bottom = wrap.offsetHeight - (last.offsetTop + 40) + "px";
  };
  size();
  addEventListener("resize", size);
  addEventListener("load", size);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    items.forEach((li) => li.classList.add("on"));
    return;
  }
  let queued = false;
  const update = () => {
    queued = false;
    const pen = innerHeight * 0.62;
    const r = rail.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (pen - r.top) / r.height));
    fill.style.setProperty("--draw", p.toFixed(4));
    const tip = r.top + p * r.height;
    items.forEach((li) => {
      const node = li.getBoundingClientRect().top + 40; // marker centre
      const on = node <= tip + 1;
      if (on !== li.classList.contains("on")) {
        li.classList.toggle("on", on);
        if (on) {
          li.classList.add("pop");
          setTimeout(() => li.classList.remove("pop"), 260);
        }
      }
    });
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  update();
})();

// About: an ASCII runner. A stick figure is drawn on a hidden canvas each
// frame, then sampled into characters. It scrambles in from noise when it
// first scrolls into view, and scatters around the pointer.
(() => {
  const pre = document.querySelector(".ascii-art");
  if (!pre) return;
  const COLS = 34, ROWS = 20, CW = 4, CH = 7;
  const W = COLS * CW, H = ROWS * CH;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true });
  const RAMP = " .:-=+*#%@";
  const NOISE = "!#$%&*+=?<>/\\|~^";
  const rnd = () => NOISE[(Math.random() * NOISE.length) | 0];
  const rad = (d) => (d * Math.PI) / 180;
  // A point reached from (x, y) by a limb of length l at angle a from straight down.
  const limb = (x, y, l, a) => [x + l * Math.sin(rad(a)), y + l * Math.cos(rad(a))];
  const line = (pts) => {
    g.beginPath(); g.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]);
    g.stroke();
  };

  const draw = (t, ground) => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = g.fillStyle = "#000";
    g.lineCap = g.lineJoin = "round";
    const bob = 4 * Math.abs(Math.cos(t));
    const hip = [W * 0.46, 81 - bob];
    const sh = limb(...hip, 32, 180 - 14); // torso leans forward
    const leg = (p) => {
      const th = 34 * Math.sin(p);
      const flex = 12 + 78 * Math.max(0, Math.sin(p - 1.9));
      const knee = limb(...hip, 27, th);
      line([hip, knee, limb(...knee, 27, th - flex)]);
    };
    const arm = (p) => {
      const u = -38 * Math.sin(p);
      const el = limb(...sh, 19, u);
      line([sh, el, limb(...el, 17, u + 95)]);
    };
    g.lineWidth = 9;
    leg(t + Math.PI); arm(t);              // far side
    g.lineWidth = 11;
    line([hip, sh]);
    leg(t); arm(t + Math.PI);              // near side
    g.beginPath(); g.arc(sh[0] + 7, sh[1] - 16, 10, 0, 7); g.fill();
    // ground: dashes sliding left
    g.lineWidth = 2;
    for (let x = -ground; x < W; x += 16) line([[x, H - 3], [x + 7, H - 3]]);
  };

  const sample = () => {
    const d = g.getImageData(0, 0, W, H).data;
    const cov = new Float32Array(COLS * ROWS);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        let s = 0;
        for (let y = 0; y < CH; y++)
          for (let x = 0; x < CW; x++) s += d[((r * CH + y) * W + c * CW + x) * 4 + 3];
        cov[r * COLS + c] = s / (CW * CH * 255);
      }
    return cov;
  };

  const reveal = new Float32Array(COLS * ROWS); // per-cell settle time (ms)
  let start = 0, pointer = null;
  const render = (t, ground, now) => {
    draw(t, ground);
    const cov = sample();
    let out = "";
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c, v = cov[i];
        let ch = v < 0.04 ? " " : RAMP[Math.min(RAMP.length - 1, 1 + Math.floor(v * (RAMP.length - 1)))];
        if (now - start < reveal[i]) ch = Math.random() < 0.55 ? rnd() : " ";
        else if (pointer) {
          const dx = c - pointer[0], dy = (r - pointer[1]) * 1.8, dist = Math.hypot(dx, dy);
          if (dist < 5 && Math.random() < 1 - dist / 5) ch = ch === " " ? (Math.random() < 0.35 ? rnd() : " ") : rnd();
        }
        out += ch;
      }
      out += "\n";
    }
    pre.textContent = out;
  };

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    render(0.9, 0, Infinity);
    return;
  }

  for (let i = 0; i < reveal.length; i++)
    reveal[i] = (i % COLS) * 22 + Math.random() * 260; // sweep left to right
  let visible = false, started = false, last = 0, phase = 0, ground = 0, raf = 0;
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) return;
    if (now - last >= 1000 / 24) {              // ASCII reads best a little choppy
      const dt = last ? Math.min(now - last, 100) : 0;
      last = now;
      phase += dt * 0.0105;
      ground = (ground + dt * 0.11) % 16;
      render(phase, ground, now);
    }
    raf = requestAnimationFrame(tick);
  };
  const go = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !started) { started = true; start = performance.now(); }
    go();
  }).observe(pre);
  document.addEventListener("visibilitychange", go);
  pre.parentElement.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = pre.getBoundingClientRect();
    pointer = [((e.clientX - r.left) / r.width) * COLS, ((e.clientY - r.top) / r.height) * ROWS];
  });
  pre.parentElement.addEventListener("pointerleave", () => { pointer = null; });
  render(0, 0, Infinity); // something sensible before the first frame
})();

// Projects: tilt the exploded stack toward the cursor, move the glare, and
// let the label follow. Mouse only; touch keeps the plain layout.
(() => {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelectorAll(".work-media").forEach((m) => {
    const set = (k, v) => m.style.setProperty(k, v);
    m.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") m.classList.add("live"); });
    m.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = m.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      set("--cx", e.clientX - r.left + "px");
      set("--cy", e.clientY - r.top + "px");
      set("--gx", x * 100 + "%");
      set("--gy", y * 100 + "%");
      if (!still) {
        set("--ry", ((x - 0.5) * 14).toFixed(2) + "deg");
        set("--rx", ((0.5 - y) * 10).toFixed(2) + "deg");
      }
    });
    m.addEventListener("pointerleave", () => {
      m.classList.remove("live");
      set("--rx", "0deg"); set("--ry", "0deg");
    });
  });
})();

// Entry animation (see the .intro-screen styles). Runs only when the inline
// head script added html.intro.
(() => {
  const html = document.documentElement;
  const screen = document.querySelector(".intro-screen");
  if (!screen || !html.classList.contains("intro")) return;
  try { sessionStorage.setItem("introSeen", "1"); } catch (e) {}
  const pill = screen.querySelector(".intro-pill");
  const row = screen.querySelector(".intro-row");
  const words = [...screen.querySelectorAll(".intro-word")];
  const shots = [...pill.querySelectorAll("img")];
  const names = [...screen.querySelectorAll(".intro-slot span")];
  // Split each word into letters for the cascade.
  const letters = words.map((w) => {
    const t = w.textContent; w.textContent = "";
    return [...t].map((c) => { const s = document.createElement("span"); s.className = "ic"; s.textContent = c; w.append(s); return s; });
  });
  const anims = [];
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    anims.forEach((a) => a.cancel());
    html.classList.remove("intro", "intro-open");
    ["keydown", "wheel", "touchmove"].forEach((e) => removeEventListener(e, end));
  };
  screen.addEventListener("click", end);
  ["keydown", "wheel", "touchmove"].forEach((e) => addEventListener(e, end, { passive: true }));

  const OUT = "cubic-bezier(.23, 1, .32, 1)", IN_OUT = "cubic-bezier(.77, 0, .175, 1)", IN = "cubic-bezier(.7, 0, .84, 0)";
  const play = (el, frames, opts) => { const a = el.animate(frames, { fill: "both", ...opts }); anims.push(a); return a; };

  const run = () => {
    if (ended) return;
    const cs = getComputedStyle(screen);
    const pw = cs.getPropertyValue("--pw").trim() || "3em", ph = cs.getPropertyValue("--ph").trim() || "1.3em";
    // 1. Letters rise out of their masks; the hairline draws from the middle.
    letters.flat().forEach((c, i) =>
      play(c, [{ transform: "translateY(110%)" }, { transform: "none" }], { duration: 750, delay: 60 + i * 40, easing: OUT }));
    play(pill, [{ height: "0em" }, { height: ".86em" }], { duration: 450, delay: 350, easing: "cubic-bezier(.5,0,.3,1)" });
    // 2. The line opens: slit, circle, pill. The halves are pushed apart.
    play(pill, [
      { width: ".03em", height: ".86em", offset: 0 },
      { width: ".18em", height: ".86em", offset: .25, easing: "cubic-bezier(.45,0,.3,1)" },
      { width: ".86em", height: ".86em", offset: .55, easing: "cubic-bezier(.4,0,.2,1)" },
      { width: pw, height: ph, offset: 1 },
    ], { duration: 1000, delay: 900, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" });
    play(row, [{ gap: ".05em" }, { gap: ".13em" }], { duration: 1000, delay: 900, easing: "cubic-bezier(.4,0,.2,1)" });
    // 3. The work flicks past inside the window, each name rolling in below.
    const SLOT = 560, FIRST = 1150;
    shots.forEach((img, i) => {
      const at = FIRST + i * SLOT, last = i === shots.length - 1;
      play(img, last
        ? [{ opacity: 0, transform: "scale(1.12)" }, { opacity: 1, transform: "scale(1)" }]
        : [{ opacity: 0, transform: "scale(1.12)", offset: 0 }, { opacity: 1, transform: "scale(1.02)", offset: .35 },
           { opacity: 1, transform: "scale(1)", offset: 1 }],
        { duration: last ? 600 : SLOT + 200, delay: at, easing: OUT });
      play(names[i], last
        ? [{ transform: "translateY(110%)" }, { transform: "none" }]
        : [{ transform: "translateY(110%)", offset: 0 }, { transform: "none", offset: .3 },
           { transform: "none", offset: .8 }, { transform: "translateY(-110%)", offset: 1 }],
        { duration: last ? 450 : SLOT, delay: at, easing: OUT });
    });
    // 4. The window grows until it is the page; the screenshot clears first so
    //    the real site shows through, and the name falls away to the sides.
    const GROW = FIRST + shots.length * SLOT + 250;
    const scale = (Math.hypot(innerWidth, innerHeight) * 1.15) / (parseFloat(cs.fontSize) * parseFloat(ph));
    setTimeout(() => { if (!ended) html.classList.add("intro-open"); }, GROW);
    play(pill, [{ backgroundColor: getComputedStyle(pill).backgroundColor }, { backgroundColor: "transparent" }],
      { duration: 10, delay: GROW, fill: "forwards" });
    shots.forEach((img) => play(img, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: GROW, easing: "ease-out", fill: "forwards" }));
    play(names[names.length - 1], [{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: GROW, fill: "forwards" });
    letters.flat().forEach((c, i) =>
      play(c, [{ transform: "none" }, { transform: "translateY(-115%)" }],
        { duration: 420, delay: GROW - 480 + i * 25, easing: IN, fill: "forwards" }));
    play(pill, [{ transform: "scale(1)" }, { transform: `scale(${scale.toFixed(2)})` }],
      { duration: 900, delay: GROW, easing: IN_OUT }).finished.then(end, () => {});
  };
  const ready = [document.fonts ? document.fonts.ready : null, ...shots.map((i) => i.decode().catch(() => {}))];
  Promise.race([Promise.all(ready), new Promise((r) => setTimeout(r, 1500))]).then(run);
})();

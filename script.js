// Footer year
document.getElementById("year").textContent = new Date().getFullYear();

// Themes. Light or dark, plus the arcade look, which sits on top of either and
// is off unless the joystick turned it on; all of it is remembered. Where View
// Transitions are supported the new theme spreads out in a circle from the
// button; otherwise, and with reduced motion, it switches instantly.
const root = document.documentElement;
const themeToggle = document.querySelector(".theme-toggle");
const arcadeToggle = document.querySelector(".arcade-toggle");
const inArcade = () => root.classList.contains("arcade");

// Into the arcade the same circle spreads in big pixels with a ragged rim. Each
// block of the screen gets a time, by distance from the button plus a little
// luck: first the old page lets go of it (the marquee yellow behind shows
// through), a moment later the new page fills it. pixelTiles returns one list of
// clip paths per test, each asking which blocks to keep as time passes.
const RAGGED = .16, RIM = .07;
const pixelTiles = (x, y, radius, ...tests) => {
  const size = Math.ceil(Math.max(innerWidth, innerHeight) / 36), STEPS = 30;
  const x0 = (x % size) - size * 1.5, y0 = (y % size) - size * 3.5;      // a block centred on the button
  const rows = [];
  for (let cy = y0; cy < innerHeight + size * 3; cy += size) {
    const row = [];
    for (let cx = x0; cx < innerWidth + size; cx += size)
      row.push(Math.hypot(cx + size / 2 - x, cy + size / 2 - y) / radius + Math.random() * RAGGED);
    rows.push(row);
  }
  const blocks = (keep) => {                            // runs of neighbours become one rectangle
    let d = "";
    rows.forEach((row, r) => {
      for (let i = 0; i < row.length; i++) {
        const from = i;
        while (i < row.length && keep(row[i])) i++;
        if (i > from) d += `M${x0 + from * size} ${y0 + r * size}h${(i - from) * size + .5}v${size + .5}h${(from - i) * size - .5}z`;
      }
    });
    return `path("${d || "M0 0z"}")`;
  };
  const last = 1 + RAGGED + RIM, lists = tests.map(() => []);
  for (let k = 0; k <= STEPS; k++) {
    const t = (k / STEPS) ** 1.25 * last;
    tests.forEach((keep, i) => lists[i].push(blocks((c) => keep(c, t))));
  }
  return lists;
};
const pixelSpread = (x, y, radius) => {
  const [now, old] = pixelTiles(x, y, radius, (c, t) => c <= t - RIM, (c, t) => c > t);
  const play = (clipPath, layer) => root.animate({ clipPath, easing: "step-end" }, { duration: 950, fill: "both", pseudoElement: `::view-transition-${layer}(root)` });
  play(now, "new"); play(old, "old");
};

const switchTheme = (from, apply, pixels = false) => {
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.toggle("pixel-switch", pixels);
  root.classList.add("theme-switching");               // freeze colour transitions in the snapshot
  const t = document.startViewTransition(apply);
  t.ready.then(() => {
    if (pixels) return pixelSpread(x, y, radius);
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 700, easing: "cubic-bezier(.77, 0, .175, 1)", pseudoElement: "::view-transition-new(root)" }
    );
  }).catch(() => {});
  t.finished.finally(() => root.classList.remove("theme-switching", "pixel-switch"));
};

// The arcade type is a different size, so the page changes length. Hold on to
// whatever the visitor is looking at and put it back under the header.
const setArcade = (on) => {
  const LINE = innerHeight * 0.35;
  const top = scrollY < 40, end = scrollY > root.scrollHeight - innerHeight - 40;
  const here = [...document.querySelectorAll(".hero, .work, .timeline > li, .about-grid, .contact-card, .results")]
    .filter((el) => el.getBoundingClientRect().top <= LINE).pop();
  const was = here?.getBoundingClientRect();
  root.style.overflowAnchor = "none";                  // or the browser corrects for it a second time
  root.classList.toggle("arcade", on);
  try { on ? localStorage.setItem("arcade", "1") : localStorage.removeItem("arcade"); } catch (e) {}
  labelThemes();
  if (here && !top) {
    const now = here.getBoundingClientRect();
    const into = Math.min(1, (LINE - was.top) / was.height);
    scrollTo({ top: end ? root.scrollHeight : scrollY + now.top + into * now.height - LINE, behavior: "instant" });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => (root.style.overflowAnchor = "")));
  dispatchEvent(new Event("restyle"));
  dispatchEvent(new Event("resize"));                   // the course, the bubble and the rail measure again
};
const labelThemes = () => {
  const on = inArcade();
  arcadeToggle.setAttribute("aria-pressed", on);
  arcadeToggle.dataset.tip = on ? "leave the arcade" : "arcade theme";
  themeToggle.setAttribute("aria-label", on ? "Leave the arcade theme" : "Switch light or dark mode");
};
labelThemes();

// The pixel typefaces are only fetched when someone heads for the joystick.
let faces;
const loadFaces = () => faces ||= Promise.race([
  Promise.all(['16px "Press Start 2P"', '16px "VT323"'].map((f) => document.fonts?.load(f))).catch(() => {}),
  new Promise((r) => setTimeout(r, 1500)),
]);
["pointerenter", "focus"].forEach((e) => arcadeToggle.addEventListener(e, loadFaces));
let wantArcade = inArcade();
const goArcade = async (on, from) => {
  wantArcade = on;
  if (on) await loadFaces();
  if (on !== wantArcade || on === inArcade()) return;   // changed their mind meanwhile
  switchTheme(from, () => setArcade(on), on);
};
arcadeToggle.addEventListener("click", () => goArcade(!wantArcade, arcadeToggle));

themeToggle.addEventListener("click", () => {
  if (inArcade()) return goArcade(false, themeToggle);  // back to the light or dark page they came from
  const isDark =
    root.dataset.theme === "dark" ||
    (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  const next = isDark ? "light" : "dark";
  switchTheme(themeToggle, () => {
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) {}
  });
});

// The 8-bit runner and snail. Each letter is a colour, each character one
// pixel. They sit inside the same two SVGs as the line drawings, hidden until
// the arcade theme is on, so everything that moves the originals moves them.
(() => {
  const race = document.querySelector(".race");
  if (!race) return;
  const INK = { r: "#ff5470", h: "#7a4a2b", s: "#ffc999", k: "#0c0a20", b: "#4db5ff", y: "#ffd23f", d: "#2c6fb5", w: "#fff6e0", g: "#4dffb0", o: "#c8324e",
    l: "#8fd0ff", n: "#17143a" };
  const NS = "http://www.w3.org/2000/svg", PX = 2;
  const draw = (parent, rows, x0, y0) => {
    const g = document.createElementNS(NS, "g"), d = {};
    g.setAttribute("class", "px");
    g.setAttribute("shape-rendering", "crispEdges");
    rows.forEach((row, y) => {
      for (const m of row.matchAll(/([a-z])\1*/g))
        d[m[1]] = (d[m[1]] || "") + `M${x0 + m.index * PX} ${y0 + y * PX}h${m[0].length * PX}v${PX}h${-m[0].length * PX}z`;
    });
    Object.entries(d).forEach(([ink, path]) => {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", path); p.setAttribute("fill", INK[ink]);
      g.append(p);
    });
    parent.append(g);
    return g;
  };
  const HEAD = ["...rrrr.....", "..rrrrrr....", "..rrrrrrrr..", "..hhssks....", "..hsssss....", "...ssss....."];
  const BODY = {
    stand: ["...bbyb.....", "..sbbybs....", "..sbbybs....", "...bbbb.....", "...dddd.....", "...d..d.....", "...s..s.....", "...ww.ww...."],
    reach: ["..bbybb..s..", ".sbbybbsss..", "ss.bybb.....", "s..bbbb.....", "...dddd.....", "..ddd.ddd...", ".ss.....ss..", "ww.......ww."],
    pass1: ["...bbyb.....", "..sbbybs....", "..sbbybss...", "...bbbb.....", "...dddd.....", ".wsdddd.....", ".w...ss.....", ".....ww....."],
    cross: ["...bbyb.....", ".ssbbybs.s..", "ss.bbybsss..", "...bbbb.....", "..ddddd.....", ".ddd.ddd....", "ss.....ss...", "w.......ww.."],
    pass2: ["...bbyb.....", "...sbybs....", "...bsybs....", "...bbbb.....", "...dddd.....", "..wddddd....", "..wss.ss....", ".....ww....."],
  };
  const runner = race.querySelector(".runner"), frames = {};
  Object.entries(BODY).forEach(([name, rows]) =>
    (frames[name] = draw(runner, [...HEAD, ...rows], -12, -26 - (name.startsWith("pass") ? PX : 0))));
  // Hooked by the belt: folded in half, cap, arms and legs all out in front.
  frames.yank1 = draw(runner, ["........rrrr...", ".......rrrrrr..", ".......hhssks..", "..bbbb..sssss..", ".bbbybbssssssss", ".bbbybb........", ".ddddddsssw....", "..ddddddsssw..."], -12, -22);
  frames.yank2 = draw(runner, ["........rrrr...", ".......rrrrrr..", ".......hhssks.s", "..bbbb..ssssss.", ".bbbybbssss....", ".bbbybb...sssw.", ".dddddddss.....", "..dddddsssw...."], -12, -22);
  const CYCLE = ["reach", "pass1", "cross", "pass2"];
  const shown = new WeakMap();
  race.sprite = (ph, amp, target = frames) => {                          // amp: 0 standing, 1 running, -1 on the hook
    const name = amp < 0 ? (Math.floor(ph) % 2 ? "yank1" : "yank2")
      : amp < 0.35 ? "stand" : CYCLE[Math.floor(ph / (Math.PI / 2)) % 4];
    if (name === shown.get(target)) return;
    shown.set(target, name);
    Object.entries(target).forEach(([k, g]) => (g.style.visibility = k === name ? "" : "hidden"));
  };
  race.sprite(0, 0);
  const scene = document.querySelector(".finisher");
  scene.append(runner.cloneNode(true));
  const copies = scene.querySelectorAll(".runner .px");
  scene.frames = Object.fromEntries(Object.keys(frames).map((key, i) => [key, copies[i]]));

  // His mute button, redrawn to match: same parts, same class names, so the
  // bars drop and the lock snaps on exactly as they do in the other themes.
  const icon = document.createElementNS(NS, "svg");
  icon.setAttribute("viewBox", "0 0 44 44");
  icon.setAttribute("class", "bit");
  icon.setAttribute("aria-hidden", "true");
  const part = (name, rows, x = 0, y = 0) => {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", name);
    draw(g, rows, x, y);
    icon.append(g);
  };
  const BARS = "ld...ld...ld...ld...ld", RAIL = "l".repeat(22), RAIL2 = "d".repeat(22);
  const CELL = [RAIL, RAIL2, ...Array(18).fill(BARS), RAIL, RAIL2];
  part("wall", CELL);
  // a dark edge around him, so he stands clear of the bars behind
  const him = ["", ...[...HEAD, ...BODY.stand].map((r) => "." + r)], solid = (x, y) => /[a-z]/.test(him[y]?.[x] || "");
  const edge = Array.from({ length: 16 }, (_, y) => Array.from({ length: 14 }, (_, x) =>
    [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => solid(x + i, y + j))) ? "n" : ".").join(""));
  part("inmate", edge, 10, 14);
  draw(icon.lastChild, him, 10, 14);
  part("chat", [".nnnnnnnnn", "nnwwwwwwwn", "nwwwwwwwww", "nwwkwkwkww", "nwwwwwwwww", "nnwwwwwwwn", ".nwwnnnnn.", ".nwnn.....", ".nnn......"], 24, 0);
  part("gate", CELL);
  part("lock", ["..nnnnn..", ".nnyyynn.", ".nynnnyn.", "nnynnnynn", "nyyyyyyyn", "nyyykyyyn", "nyyykyyyn", "nyyyyyyyn", "nnnnnnnnn"], 25, 24);
  document.querySelector(".quiet-toggle")?.append(icon);

  draw(race.querySelector(".slug"), ["", "", "", "...........w.w.", "...........g.g.", "...........ggg.", "...........gkgg", "..........ggggg", ".........ggggg.", ".gggggggggggg..", "ggggggggggggg.."], -15, -20);
  draw(race.querySelector(".house"), ["", "....ooooo......", "...orrrrro.....", "..orryyyrro....", "..oryrrryro....", "..oryryyrro....", "..oryrrrrro....", "...oyyyyro.....", "....ooooo......"], -15, -20);
})();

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

// Runner bar: the page is a 5K. The header's bottom hairline fills as you
// scroll, with ticks at each kilometre. The runner's stride phase comes from
// how far you have scrolled, so it runs only while you scroll; when you stop,
// it eases to a standstill. It turns to face the direction you scroll.
(() => {
  const race = document.querySelector(".race");
  if (!race) return;
  const pos = race.querySelector(".runner-pos");
  const body = race.querySelector(".runner .body");
  const pace = race.querySelector(".pace");
  const ticks = [1, 2, 3, 4].map((k) => {
    const t = document.createElement("span");
    t.className = "km"; t.style.left = k * 20 + "%";
    race.append(t); return t;
  });
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const rad = Math.PI / 180;
  // Two-segment limb from (x, y) at angle a (deg from straight down), bend b.
  const limb = (x, y, a, b, l1, l2) => {
    const kx = x + Math.sin(a * rad) * l1, ky = y + Math.cos(a * rad) * l1;
    const c = a + b;
    return `M${x},${y} L${kx.toFixed(2)},${ky.toFixed(2)} L${(kx + Math.sin(c * rad) * l2).toFixed(2)},${(ky + Math.cos(c * rad) * l2).toFixed(2)}`;
  };
  // Pose at stride phase ph (radians) and intensity amp (0 standing, 1 running).
  const pose = (ph, amp) => {
    const s = Math.sin(ph), bob = -Math.abs(Math.cos(ph)) * 1.2 * amp;
    const lean = 10 * amp, hx = -lean * 0.12, hy = -9 + bob;          // hip
    const sx = hx + Math.sin(lean * rad) * 8, sy = hy - 8;             // shoulder
    const thigh = (t, side) => 38 * amp * t + 15 * (1 - amp) * side;
    const knee = (t) => -(14 + 70 * Math.max(0, -t)) * amp - 4;       // trailing leg folds
    const leg = (t, side) => limb(hx, hy, thigh(t, side), knee(t) * Math.min(1, amp * 4), 5.2, 5.2);
    const arm = (t) => limb(sx, sy, -40 * amp * t, 70 * amp + 10, 4, 3.6);
    body.setAttribute("d",
      `${leg(s, 1)} ${leg(-s, -1)} M${hx},${hy} L${sx.toFixed(2)},${sy.toFixed(2)} ${arm(-s)} ${arm(s)}`);
    race.style.setProperty("--crawl", (1 - 0.14 * amp * Math.abs(s)).toFixed(3));   // the snail bunches up and stretches
    race.sprite?.(ph, amp);                            // his 8-bit self keeps step
    race.querySelector(".head").setAttribute("cx", (sx + Math.sin(lean * rad) * 3).toFixed(2));
    race.querySelector(".head").setAttribute("cy", (sy - 4.2).toFixed(2));
  };

  // Yanked backwards by the waist: k goes from standing (0) to folded in half
  // around the hook (1), head, arms and legs all thrown out in front of him.
  const fold = (k, t) => {
    const w = (n) => Math.sin(t / 26 + n) * 2 * k;     // flapping
    const at = (x0, y0, x1, y1) => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k].map((v) => v.toFixed(2)).join();
    const hip = at(0, -9, 1, -10.5), neck = at(0, -17, 8, -17.5);
    body.setAttribute("d", [
      `M${hip} Q${at(0, -13, 2, -16.5)} ${neck}`,
      `M${neck} L${at(1.5, -13.5, 12, -14 + w(0))} L${at(2, -10, 16.5, -14.5 + w(.8))}`,
      `M${neck} L${at(-1.5, -13.5, 12.5, -18 + w(2))} L${at(-2, -10, 17, -19.5 + w(2.8))}`,
      `M${hip} L${at(1.3, -4.5, 8, -8 + w(1) / 2)} L${at(2.5, 0, 15, -7 + w(1.6))}`,
      `M${hip} L${at(-1.3, -4.5, 7.5, -5.5 + w(3) / 2)} L${at(-2.5, 0, 13.5, -2 + w(3.6))}`,
    ].join(" "));
    const [hx, hy] = at(0, -21.2, 11.5, -21.5 + w(5) / 2).split(",");
    race.sprite?.(t / 40, -1);
    race.querySelector(".head").setAttribute("cx", hx);
    race.querySelector(".head").setAttribute("cy", hy);
  };
  race.pose = pose;                                    // the quiet-mode swap borrows these
  race.fold = fold;
  let lastY = scrollY, dir = 1, phase = 0, amp = 0, target = 0, idle, raf = 0, lastPct = -1;
  const STRIDE = 70;                                   // px of scroll per stride
  const frame = () => {
    raf = 0;
    amp += (target - amp) * 0.18;
    if (Math.abs(target - amp) < 0.01) amp = target;
    pose(phase, amp);
    if (amp !== target) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const update = (moving) => {
    const max = document.documentElement.scrollHeight - innerHeight - 76;   // finish just before the very bottom
    const pct = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    const w = race.clientWidth;
    const x = Math.min(w - 24, Math.max(8, pct * w));
    pos.style.transform = `translateX(${x}px)`;
    race.style.setProperty("--p", (x / w).toFixed(4));
    if (pct !== lastPct) ticks.forEach((t, i) => t.classList.toggle("passed", pct >= (i + 1) / 5));
    lastPct = pct;
    const done = pct >= 0.995, atStart = pct <= 0.002;
    race.style.setProperty("--fill", done ? 1 : (x / w).toFixed(4));   // he stops short of the flag; the line does not
    pace.textContent = done ? "5K done" : atStart ? "On your marks" : (pct * 5).toFixed(1) + " km";
    race.classList.toggle("done", done);
    race.classList.toggle("start", atStart);
    race.classList.toggle("late", x > w - 120);
    const dy = scrollY - lastY;
    if (dy) { dir = dy > 0 ? 1 : -1; race.classList.toggle("back", dir < 0); }
    lastY = scrollY;
    if (moving && !still.matches) {
      phase += Math.abs(dy) / STRIDE * Math.PI;
      target = 1;
      race.classList.add("moving");
      clearTimeout(idle);
      idle = setTimeout(() => { target = 0; race.classList.remove("moving"); kick(); }, 220);
      kick();
      if (amp === target) pose(phase, amp);
    }
  };
  addEventListener("scroll", () => update(true), { passive: true });
  addEventListener("resize", () => update(false));
  pose(0, 0);
  update(false);
})();

// The runner talks. Each section gets one line per visit, said once you have
// settled there (so jumping through the nav doesn't set off every line on the
// way). He also notices very fast scrolling, either way, gets
// impatient if you stop for a while, and answers when poked. Quiet mode
// replaces him with a snail who says nothing; he would rather you didn't.
(() => {
  const race = document.querySelector(".race");
  const bubble = race?.querySelector(".says");
  if (!bubble) return;
  const text = bubble.querySelector(".says-text");
  const LINES = {
    top: "oh, we're running? ok.",
    tempo: "62 million positions a second. i can barely do one 5K.",
    experience: "this is the part recruiters slow down for.",
    about: "catching my breath. read slowly.",
    finish: "new PR. please don't check the time.",
    back: "wait, we already ran this part.",
  };
  const POKES = ["i'm working here.", "do i look like a button?", "careful. shin splints.", "the projects are clickable too, you know."];
  const FAST = ["whoa. this is a 5K, not a sprint.", "coach said easy pace. this is not easy pace.", "CRAMP. CRAMP. SLOW DOWN!"];
  const WAITING = [
    "my legs are getting cold over here.",
    "take your time. i'll just be here, slowly becoming a statue.",
    "psst. the finish line is asking about you.",
    "still reading? i can wait. i guess.",
    "scroll. please. i'm begging you.",
  ];
  const NEAR = ["oh, you don't want to click that button.", "still eyeing that button, huh.", "that button does nothing. trust me.", "we were having such a nice run."];
  const HOVER = ["wait. let's talk about this.", "step away from the button.", "don't. you. dare.", "you'll regret it. the other guy is so slow."];
  const root = document.documentElement;
  let quiet = root.classList.contains("quiet");
  const works = document.querySelectorAll(".work");
  const stops = [["tether", works[0]], ["tempo", works[1]], ["patternly", works[2]],
    ...["experience", "about", "contact"].map((id) => [id, document.getElementById(id)])];

  let said = new Set();
  try { said = new Set(JSON.parse(sessionStorage.getItem("runnerSaid") || "[]")); } catch (e) {}
  const remember = (key) => {
    said.add(key);
    try { sessionStorage.setItem("runnerSaid", JSON.stringify([...said])); } catch (e) {}
  };

  // Keep the tail under the runner while the bubble stays on the page.
  let width = 0;
  const place = () => {
    const w = race.clientWidth, x = (parseFloat(race.style.getPropertyValue("--p")) || 0) * w;
    const left = Math.max(-12, Math.min(w - width + 12, x - 22));
    bubble.style.setProperty("--x", left.toFixed(1) + "px");
    bubble.style.setProperty("--tail", (x - left).toFixed(1) + "px");
  };

  // Hug the balanced lines: a wrapped bubble would otherwise stay at max width.
  const fit = () => {
    bubble.style.width = "";
    const r = document.createRange();
    r.selectNodeContents(text);
    const cs = getComputedStyle(bubble);
    const scale = bubble.getBoundingClientRect().width / bubble.offsetWidth || 1;
    const inner = Math.ceil(r.getBoundingClientRect().width / scale) + 1;
    width = inner + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2;
    bubble.style.width = width + "px";
  };

  // A new line replaces whatever is up. Only his reactions to your scrolling
  // hold on for a moment, or the next section would cut them off mid-sprint.
  const HOLD = 1500;
  let showing = false, nagging = false, holdUntil = 0, hide, settle;
  const say = (line, hold = 0) => {
    if (quiet || root.classList.contains("quiet")) return;   // he isn't back yet
    text.textContent = line;
    fit();
    place();
    bubble.classList.add("on");
    showing = true;
    holdUntil = performance.now() + hold;
    clearTimeout(hide);
    hide = setTimeout(close, 2000 + line.length * 40);
  };
  const close = () => {
    clearTimeout(hide);
    bubble.classList.remove("on");
    showing = nagging = false;
    queue(600);                                       // something may have come up meanwhile
  };

  // The line that fits where the page is now, or null if it was already said.
  const due = () => {
    let here = "top";
    stops.forEach(([key, el]) => { if (el && el.getBoundingClientRect().top < innerHeight * 0.55) here = key; });
    if (race.classList.contains("done")) here = "finish";
    return quiet || !LINES[here] || said.has(here) || (here === "top" && scrollY < 8) ? null : here;
  };
  const queue = (ms) => {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const key = due();
      if (!key) return;
      if (flying()) return queue(80);                   // passing through, not arriving
      const left = holdUntil - performance.now();
      if (left > 0) return queue(left);
      if (document.hidden || document.documentElement.classList.contains("intro") ||
          document.querySelector(".nav-links.open")) return queue(600);   // not now, try again shortly
      remember(key);
      say(LINES[key]);
    }, ms);
  };

  // Standing still: after a while he gets impatient, then keeps going through
  // his complaints until you scroll. Not at the finish; the race is over there.
  const PATIENCE = 30000, REPEAT = 12000;
  let bored, gripe = 0;
  const wait = (ms) => {
    clearTimeout(bored);
    bored = setTimeout(() => {
      if (quiet || race.classList.contains("done")) return;
      if (showing || document.hidden || document.documentElement.classList.contains("intro") ||
          document.querySelector(".nav-links.open")) return wait(3000);
      say(WAITING[gripe++ % WAITING.length]);
      nagging = true;
      wait(REPEAT);
    }, ms);
  };
  wait(PATIENCE);
  // Coming back to the tab starts the wait over.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wait(PATIENCE); });

  // Speed check: distance covered in the last 600ms, in one direction. Nav
  // links glide down quickly on their own, so they don't count as sprinting.
  const covered = () => {
    const now = performance.now();
    trail = trail.filter(([t]) => now - t < 600);
    return trail.reduce((sum, [, d]) => sum + d, 0);
  };
  const flying = () => {
    const last = trail.filter(([t]) => performance.now() - t < 200);
    return last.length > 2 && Math.abs(last.reduce((sum, [, d]) => sum + d, 0)) > 400;
  };
  let lastY = scrollY, trail = [], linkAt = -1e4, lastKey = null;
  document.addEventListener("click", (e) => { if (e.target.closest('a[href^="#"]')) linkAt = performance.now(); });
  addEventListener("glide", () => (linkAt = performance.now()));   // dropping through the paper tunnel
  let sprints = 0, sprintAt = -1e4;                   // repeats, but not more than every 8s
  const react = (key) => { if (!said.has(key)) { trail = []; remember(key); say(LINES[key], HOLD); } };
  addEventListener("scroll", () => {
    const dy = scrollY - lastY, now = performance.now();
    lastY = scrollY;
    if (dy) { wait(PATIENCE); if (nagging) close(); }
    if (trail.length && trail[0][1] * dy < 0) trail = [];
    if (dy) trail.push([now, dy]);
    if (showing) place();
    const run = covered();
    if (!quiet && trail.length > 3 && !document.documentElement.classList.contains("intro")) {   // more than one jump, so a real scroll
      if (run < -1200) react("back");
      else if (run > 1500 && now - linkAt > 2000 && now - sprintAt > 8000) {
        sprintAt = now; trail = [];
        say(FAST[sprints++ % FAST.length], HOLD);
        race.dispatchEvent(new Event("cramp"));       // goes on the visitor's race results
      }
    }
    const key = due();
    if (key !== lastKey) { lastKey = key; clearTimeout(settle); if (key) queue(showing ? 60 : 300); }
  }, { passive: true });
  addEventListener("resize", () => { if (showing) { fit(); place(); } });

  // Quiet mode, and the runner's attempts to talk you out of it.
  const btn = document.querySelector(".quiet-toggle");
  const pokeBtn = race.querySelector(".poke");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const sync = () => {
    root.classList.toggle("jailed", quiet);
    btn.setAttribute("aria-pressed", quiet);
    btn.dataset.tip = quiet ? "unmute runner" : "mute runner";
    pokeBtn.setAttribute("aria-label", quiet ? "Poke the snail" : "Poke the runner");
  };
  sync();

  // The swap, vaudeville style. Muting: a cane slides in from the nearer edge
  // of the screen, hooks the runner, winds up, and yanks so hard that he is
  // off his feet and gone, leaving speed lines and dust; then a shell
  // rolls in and the snail comes out of it, saying nothing. Unmuting: the cane
  // takes the snail and the runner jogs back on from the same side. Pressing
  // again mid-swap starts the new one cleanly.
  const runner = race.querySelector(".runner"), snail = race.querySelector(".snail");
  const house = race.querySelector(".house"), slug = race.querySelector(".slug");
  const pos = race.querySelector(".runner-pos");
  const OUT = "cubic-bezier(.23, 1, .32, 1)", PULL = "cubic-bezier(.35, .1, .75, .6)";
  let acts = [], then, legs = 0, cane;
  const act = (el, frames, opts) => { const a = el.animate(frames, { fill: "backwards", ...opts }); acts.push(a); return a; };
  // Run his legs from t0 to t1 (ms from now), then stand him still.
  const kick = (t0, t1, draw) => {
    const begin = performance.now();
    const step = (now) => {
      const t = now - begin;
      if (t > t1) { race.pose(0, 0); return; }
      if (t > t0) draw(t - t0);
      legs = requestAnimationFrame(step);
    };
    legs = requestAnimationFrame(step);
  };
  // A cane lying on its side: long shaft off screen, crook around the avatar.
  // Slides in by `catchAt`, winds up WIND ms before `pullAt`, then rips out.
  const WIND = 130, BACK = -7, UP = -8;
  const hook = (side, far, catchAt, pullAt, gone) => {
    cane = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    cane.setAttribute("class", "cane");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", root.classList.contains("arcade")
      ? `M${Math.ceil(far + 60)}-30H0V-24H-9V-9H0V-3H9`                          // same hook, drawn in blocks
      : `M${Math.ceil(far + 60)}-17.5H1.5a6.5 6.5 0 0 0 0 13h3.5`);
    cane.append(p);
    pos.append(cane);
    const at = (x, y = 0) => `scaleX(${side}) translate(${x}px, ${y}px)`;
    const mine = cane;
    act(cane, [
      { transform: at(far), easing: OUT },
      { transform: at(-5), offset: catchAt / gone },
      { transform: at(-5), offset: (pullAt - WIND) / gone, easing: OUT },
      { transform: at(BACK), offset: pullAt / gone, easing: PULL },
      { transform: at(far, UP) },
    ], { duration: gone, fill: "both" }).finished.then(() => mine.remove(), () => mine.remove());
  };
  // What the yank leaves behind: speed lines streaming after him, dust where he stood.
  const wake = (side, far, delay, time) => {
    const bit = (cls, css, frames, duration, easing = OUT) => {
      const d = document.createElement("span");
      d.className = cls;
      Object.assign(d.style, css);
      pos.append(d);
      act(d, frames, { duration, delay, easing, fill: "both" }).finished.then(() => d.remove(), () => d.remove());
    };
    [[7, .7, 26], [12, 1, 22], [19, .55, 30]].forEach(([y, k, gap]) => {
      const len = Math.min(far, 260) * k;
      bit("streak", { bottom: y + "px", width: len + "px", transformOrigin: "0 50%" }, [
        { transform: `scaleX(${side}) translate(${BACK - len - gap + 10}px, 0) translateX(${len}px) scaleX(0) translateX(${-len}px)`, opacity: .85 },
        { opacity: .85, offset: .75 },
        { transform: `scaleX(${side}) translate(${far - len - gap}px, ${UP}px) translateX(${len}px) scaleX(1) translateX(${-len}px)`, opacity: 0 },
      ], time, PULL);
    });
    [[-16, -3], [-11, -10], [-5, -14], [4, -9], [-21, -8]].forEach(([x, y]) => bit("dust", {}, [
      { transform: "scale(0)", opacity: .9 },
      { transform: `translate(${x * side * .7}px, ${y * .7}px) scale(1.2)`, opacity: .7, offset: .35 },
      { transform: `translate(${x * side}px, ${y}px) scale(.2)`, opacity: 0 },
    ], 620));
  };
  const swap = () => {
    clearTimeout(then);
    cancelAnimationFrame(legs);
    race.pose(0, 0);
    acts.forEach((a) => a.cancel());
    acts = [];
    race.classList.remove("swapping");
    const hello = () => { race.classList.remove("swapping"); say("miss me? the snail was getting cocky.", HOLD); };
    if (still.matches) return quiet ? undefined : hello();
    race.classList.add("swapping");
    const x = pos.getBoundingClientRect().left, side = x > innerWidth / 2 ? 1 : -1;
    const far = (side > 0 ? innerWidth - x : x) + 30;  // just past the edge
    const face = race.classList.contains("back") ? -1 : 1;
    if (quiet) {
      const gone = 1040, pull = 760, o = (ms) => ms / gone;
      hook(side, far, 480, pull, gone);
      const lean = (deg) => `${deg * side}deg`;
      // Caught from behind: he faces away from the pull, the crook across his
      // belly, so the waist goes first and everything else is left flying.
      const away = `scaleX(${-side})`;
      const hold = (o, x, y, deg, easing = "linear", scale = "1 1") =>
        ({ opacity: 1, scale, transform: away, transformOrigin: "50% 54%", translate: `${x * side}px ${y}px`, rotate: lean(deg), offset: o, easing });
      act(runner, [
        { ...hold(0, 0, 0, 0), transform: `scaleX(${face})` },
        { ...hold(o(380), 0, 0, 0, OUT), transform: `scaleX(${face})` },
        hold(o(460), 0, -4, 0, "ease-in"),             // oh no
        hold(o(540), 0, 0, 0),
        hold(o(pull - WIND), 0, 0, 0, OUT),
        hold(o(pull), BACK, 0, -8, PULL),
        { rotate: lean(0), scale: "1.15 1", offset: o(pull + 70) },
        hold(1, far, UP, 4, "linear", "1.3 .95"),
      ], { duration: gone });
      wake(side, far, pull, gone - pull);
      kick(pull, gone, (t) => race.fold(Math.min(1, t / 70), t));
      act(snail, [{ opacity: 0, scale: 1 }, { opacity: 1, scale: 1, offset: .02 }, { opacity: 1, scale: 1 }], { duration: 900, delay: gone + 50 });
      act(house, [
        { transform: "translate(-4px, -14px) rotate(-420deg) scale(.4)", easing: "ease-in" },
        { transform: "translate(-2px, 1.5px) rotate(-150deg) scale(1)", offset: .4, easing: "ease-out" },
        { transform: "translate(0, -4px) rotate(-60deg) scale(1)", offset: .65, easing: "ease-in" },
        { transform: "none" },
      ], { duration: 620, delay: gone + 50 });
      act(slug, [{ transform: "scale(0, .6)" }, { transform: "scale(1.16, .95)", offset: .6 }, { transform: "scale(1)" }],
        { duration: 480, delay: gone + 620, easing: OUT });
      then = setTimeout(() => race.classList.remove("swapping"), gone + 900);
      return;
    }
    holdUntil = performance.now() + 2000;              // nobody talks during the swap
    const gone = 800, pull = 530;
    hook(side, far, 300, pull, gone);
    act(slug, [{ transform: "scale(1)" }, { transform: "scale(0, .6)" }], { duration: 140, delay: 230, easing: "ease-in", fill: "both" });
    act(snail, [
      { opacity: 1, scale: 1, translate: "0 0" },
      { opacity: 1, scale: 1, translate: "0 0", offset: (pull - WIND) / gone, easing: OUT },
      { opacity: 1, scale: 1, translate: `${BACK * side}px 0`, offset: pull / gone, easing: PULL },
      { opacity: 1, scale: "1.3 .85", translate: `${far * side}px ${UP}px` },
    ], { duration: gone });
    wake(side, far, pull, gone - pull);
    const run = 800;
    act(runner, [
      { opacity: 1, scale: 1, translate: `${far * side}px 0`, transform: `scaleX(${-side})`, easing: "cubic-bezier(.3, .4, .5, 1)" },
      { opacity: 1, scale: 1, translate: "0 0", transform: `scaleX(${-side})`, offset: .86, easing: "ease-in-out" },
      { opacity: 1, scale: 1, translate: "0 0", transform: `scaleX(${face})` },
    ], { duration: run, delay: gone });
    kick(gone, gone + run * .84, (t) => race.pose(t / 52, 1));
    then = setTimeout(() => { acts.forEach((a) => a.cancel()); hello(); }, gone + run + 60);
  };
  let curtain, near = false, nearN = 0, hoverN = 0, warnedAt = -1e4, pleading;
  const plead = (line) => {
    if (quiet || root.classList.contains("intro")) return;
    warnedAt = performance.now();
    say(line);
    nagging = false;
    wait(PATIENCE);
  };
  // Only when this button is what the mouse is heading for: it has to be closer
  // than its neighbours, and the mouse has to linger instead of passing by.
  const neighbours = document.querySelectorAll(".theme-toggle, .arcade-toggle, .menu-toggle");
  const gap = (el, e) => {                              // from the pointer to the edge of a control
    const r = el.getBoundingClientRect();
    if (!r.width) return Infinity;
    return Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
  };
  let lingering = 0;
  const passBy = () => { clearTimeout(lingering); lingering = 0; };
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const d = gap(btn, e);
    if (d > 110) near = false;
    const other = e.target.closest?.("a, button");
    if (quiet || near || d > 50 || (other && other !== btn) || [...neighbours].some((n) => gap(n, e) <= d)) return passBy();
    lingering ||= setTimeout(() => {
      lingering = 0;
      near = true;
      if (performance.now() - warnedAt > 4000) plead(NEAR[nearN++ % NEAR.length]);
    }, 320);
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", passBy);
  // Right on the button: let the first line land, then beg.
  const beg = () => {
    clearTimeout(pleading);
    pleading = setTimeout(() => plead(HOVER[hoverN++ % HOVER.length]), Math.max(320, 1500 - (performance.now() - warnedAt)));
  };
  btn.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") beg(); });
  btn.addEventListener("pointerleave", () => clearTimeout(pleading));
  btn.addEventListener("focus", () => { if (btn.matches(":focus-visible")) beg(); });
  btn.addEventListener("blur", () => clearTimeout(pleading));
  btn.addEventListener("click", () => {
    clearTimeout(pleading);
    passBy();
    if (showing) close();
    quiet = !quiet;
    sync();
    try { quiet ? localStorage.setItem("quiet", "1") : localStorage.removeItem("quiet"); } catch (e) {}
    if (quiet && !still.matches) btn.animate(          // the door hits the floor
      { translate: ["0 0", "0 2.5px", "0 -1px", "0 0"] }, { duration: 260, delay: 280, easing: "ease-out" });
    // One show at a time: the door finishes, then the hook comes for whoever is up.
    clearTimeout(curtain);
    const beat = still.matches ? 0 : quiet ? 1050 : 800;
    holdUntil = performance.now() + beat + 2000;
    curtain = setTimeout(() => {
      if (root.classList.contains("quiet") === quiet) return;      // clicked back before it began
      root.classList.toggle("quiet", quiet);
      swap();
    }, beat);
    if (quiet) { clearTimeout(bored); clearTimeout(settle); return; }
    warnedAt = performance.now();
    wait(PATIENCE);
  });

  let poke = 0;
  pokeBtn.addEventListener("click", () => {
    if (root.classList.contains("quiet")) {           // the snail just tucks into his shell
      if (!still.matches) race.querySelector(".slug").animate(
        { transform: ["scale(1)", "scale(.35, .6)", "scale(.35, .6)", "scale(1)"], offset: [0, .2, .7, 1] }, { duration: 1100, easing: "ease-out" });
      return;
    }
    const line = POKES[poke++ % POKES.length];
    say(line);
    nagging = false;
    wait(PATIENCE);
    race.querySelector('[role="status"]').textContent = line;
    if (!still.matches) {
      race.querySelector(".runner").animate(
        { translate: ["0 0", "0 -6px", "0 0"] }, { duration: 320, easing: "cubic-bezier(.23, 1, .32, 1)" });
    }
  });
})();

// Tempo demo in the hero. On its own it types one rule at a time and the board
// lights every square that rule can reach. Pick a square and the board is yours:
// each pick adds (or removes) a leap, the code rewrites itself, and the link
// below opens chess with your piece in the real Tempo playground. The play
// button hands the board back. Reduced motion skips the typing, not the board.
(() => {
  const demo = document.querySelector(".demo");
  if (!demo) return;
  const board = demo.querySelector(".demo-board");
  const nameEl = demo.querySelector(".nm"), letterEl = demo.querySelector(".lt"), l2 = demo.querySelector(".l2");
  const count = demo.querySelector(".demo-count"), sub = demo.querySelector(".demo-sub");
  const hint = demo.querySelector(".demo-hint"), play = demo.querySelector(".demo-play");
  const btn = demo.querySelector(".demo-toggle");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = 7, MID = 3, HOME = play.href;

  // A leap is the same in all eight directions, so a square stands for its whole family.
  const keyOf = (c, r) => [Math.abs(c - MID), Math.abs(r - MID)].sort().join(", ");
  const cells = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const mid = r === MID && c === MID;
    const d = document.createElement(mid ? "span" : "button");
    d.className = "c" + ((r + c) % 2 ? " dk" : "");
    if (!mid) {
      d.type = "button"; d.tabIndex = -1; d.dataset.leap = keyOf(c, r);
      d.setAttribute("aria-label", `Leap ${d.dataset.leap.replace(", ", " by ")}`);
      d.setAttribute("aria-pressed", "false");
    }
    board.appendChild(d); cells.push(d);
  }
  const squares = cells.filter((el) => el.dataset.leap);
  const piece = document.createElement("span");
  piece.className = "pc"; cells[MID * N + MID].appendChild(piece);
  // The letter it goes by in the code; the styles turn N and Q into real chessmen.
  const stand = (letter) => { piece.textContent = piece.dataset.piece = letter; };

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

  const line = (kw, rest) => "  " + (kw ? `<span class="kw">${kw}</span>` : "") + rest;
  const setRule = (kw, rest) => { l2.innerHTML = line(kw, rest); };
  const light = (hit, stagger) => {
    let n = 0;
    squares.forEach((el) => {
      const i = cells.indexOf(el), c = i % N, r = (i - c) / N, on = hit(c, r, el);
      el.style.setProperty("--d", on && stagger ? Math.round(Math.hypot(c - MID, r - MID) * 70 + n * 12) + "ms" : "0ms");
      el.classList.toggle("on", on);
      el.setAttribute("aria-pressed", on);
      n += on;
    });
    count.textContent = n + " legal moves";
  };
  const show = (s, stagger) => {
    light((c, r) => s.moves.some(([dc, dr]) => dc === c - MID && dr === r - MID), stagger);
    sub.textContent = "from one line of Tempo";
  };
  const clear = () => squares.forEach((el) => { el.style.setProperty("--d", "0ms"); el.classList.remove("on"); });

  stand(scenes[0].letter);
  show(scenes[0], false);

  // ---- The visitor's piece ----
  const MAX = 3;                                        // lines of rule that fit the card
  const KNOWN = {                                       // chess-variant players named these long ago
    "0, 1": "wazir", "1, 1": "ferz", "0, 2": "dabbaba", "2, 2": "alfil", "1, 2": "knight", 
    "1, 3": "camel", "2, 3": "zebra", "3, 3": "tripper", "0, 1|1, 1": "mann", "1, 2|1, 3": "gnu", "0, 1|1, 1|1, 2": "centaur",
  };
  const MADE_UP = ["wombat", "yak", "jester", "gremlin", "ogre", "hippo", "moose", "llama", "vulture", "stoat", "unicorn",
    "emu", "toad", "duck", "fox", "auk", "imp", "meerkat"];
  let mine = null;                                      // the leaps picked so far, oldest first

  const christen = () => {
    const key = [...mine].sort().join("|");
    const name = KNOWN[key] || MADE_UP[[...key].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 7) % MADE_UP.length];
    return { name, letter: name === "knight" ? "N" : name[0].toUpperCase() };
  };

  // Standard chess with the knights swapped for the new piece, packed the way
  // the playground's own Share button does it: deflated, then URL-safe base64.
  const game = ({ name, letter }) => `# Chess with the ${name} in place of the knight. Invented on skodali31.github.io
game "${name[0].toUpperCase() + name.slice(1)} Chess"
board 8 by 8

piece ${name} ${letter} {
${mine.map((m) => `  leap (${m})`).join("\n")}
}

piece pawn P {
  step forward quiet
  step forward 2 quiet from rank 2
  step forward-diagonal capture
  promote on rank 8 to queen rook bishop ${name}
}
piece bishop B { slide diagonal }
piece rook   R { slide orthogonal }
piece queen  Q { slide all }
piece king   K { step all royal }

setup "${"rnbqkbnr".replace(/n/g, letter.toLowerCase())}/pppppppp/8/8/8/8/PPPPPPPP/${"RNBQKBNR".replace(/N/g, letter)}"

castle kingside  king e1 g1 rook h1 f1
castle queenside king e1 c1 rook a1 d1
rule en-passant

win by checkmate
draw by stalemate
draw by repetition
draw by fifty-moves
`;
  let pack = 0;
  const link = async (who) => {
    const turn = ++pack;
    play.href = HOME;
    if (!window.CompressionStream) return;
    const packed = new Response(new Blob([game(who)]).stream().pipeThrough(new CompressionStream("deflate-raw")));
    const bytes = new Uint8Array(await packed.arrayBuffer());
    if (turn !== pack) return;
    play.href = HOME + "#rules=" + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };

  const draw = () => {
    const who = mine.length ? christen() : { name: "nobody", letter: "?" };
    demo.classList.remove("typing", "swap");
    nameEl.textContent = who.name;
    letterEl.textContent = who.letter; stand(who.letter);
    l2.innerHTML = mine.length ? mine.map((m) => line("leap", ` (${m})`)).join("\n") : line("", "");
    light((c, r, el) => mine.includes(el.dataset.leap), true);
    sub.textContent = mine.length ? `from ${["one line", "2 lines", "3 lines"][mine.length - 1]} of Tempo` : "for now";
    hint.hidden = mine.length > 0;
    play.hidden = !mine.length;
    play.firstElementChild.textContent = `Play chess with your ${who.name}`;
    if (!mine.length) return;
    link(who);
    if (!still) piece.animate({ transform: ["scale(.82)", "scale(1.12)", "scale(1)"] }, { duration: 320, easing: "cubic-bezier(.23, 1, .32, 1)" });
  };

  board.addEventListener("click", (e) => {
    const el = e.target.closest("[data-leap]");
    if (!el) return;
    if (!mine) { mine = []; stop(); }                   // take over from the demo
    const m = el.dataset.leap;
    mine = mine.includes(m) ? mine.filter((k) => k !== m) : [...mine, m].slice(-MAX);
    focusOn(el, false);
    ghost(null);
    draw();
  });
  // Hovering shows where that leap would land before you commit to it.
  const ghost = (m) => squares.forEach((el) => el.classList.toggle("may", el.dataset.leap === m));
  board.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") ghost(e.target.closest("[data-leap]")?.dataset.leap); });
  board.addEventListener("pointerleave", () => ghost(null));
  // One tab stop for the whole board; arrow keys walk it.
  const focusOn = (el, move = true) => { squares.forEach((s) => (s.tabIndex = s === el ? 0 : -1)); if (move) el.focus(); };
  focusOn(cells[MID * N - 2 * N + MID + 1], false);
  board.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = cells.indexOf(document.activeElement);
    let c = i % N, r = (i - c) / N;
    do { c += step[0]; r += step[1]; } while (c === MID && r === MID);
    if (ok(c, r)) focusOn(cells[r * N + c]);
  });

  // ---- The demo that runs by itself ----
  // A sleep that only counts time while the demo is allowed to run. When the
  // visitor takes over, the run it belongs to is retired and never wakes.
  let run = 0, userPaused = false, onScreen = true;
  const arriving = document.documentElement.classList;    // hold the knight until the entry animation is over
  const running = () => !userPaused && onScreen && !document.hidden && !arriving.contains("intro") && !arriving.contains("dot-board");
  const sleep = (ms, id = run) => new Promise((done) => {
    let left = ms, last = performance.now();
    const tick = (now) => {
      if (id !== run) return;
      if (running()) left -= now - last;
      last = now; left <= 0 ? done() : requestAnimationFrame(tick);
    };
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
      letterEl.textContent = next.letter; stand(next.letter);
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

  const label = (paused) => {
    userPaused = paused;
    btn.setAttribute("aria-pressed", paused);
    btn.setAttribute("aria-label", (paused ? "Play" : "Pause") + " the Tempo demo");
  };
  const stop = () => { run++; label(true); demo.classList.add("mine"); };
  btn.addEventListener("click", () => {
    label(!userPaused);
    if (!mine) return;
    mine = null; pack++;                                // hand the board back to the demo
    demo.classList.remove("mine");
    hint.hidden = false; play.hidden = true;
    nameEl.textContent = scenes[0].name;
    letterEl.textContent = scenes[0].letter; stand(scenes[0].letter);
    setRule(...scenes[0].rule);
    show(scenes[0], true);
    if (!still) loop();
  });
  if (still) return;
  new IntersectionObserver(([e]) => (onScreen = e.isIntersecting)).observe(demo);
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
  scrollTo(0, 0);
  const name = screen.querySelector(".intro-name");
  const dot = screen.querySelector(".intro-dot");
  const iris = screen.querySelector(".intro-iris");
  const h1 = document.querySelector(".hero h1");
  // Split the words' text into letters for the cascade (the dot stays whole).
  const letters = [];
  name.querySelectorAll(".iw").forEach((w) => {
    [...w.childNodes].filter((n) => n.nodeType === 3).forEach((n) => {
      const frag = document.createDocumentFragment();
      for (const c of n.textContent) {
        const sp = document.createElement("span"); sp.className = "ic"; sp.textContent = c;
        frag.append(sp); letters.push(sp);
      }
      n.replaceWith(frag);
    });
  });
  const anims = [];
  let ended = false;
  const end = (e) => {
    if (ended) return;
    ended = true;
    const skipped = e instanceof Event;                 // in a hurry: show everything at once
    anims.forEach((a) => a.cancel());
    html.classList.add("intro-done");
    html.classList.remove("intro", "intro-open");
    ["keydown", "wheel", "touchmove"].forEach((e) => removeEventListener(e, end));
    if (skipped) window.dive?.showAll();
    skipped || window.dive ? settle() : hopAcross();
  };

  // The blue full stop is not done yet: it springs out of the name, lands as the
  // Right now dot, then bursts into the knight's moves on the board. Only those
  // two small things wait for it. On a phone they are below the fold, so it
  // hops onto the main button instead.
  const nowDot = document.querySelector(".now .dot"), knight = document.querySelector(".demo-board .pc");
  const button = document.querySelector(".hero-cta .btn-primary");
  // Part of a text node; a negative start counts from the end.
  const textRange = (node, from, to = node.length) => {
    const r = document.createRange(); r.setStart(node, from < 0 ? node.length + from : from); r.setEnd(node, to); return r;
  };
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top > 0 && r.bottom < innerHeight; };
  const boardInView = () => inView(knight.closest(".demo-board"));
  const settle = () => html.classList.remove("dot-now", "dot-board", "dot-button");
  if (window.dive) html.classList.add("dot-board");
  else if (inView(nowDot)) html.classList.add("dot-now", ...(boardInView() ? ["dot-board"] : []));
  else if (inView(button)) html.classList.add("dot-button");

  const hopAcross = async () => {
    const waits = (c) => html.classList.contains(c);
    const layer = document.createElement("div");
    layer.className = "hop"; layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
    const safety = setTimeout(() => { settle(); layer.remove(); }, 3000);
    const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 + scrollX, y: r.top + r.height / 2 + scrollY }; };
    const ball = (size) => { const b = document.createElement("i"), d = document.createElement("b"); d.style.width = d.style.height = size + "px"; b.append(d); layer.append(b); return b; };
    // A thrown ball: steady sideways, slowing on the way up and speeding on the way down.
    const hop = (b, from, to, lift, ms, s0, s1) => {
      const top = Math.min(from.y, to.y) - lift;
      const up = Math.sqrt(from.y - top), at = up / (up + Math.sqrt(to.y - top));
      b.animate({ transform: [`translateX(${from.x}px)`, `translateX(${to.x}px)`] }, { duration: ms, fill: "both" });
      return b.firstChild.animate([
        { transform: `translateY(${from.y}px) scale(${s0})`, easing: "cubic-bezier(.33, .67, .67, 1)" },
        { transform: `translateY(${top}px) scale(${s0 + (s1 - s0) * at})`, offset: at, easing: "cubic-bezier(.33, 0, .67, .33)" },
        { transform: `translateY(${to.y}px) scale(${s1})` }], { duration: ms, fill: "both" }).finished;
    };
    const pop = (el, from, ms) => el.animate({ transform: [`scale(${from})`, "scale(1)"] }, { duration: ms, easing: SPRING });

    // Where the full stop's ink sits, in whichever font the theme uses.
    const type = getComputedStyle(h1), fs = parseFloat(type.fontSize), pen = document.createElement("canvas").getContext("2d");
    pen.font = `${type.fontWeight} ${type.fontSize} ${type.fontFamily}`;
    const ink = pen.measureText("."), stop = textRange(h1.lastChild, -1).getBoundingClientRect();
    const start = {
      x: stop.left + (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2 + scrollX,
      y: stop.top + ink.fontBoundingBoxAscent - (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2 + scrollY,
    };
    const size = Math.max(12, fs * 0.17), b = ball(size);

    try {
      if (waits("dot-button")) {
        const r = button.getBoundingClientRect();
        await hop(b, start, { x: r.left + r.width / 2 + scrollX, y: r.top + scrollY }, 44, 480, 1, 1);
        html.classList.remove("dot-button");
        pop(button, 0.8, 420);
      } else if (waits("dot-now")) {
        const now = mid(nowDot);
        await hop(b, start, now, 46, 500, 1, 8 / size);
        html.classList.remove("dot-now");
        pop(nowDot, 2.2, 380);
        if (waits("dot-board")) {
          const c = mid(knight);
          await hop(b, now, c, 30, 440, 12 / size, 14 / size);
          pop(knight, 1.25, 420);
          b.remove();
          await Promise.all([...document.querySelectorAll(".demo-board .c.on")].map((sq) => {
            const to = mid(sq), m = ball(parseFloat(getComputedStyle(sq, "::after").width) || 11);
            const a = (p, s) => `translate(${p.x}px, ${p.y}px) scale(${s})`;
            m.firstChild.style.opacity = 0.85;
            m.firstChild.style.background = getComputedStyle(sq, "::after").backgroundColor;
            return m.animate({ transform: [a(c, 0.6), a(to, 1)] }, { duration: 340, easing: OUT, fill: "both" }).finished;
          }));
        }
      }
    } catch (e) { /* interrupted: fall through to the finished page */ }
    clearTimeout(safety);
    html.classList.add("dot-landed");                   // the board's own dots take over without fading in
    settle();
    document.body.offsetWidth;
    layer.remove();
    html.classList.remove("dot-landed");
  };
  screen.addEventListener("click", end);
  ["keydown", "wheel", "touchmove"].forEach((e) => addEventListener(e, end, { passive: true }));

  const OUT = "cubic-bezier(.23, 1, .32, 1)", IN_OUT = "cubic-bezier(.77, 0, .175, 1)", SPRING = "cubic-bezier(.34, 1.56, .64, 1)";
  const play = (el, frames, opts, pseudo) => {
    const a = el.animate(frames, { fill: "both", ...opts, ...(pseudo ? { pseudoElement: pseudo } : {}) });
    anims.push(a); return a;
  };
  // Text box of a run of glyphs, independent of padding and masks.
  const textRect = (from, to) => { const r = document.createRange(); r.setStartBefore(from); r.setEndAfter(to); return r.getBoundingClientRect(); };

  // With the paper tunnel (dive.js) the full stop does not open a curtain. It
  // leaps off the name, comes down on the blank page and punches through it;
  // the sheets underneath spring open one after another as it falls past them,
  // until it lands on the demo at the bottom. The name is cut out as it settles.
  const plunge = () => {
    if (ended) return;
    const { x, y, U } = window.dive.hole(), depth = window.dive.depth;
    const d = dot.getBoundingClientRect(), fs = parseFloat(getComputedStyle(name).fontSize), size = fs * 0.2;
    const from = { x: d.left + d.width / 2, y: d.bottom - fs * 0.17 };
    const layer = document.createElement("div"), side = document.createElement("i"), ball = document.createElement("b");
    layer.className = "hop plunge"; layer.setAttribute("aria-hidden", "true");
    ball.style.width = ball.style.height = size + "px";
    side.append(ball); layer.append(side); screen.append(layer);
    screen.classList.add("open");
    html.classList.add("intro-open");
    play(dot, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 }, "::after");
    const to = textRect(h1.firstChild, h1.lastChild), was = textRect(letters[0], dot), n = name.getBoundingClientRect();
    const k = parseFloat(getComputedStyle(h1).fontSize) / fs;
    name.style.transformOrigin = `${was.left - n.left}px ${was.top - n.top}px`;
    play(dot, [{ color: "transparent" }, { color: getComputedStyle(name).color }], { duration: 300, delay: 450, fill: "forwards" });
    play(name, [{ transform: "none" }, { transform: `translate(${to.left - was.left}px, ${to.top - was.top}px) scale(${(to.width / was.width).toFixed(4)}, ${k.toFixed(4)})` }],
      { duration: 820, easing: IN_OUT, fill: "forwards" });

    const LEAP = 680, top = Math.max(size * 2, Math.min(from.y, y) - innerHeight * .3);
    const up = Math.sqrt(from.y - top), at = up / (up + Math.sqrt(Math.max(1, y - top)));
    play(side, [{ transform: `translateX(${from.x}px)` }, { transform: `translateX(${x}px)` }], { duration: LEAP });
    play(ball, [
      { transform: `translateY(${from.y}px) scale(1, 1)`, easing: "cubic-bezier(.33, .67, .67, 1)" },
      { transform: `translateY(${top}px) scale(2.1, 2.1)`, offset: at, easing: "cubic-bezier(.45, 0, .85, .5)" },
      { transform: `translateY(${y}px) scale(1.5, 1.5)` }], { duration: LEAP }).finished.then(() => {
      if (ended) return;
      // Contact: the page gives, then tears.
      const FALL = 980, deepest = depth[depth.length - 1];
      document.querySelector("main").animate([{ transform: "none" }, { transform: "translateY(7px)" }, { transform: "translateY(-3px)" }, { transform: "none" }], { duration: 260, easing: "ease-out" });
      depth.slice(0, -1).forEach((z, i) => setTimeout(() => !ended && window.dive.openSheet(i), i ? 60 + FALL * .78 * Math.sqrt(z / deepest) : 0));
      setTimeout(() => {
        if (ended) return;
        window.dive.cutText();
        play(name, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 160, fill: "forwards" });
      }, 220);
      const steps = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12, z = deepest * t * t;
        return { transform: `translateY(${y}px) scale(${(1.5 / (1 + z) * (1 - .3 * t)).toFixed(3)})`, offset: t };
      });
      return play(ball, steps, { duration: FALL }).finished;
    }).then(() => !ended && setTimeout(end, 120), () => {});
  };

  const run = () => {
    if (ended) return;
    // 1. Letters rise out of their masks.
    letters.forEach((c, i) =>
      play(c, [{ transform: "translateY(115%)" }, { transform: "none" }], { duration: 800, delay: 80 + i * 45, easing: OUT }));
    // 2. The full stop drops in with a small bounce.
    play(dot, [{ transform: "translateY(-1.1em)", opacity: 0 }, { transform: "none", opacity: 1 }],
      { duration: 650, delay: 1000, easing: SPRING });
    // 3. The full stop becomes an iris; the name glides onto the headline.
    const OPEN = 1950, DUR = 1050;
    if (window.dive) return void setTimeout(plunge, OPEN - 150);
    setTimeout(() => {
      if (ended) return;
      const d = dot.getBoundingClientRect(), fs = parseFloat(getComputedStyle(name).fontSize);
      const cx = d.left + d.width / 2, cy = d.bottom - fs * 0.17, r = fs * 0.1;
      Object.assign(iris.style, { left: cx - r + "px", top: cy - r + "px", width: 2 * r + "px", height: 2 * r + "px" });
      const far = Math.max(Math.hypot(cx, cy), Math.hypot(innerWidth - cx, cy), Math.hypot(cx, innerHeight - cy), Math.hypot(innerWidth - cx, innerHeight - cy));
      screen.classList.add("open");
      html.classList.add("intro-open");
      play(dot, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease-out", fill: "forwards" }, "::after");
      // ...and a plain ink full stop takes its place as the name lands.
      play(dot, [{ color: "transparent" }, { color: getComputedStyle(name).color }],
        { duration: 400, delay: DUR - 450, easing: "ease-out", fill: "forwards" });
      play(iris, [{ transform: "scale(1)" }, { transform: `scale(${(far / r * 1.04).toFixed(1)})` }],
        { duration: DUR, easing: IN_OUT, fill: "forwards" });
      // FLIP: move and scale the intro name onto the hidden hero headline.
      const from = textRect(letters[0], dot), to = textRect(h1.firstChild, h1.lastChild);
      const n = name.getBoundingClientRect(), k = parseFloat(getComputedStyle(h1).fontSize) / fs;
      name.style.transformOrigin = `${from.left - n.left}px ${from.top - n.top}px`;
      play(name, [{ transform: "none" }, { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${(to.width / from.width).toFixed(4)}, ${k.toFixed(4)})` }],
        { duration: DUR, easing: IN_OUT, fill: "forwards" }).finished.then(end, () => {});
    }, OPEN);
  };

  // The arcade boots up instead: the name is stamped out a letter at a time over
  // INSERT COIN, a coin drops in as the full stop, and the black screen breaks
  // away from it in big blocks, the same spread that switches the theme on.
  const runArcade = () => {
    if (ended) return;
    const prompt = document.createElement("p");
    prompt.className = "intro-prompt"; prompt.textContent = "Insert coin";
    screen.append(prompt);
    letters.forEach((c, i) =>
      play(c, [{ opacity: 1, transform: "translateY(-.5em)" }, { opacity: 1, transform: "none" }],
        { duration: 130, delay: 120 + i * 70, easing: "steps(3)", fill: "forwards" }));
    const down = "steps(9)", up = "steps(4)";
    play(dot, [
      { transform: "translateY(-60vh)", visibility: "visible", easing: down }, { transform: "none", offset: .56, easing: up },
      { transform: "translateY(-.9em)", offset: .76, easing: up }, { transform: "none", visibility: "visible" }],
      { duration: 620, delay: 850, fill: "forwards" }, "::after");
    setTimeout(() => { prompt.textContent = "Ready!"; prompt.classList.add("ready"); }, 850 + 620 * .56);
    const OPEN = 1850, DUR = 900;
    setTimeout(() => {
      if (ended) return;
      const d = dot.getBoundingClientRect(), x = d.left + d.width * .35, y = d.top + d.height * .7;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const [black, rim] = pixelTiles(x, y, radius, (c, t) => c > t, (c, t) => c > t - RIM);
      [["intro-tiles", black], ["intro-tiles rim", rim]].forEach(([className, clipPath]) => {
        const tiles = document.createElement("span");
        tiles.className = className;
        screen.prepend(tiles);                          // the yellow ends up under the black
        play(tiles, { clipPath, easing: "step-end" }, { duration: DUR });
      });
      prompt.remove();
      screen.classList.add("open");
      html.classList.add("intro-open");
      window.dive?.depth.slice(0, -1).forEach((_, i) => setTimeout(() => !ended && window.dive?.openSheet(i, 700), 260 + i * 90));
      // The coin is spent and an ordinary full stop takes its place. Each word
      // hops to its own spot in the headline, which may be on two lines.
      play(dot, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 }, "::after");
      dot.style.color = "inherit";
      const text = h1.firstChild, k = parseFloat(getComputedStyle(h1).fontSize) / parseFloat(getComputedStyle(name).fontSize);
      const gap = text.data.indexOf(" ");
      const moves = [...name.querySelectorAll(".iw")].map((w, i) => {
        const from = w.getBoundingClientRect(), to = (i ? textRange(text, gap + 1) : textRange(text, 0, gap)).getBoundingClientRect();
        w.style.transformOrigin = "0 0";
        const dy = to.top + to.height / 2 - (from.top + from.height * k / 2);
        return play(w, [{ transform: "none" }, { transform: `translate(${to.left - from.left}px, ${dy}px) scale(${k})` }],
          { duration: DUR, easing: "steps(16)", fill: "forwards" }).finished;
      });
      Promise.all(moves).then(end, () => {});
    }, OPEN);
  };
  const arcade = html.classList.contains("arcade");
  const fonts = !document.fonts ? Promise.resolve()
    : arcade ? Promise.all([document.fonts.load('16px "Press Start 2P"'), document.fonts.load('16px "VT323"')]).catch(() => {})
    : document.fonts.ready;
  Promise.race([Promise.all([fonts, window.dive?.ready]), new Promise((r) => setTimeout(r, 1200))]).then(arcade ? runArcade : run);
})();

// Section titles rise in word by word, each word sliding up out of its own
// mask, once the title scrolls into view. Echoes the intro's letter cascade.
// Without JS or with reduced motion the titles are simply there.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  const titles = document.querySelectorAll(".section-title, #contact-title");
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -12% 0px" });
  titles.forEach((h) => {
    const words = h.textContent.trim().split(/\s+/);
    h.setAttribute("aria-label", h.textContent.trim());
    h.textContent = "";
    words.forEach((w, i) => {
      const outer = document.createElement("span");
      outer.className = "w"; outer.setAttribute("aria-hidden", "true");
      const inner = document.createElement("span");
      inner.className = "wi"; inner.textContent = w; inner.style.setProperty("--i", i);
      outer.append(inner);
      h.append(outer, i < words.length - 1 ? " " : "");
    });
    h.classList.add("rise");
    io.observe(h);
  });
})();

// Contact headline: once it has risen in, its letters lean a few pixels
// toward the cursor, more the closer it is. Mouse only, not with reduced
// motion; eases back to rest when the cursor leaves.
(() => {
  const h = document.getElementById("contact-title");
  if (!h || !h.classList.contains("rise")) return;
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const card = h.closest(".contact-card") || h.parentElement;
  const chars = [];
  h.querySelectorAll(".wi").forEach((wi) => {
    const t = wi.textContent; wi.textContent = "";
    for (const c of t) {
      const sp = document.createElement("span"); sp.className = "ch"; sp.textContent = c;
      wi.append(sp); chars.push({ el: sp, x: 0, y: 0, tx: 0, ty: 0, cx: 0, cy: 0 });
    }
  });
  const R = 280, MAX = 10;
  let px = 0, py = 0, active = false, raf = 0;
  const measure = () => chars.forEach((c) => {
    const r = c.el.getBoundingClientRect();
    c.cx = r.left + r.width / 2 - c.x; c.cy = r.top + r.height / 2 - c.y;   // rest centre
  });
  const tick = () => {
    raf = 0;
    let moving = false;
    chars.forEach((c) => {
      if (active) {
        const dx = px - c.cx, dy = py - c.cy, d = Math.hypot(dx, dy);
        const f = d < R ? (1 - d / R) ** 2 : 0;
        c.tx = d ? (dx / d) * MAX * f : 0; c.ty = d ? (dy / d) * MAX * f : 0;
      } else { c.tx = 0; c.ty = 0; }
      c.x += (c.tx - c.x) * 0.16; c.y += (c.ty - c.y) * 0.16;
      if (Math.abs(c.tx - c.x) > 0.05 || Math.abs(c.ty - c.y) > 0.05) moving = true;
      c.el.style.transform = `translate(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px)`;
    });
    if (moving || active) raf = requestAnimationFrame(tick);
  };
  card.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse" || !h.classList.contains("in")) return;
    h.classList.add("lean"); measure(); active = true;
    if (!raf) raf = requestAnimationFrame(tick);
  });
  card.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    px = e.clientX; py = e.clientY;
    if (!active && h.classList.contains("in")) { h.classList.add("lean"); measure(); active = true; if (!raf) raf = requestAnimationFrame(tick); }
  });
  card.addEventListener("pointerleave", () => { active = false; if (!raf) raf = requestAnimationFrame(tick); });
  addEventListener("scroll", () => { if (active) measure(); }, { passive: true });
})();

// Project headline numbers roll into place like an odometer: every digit is
// a reel of 0-9 twice over that spins down to its value, staggered left to
// right, the first time the project scrolls into view.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  const nums = document.querySelectorAll(".stat-num");
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      e.target.getBoundingClientRect();              // commit the start position
      requestAnimationFrame(() => e.target.classList.add("rolled"));
    });
  }, { rootMargin: "0px 0px -18% 0px" });
  nums.forEach((n) => {
    const text = n.textContent;
    n.setAttribute("aria-label", text);
    n.textContent = "";
    let i = 0;
    for (const c of text) {
      if (/[0-9]/.test(c)) {
        const dg = document.createElement("span"); dg.className = "dg"; dg.setAttribute("aria-hidden", "true");
        const reel = document.createElement("span"); reel.className = "reel";
        reel.style.setProperty("--i", i++); reel.style.setProperty("--t", 10 + +c);
        for (let k = 0; k < 20; k++) { const d = document.createElement("span"); d.textContent = k % 10; reel.append(d); }
        dg.append(reel); n.append(dg);
        dg.dataset.digit = c;
      } else {
        const ch = document.createElement("span"); ch.className = "ch"; ch.setAttribute("aria-hidden", "true");
        ch.textContent = c; n.append(ch);
      }
    }
    // Size each slot to its final digit so the settled number keeps the
    // font's own spacing (the digits in this face are not all one width).
    const size = () => {
      const probe = document.createElement("span"); probe.className = "ch"; n.append(probe);
      const fs = parseFloat(getComputedStyle(n).fontSize);
      n.querySelectorAll(".dg").forEach((dg) => {
        probe.textContent = dg.dataset.digit;
        dg.style.width = (probe.getBoundingClientRect().width / fs).toFixed(4) + "em";
      });
      probe.remove();
    };
    size();
    if (document.fonts) document.fonts.ready.then(size);
    addEventListener("restyle", size);               // another theme, another typeface
    io.observe(n);
  });
})();

// Race results. The clock starts on the first scroll and stops when the runner
// reaches the finish; the bib below the contact card then fills in with how the
// visitor actually scrolled, and the runner gives his opinion. The bib can be
// saved as an image. Everything stays in this page; nothing is sent anywhere.
(() => {
  const box = document.querySelector(".results"), race = document.querySelector(".race");
  if (!box || !race) return;
  const bib = box.querySelector(".bib"), verdict = box.querySelector(".verdict"), tools = box.querySelector(".results-do");
  const no = box.querySelector(".bib-no"), cell = (k) => box.querySelector(`[data-k="${k}"]`);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  const WAITING = verdict.textContent, BLANK = { time: "–:––", speed: "–", cramps: "–", pokes: "–" };
  const RECORD = 12 * 60 + 35;                          // men's 5000 m world record, 12:35

  let number;
  try { number = localStorage.getItem("bib"); } catch (e) {}
  if (!/^\d{4}$/.test(number || "")) {
    number = String(1000 + Math.floor(Math.random() * 9000));
    try { localStorage.setItem("bib", number); } catch (e) {}
  }
  no.textContent = number;

  let run;                                              // this attempt
  const reset = () => { run = { on: false, over: false, secs: 0, last: 0, from: 1, top: 0, cramps: 0, pokes: 0, exp: 0, cut: false }; };
  reset();
  const exp = document.getElementById("experience");
  const length = () => Math.max(1, root.scrollHeight - innerHeight - 76);

  // Only time spent with the page in view counts.
  const tick = (now = performance.now()) => {
    if (run.on && !run.over && !document.hidden) {
      const dt = Math.min(2, (now - run.last) / 1000), b = exp.getBoundingClientRect();
      run.secs += dt;
      if (b.top < innerHeight * .6 && b.bottom > innerHeight * .4) run.exp += dt;
    }
    run.last = now;
  };
  setInterval(tick, 250);

  let trail = [], linkAt = -1e4;
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    linkAt = performance.now();
    if (a.hash === "#contact" && run.secs < 15) run.cut = true;
  });
  race.addEventListener("cramp", () => { if (!run.over) run.cramps++; });
  race.querySelector(".poke").addEventListener("click", () => { if (!run.over && !root.classList.contains("quiet")) run.pokes++; });

  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const opinion = () => {
    const s = run.secs, under = Math.floor((RECORD - s) / 60);
    if (root.classList.contains("quiet")) return "The snail also finished. He has no comment.";
    if (run.cut) return "“you took the shortcut. the course marshals saw that.”";
    if (run.from > .5) return "“you started halfway through. that's called cheating.”";
    if (s < 12) return "“that wasn't running. that was falling down the stairs.”";
    if (run.cramps > 2) return `“you gave me ${run.cramps} cramps. i'm telling coach.”`;
    if (run.pokes > 4) return `“you poked me ${run.pokes} times. i counted.”`;
    if (run.exp < 2) return "“good time, but you flew right past Experience. that was the scenic part.”";
    if (under >= 1) return `“that beats the 5K world record by ${under} minute${under > 1 ? "s" : ""}. nobody's going to believe us.”`;
    return "“not a world record, but you read the whole thing. respect.”";
  };

  // Count each number up to its value.
  const roll = (el, to, show, wait) => {
    if (still.matches) { el.textContent = show(to); return; }
    const t0 = performance.now() + wait, mine = run;
    const step = (now) => {
      if (mine !== run) return;
      const t = Math.min(1, Math.max(0, (now - t0) / 700));
      if (t > 0) el.textContent = show(to * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(step); else el.textContent = show(to);
    };
    requestAnimationFrame(step);
  };
  const whole = (n) => Math.round(n).toLocaleString("en-US");
  // Use the same stride and pixel frames as the header, independently of scrolling.
  const actor = document.querySelector(".finisher");
  const ribbon = document.querySelectorAll(".arch i");
  actor.append(race.querySelector(".snail").cloneNode(true));
  const athlete = actor.querySelector(".athlete");
  const limbs = athlete.querySelectorAll(".limb");
  function stride(phase, power) {
    race.sprite(phase, power, actor.frames);
    const step = Math.sin(phase) * power;
    actor.style.setProperty("--crawl", 1 - .18 * Math.abs(step));
    athlete.style.translate = "0 " + (-4 * Math.abs(step)) + "%";
    // Opposite arms and legs swing together, then both hands rise in celebration.
    limbs.forEach(limb => {
      const side = Number(limb.dataset.side);
      const leg = limb.classList.contains("leg");
      const swing = side * step;
      const angle = leg
        ? -35 * swing - 16 * power + side * 14 * (1 - power)
        : 48 * swing + 24 * power + side * 127 * (1 - power);
      limb.setAttribute("transform", "rotate(" + angle + (leg ? " 32 54)" : " 35 27)"));
      const bend = leg ? power * (38 - 25 * swing) : -85 * power + side * 17 * (1-power);
      limb.lastElementChild.setAttribute("transform", "rotate(" + bend + (leg ? " 32 74)" : " 35 42)"));
    });
  }
  let frame;
  function crossLine() {
    const start = performance.now();
    const snail = root.classList.contains("quiet");
    const duration = snail ? 3600 : 1550;
    const gate = parseFloat(getComputedStyle(actor).getPropertyValue("--gate"));
    const draw = now => {
      const t = still.matches ? 1 : Math.min(1, Math.max(0, (now - start) / duration));

      const x = gate - 57 + 68 * t;
      actor.style.opacity = Math.min(1, t * 14);
      actor.style.transform = 'translateX(' + x + '%)';
      stride((now - start) / (snail ? 170 : 65), Math.min(1, (1-t)*10));
      const split = Math.max(0, Math.min(1, (x - gate) / 5));
      ribbon.forEach((el, i) => {
        el.style.transform = 'rotate(' + (i ? -1 : 1) * split * 68 + 'deg)';
        el.style.opacity = 1 - split * .85;
      });
      if (split && !box.classList.contains("crossed")) box.classList.add("crossed");
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    race.classList.add("arrived");
    actor.hidden = false;
    draw(start);
  }
  actor.hidden = true;
  const finish = () => {
    tick();
    run.over = true;
    roll(cell("time"), run.secs, clock, 0);
    roll(cell("speed"), run.top, (n) => whole(n) + " km/h", 120);
    roll(cell("cramps"), run.cramps, whole, 240);
    roll(cell("pokes"), run.pokes, whole, 360);
    verdict.textContent = opinion();
    box.classList.add("posted");
    crossLine();
    tools.inert = false;
  };

  let lastY = scrollY;
  addEventListener("scroll", () => {
    const now = performance.now(), y = scrollY, dy = y - lastY;
    lastY = y;
    if (run.over || !dy || root.classList.contains("intro")) return;
    const at = Math.min(1, y / length());
    const jump = Math.abs(dy) > innerHeight;            // a reload restoring its place, not a sprint
    if (!run.on) { run.on = true; run.last = now; run.from = jump ? at : Math.max(0, (y - dy) / length()); }
    run.from = Math.min(run.from, at);
    // Top speed over half a second, with the page as a 5 km course.
    trail = trail.filter(([t]) => now - t < 500);
    if (!jump) trail.push([now, dy]);
    if (trail.length > 3 && now - linkAt > 2000) {
      const px = Math.abs(trail.reduce((sum, [, d]) => sum + d, 0));
      run.top = Math.max(run.top, px / length() * 5 / .5 * 3600);
    }
    if (race.classList.contains("done")) finish();
  }, { passive: true });

  box.querySelector(".rerun").addEventListener("click", () => {
    scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" });
    const home = () => {                                // back on the start line first
      if (scrollY > 4) return requestAnimationFrame(home);
      reset(); trail = [];
      cancelAnimationFrame(frame);
      actor.hidden = true;
      race.classList.remove("arrived");
      ribbon.forEach(el => el.removeAttribute("style"));
      box.classList.remove("posted", "crossed");
      tools.inert = true;
      verdict.textContent = WAITING;
      Object.entries(BLANK).forEach(([k, v]) => (cell(k).textContent = v));
      document.querySelector(".brand, header a")?.focus({ preventScroll: true });
    };
    home();
  });

  // The same bib, drawn on a canvas in the current theme's colours.
  const paint = async () => {
    await document.fonts?.ready;
    const css = getComputedStyle(root), v = (n) => css.getPropertyValue(n).trim();
    const c = document.createElement("canvas"), g = c.getContext("2d"), W = c.width = 1200, H = c.height = 1000;
    // The arcade faces are wider, have one weight, and go with square corners.
    const arcade = root.classList.contains("arcade"), R = arcade ? 0 : 1;
    const top = v(arcade ? "--red" : "--accent"), score = v(arcade ? "--mint" : "--text"), stat = v(arcade ? "--accent" : "--text");
    const font = (kind, px, normal = 600) => arcade
      ? `400 ${Math.round(px * (kind === "--serif" ? .62 : 1.3))}px ${v(kind)}` : `${normal} ${px}px ${v(kind)}`;
    g.fillStyle = v("--bg"); g.fillRect(0, 0, W, H);
    g.save();
    if (arcade) { g.fillStyle = top; g.fillRect(90, 70, 1020, 800); g.fillRect(80, 80, 1040, 780); }
    else { g.shadowColor = "rgba(40, 30, 20, .22)"; g.shadowBlur = 50; g.shadowOffsetY = 22; }
    g.fillStyle = v(arcade ? "--screen" : "--surface"); g.beginPath(); g.roundRect(90, 80, 1020, 780, 40 * R); g.fill();
    g.restore();
    g.save(); g.beginPath(); g.roundRect(90, 80, 1020, 780, 40 * R); g.clip();
    g.fillStyle = top; g.fillRect(90, 80, 1020, 130); g.restore();
    g.fillStyle = v("--bg");
    [[130, 120], [1070, 120], [130, 820], [1070, 820]].forEach(([x, y]) => { g.beginPath(); g.roundRect(x - 12, y - 12, 24, 24, 12 * R); g.fill(); });
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    g.fillStyle = v("--on-accent"); g.font = font("--serif", 52); g.fillText("The Sai Kodali 5K", W / 2, 163);
    g.fillStyle = score; g.font = font("--serif", 250); g.fillText(number, W / 2, 480);
    [["Finish", "time"], ["Top speed", "speed"], ["Cramps", "cramps"], ["Pokes", "pokes"]].forEach(([name, k], i) => {
      const x = [245, 535, 800, 985][i];
      g.fillStyle = v("--muted"); g.font = font("--sans", 28, 500); g.fillText(name, x, 600);
      g.fillStyle = stat; g.font = font("--serif", arcade ? 40 : 50); g.fillText(cell(k).textContent, x, 662);
    });
    g.fillStyle = v("--muted"); let size = 36;
    do g.font = arcade ? font("--sans", size--) : `italic 500 ${size--}px ${v("--serif")}`; while (g.measureText(verdict.textContent).width > 880);
    g.fillText(verdict.textContent, W / 2, 780);
    g.save(); g.translate(arcade ? 985 : 955, arcade ? 268 : 290); g.rotate(-.2); g.globalAlpha = .9;
    g.strokeStyle = g.fillStyle = v("--accent"); g.lineWidth = 7; g.font = font(arcade ? "--serif" : "--sans", 36);
    g.beginPath(); g.roundRect(-115, -35, 230, 70, 12 * R); g.stroke(); g.fillText("FINISHER", 0, 13); g.restore();
    g.fillStyle = v("--muted"); g.font = font("--sans", 28, 500); g.fillText("skodali31.github.io", W / 2, 940);
    return new Promise((done) => c.toBlob(done, "image/png"));
  };
  const save = box.querySelector(".save-bib");
  save.addEventListener("click", async () => {
    const file = new File([await paint()], "sai-kodali-5k-bib.png", { type: "image/png" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) {}                 // closed the share sheet
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    save.textContent = "Saved";
    setTimeout(() => (save.textContent = "Save your bib"), 2000);
  });
})();

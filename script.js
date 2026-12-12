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

// Knight's tour in the hero. Finds a tour with Warnsdorff's rule, draws the
// dot board, then plays one synced WAAPI timeline: the knight hops square to
// square, each L-shaped leg and visited square fades in as it lands, and the
// whole thing fades out and starts over. Paused while off screen or by the
// button; reduced motion shows the finished path without movement.
(() => {
  const tour = document.querySelector(".tour");
  if (!tour || !matchMedia("(min-width: 900px)").matches) return;
  const svg = tour.querySelector(".tour-board");
  const knight = tour.querySelector(".tour-knight");
  const btn = document.querySelector(".tour-toggle");
  tour.closest(".hero-side").classList.add("tour-on");
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); svg.appendChild(e); return e; };

  // Warnsdorff: always move to the square with the fewest onward moves
  const moves = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const inside = (c, r) => c >= 0 && c < 8 && r >= 0 && r < 8;
  const seen = new Set();
  const key = (c, r) => c * 8 + r;
  const next = (c, r) => moves.map(([dc, dr]) => [c + dc, r + dr]).filter(([a, b]) => inside(a, b) && !seen.has(key(a, b)));
  let pos = [1, 7];                     // start on b1, like a real knight
  const path = [pos];
  seen.add(key(...pos));
  const HOPS = 18;
  for (let i = 0; i < HOPS; i++) {
    const opts = next(...pos);
    if (!opts.length) break;
    opts.sort((a, b) => next(...a).length - next(...b).length);
    pos = opts[0];
    seen.add(key(...pos));
    path.push(pos);
  }

  for (let c = 0; c < 8; c++) for (let r = 0; r < 8; r++) el("circle", { class: "sq", cx: c + .5, cy: r + .5, r: .07 });
  const legs = [], marks = [];
  for (let i = 1; i < path.length; i++) {
    const [c0, r0] = path[i - 1], [c1, r1] = path[i];
    // L shape: long arm first, then the short one
    const corner = Math.abs(c1 - c0) === 2 ? [c1, r0] : [c0, r1];
    legs.push(el("polyline", { class: "leg", points: `${c0 + .5},${r0 + .5} ${corner[0] + .5},${corner[1] + .5} ${c1 + .5},${r1 + .5}` }));
  }
  path.forEach(([c, r]) => marks.push(el("circle", { class: "seen", cx: c + .5, cy: r + .5, r: .13 })));

  const TAIL_STATIC = 4;
  const at = ([c, r]) => `translate(${c * 100}%, ${r * 100}%)`;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    knight.style.transform = at(path[path.length - 1]);
    legs.slice(-TAIL_STATIC).forEach((l) => (l.style.opacity = .6));
    marks.forEach((m) => (m.style.opacity = .16));
    return;
  }

  // One timeline, in ms: lead-in, then per hop a rest and a move, then a hold and fade
  const IN = 600, REST = 420, MOVE = 480, HOLD = 1600, OUT = 700;
  const hops = path.length - 1;
  const T = IN + hops * (REST + MOVE) + HOLD + OUT;
  const o = (ms) => ms / T;
  const land = (i) => IN + i * (REST + MOVE);           // when the knight sits on square i
  const fadeEnd = o(T - OUT), endO = 1;
  const anims = [];

  const kf = [{ transform: at(path[0]), offset: 0 }];
  for (let i = 0; i < hops; i++) {
    kf.push({ transform: at(path[i]), offset: o(land(i) + REST), easing: "cubic-bezier(.77, 0, .175, 1)" });
    kf.push({ transform: at(path[i + 1]), offset: o(land(i + 1)) });
  }
  kf.push({ transform: at(path[hops]), offset: 1 });
  anims.push(knight.animate(kf, { duration: T, iterations: Infinity }));
  anims.push(knight.animate([
    { opacity: 0, transform: "scale(.6)", offset: 0 },
    { opacity: 1, transform: "scale(1)", offset: o(IN), easing: "cubic-bezier(.23, 1, .32, 1)" },
    { opacity: 1, transform: "scale(1)", offset: fadeEnd },
    { opacity: 0, transform: "scale(1)", offset: endO },
  ], { duration: T, iterations: Infinity, composite: "add" }));

  // Each leg and square brightens as the knight lands, then settles: legs
  // vanish after TAIL hops (a short comet tail), squares stay faintly marked.
  const TAIL = 4;
  const glow = (node, start, end, peak, rest) => {
    const fadeAt = Math.min(end + TAIL * (REST + MOVE), T - OUT);
    anims.push(node.animate([
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: o(start) },
      { opacity: peak, offset: o(end), easing: "cubic-bezier(.23, 1, .32, 1)" },
      { opacity: peak, offset: o(Math.max(end, fadeAt - 500)) },
      { opacity: rest, offset: o(fadeAt) },
      { opacity: rest, offset: o(T - OUT) },
      { opacity: 0, offset: 1 },
    ], { duration: T, iterations: Infinity }));
  };
  marks.forEach((m, i) => glow(m, Math.max(0, land(i) - 60), land(i) + 160, .5, .16));
  legs.forEach((l, i) => glow(l, land(i) + REST, land(i + 1), .7, 0));

  let userPaused = false, onScreen = true;
  const sync = () => anims.forEach((a) => (userPaused || !onScreen || document.hidden ? a.pause() : a.play()));
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }).observe(tour);
  document.addEventListener("visibilitychange", sync);
  btn.addEventListener("click", () => {
    userPaused = !userPaused;
    btn.setAttribute("aria-pressed", userPaused);
    btn.setAttribute("aria-label", (userPaused ? "Play" : "Pause") + " the knight animation");
    sync();
  });
})();

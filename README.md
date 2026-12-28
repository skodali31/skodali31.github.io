# Portfolio site

My personal portfolio: a single static page, plain HTML, CSS and JavaScript, with no build step.

## Run it locally

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080. The live site is at https://skodali31.github.io.

## Files

- `index.html`: all of the content (intro, projects, Claude Code setup, custom skills, experience, about, contact)
- `styles.css`: the look. The colours are set at the top; change `--accent` to re-theme
- `arcade.css`: the arcade theme, the third stop of the theme button
- `script.js`: the theme button (day, night, arcade), mobile menu, nav highlighting and fade-in on scroll
- `opening.js`, `dive.js`, `light.js`, `brain.js`, `brain.css`, `sheets.js`, `sheets.css`, `climb.js`, `scenes.js`, `finish.css`: the motion, in page order: the opening, the fall into the Tempo demo, one scroll animation per section (the projects are pressed into the paper until the sun reaches them, my setup grows as a network that turns out to be a brain, my custom skills are stacked up as invented chess pieces and make their moves, a paper mountain stands up at the head of Experience, the skills tidy themselves, the lamps come on), and the town with the race bib at the foot of the page
- `tools/grow-brain.mjs`: grows the brain and saves it as `assets/brain.bin`; only needed to change its shape (`node tools/grow-brain.mjs`)

## Deploying

It's just static files, so GitHub Pages, Netlify or Cloudflare Pages all work. For GitHub Pages:
**Settings → Pages → Deploy from a branch → `main` / root**.

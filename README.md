# Portfolio site

My personal portfolio: a single static page, plain HTML, CSS and JavaScript, with no build step.

## Run it locally

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080. The live site is at https://skodali31.github.io.

## Files

- `index.html`: all of the content (intro, about, projects, experience, contact)
- `styles.css`: the look. The colours are set at the top; change `--accent` to re-theme
- `arcade.css`: the optional arcade theme, switched on by the joystick button
- `script.js`: light/dark and arcade toggles, mobile menu, nav highlighting and fade-in on scroll
- `opening.js`, `dive.js`, `light.js`, `climb.js`, `scenes.js`, `finish.css`: the motion, in page order: the opening, the fall into the Tempo demo, one scroll animation per section (the projects are pressed into the paper until the sun reaches them, a paper mountain stands up at the head of Experience, the skills tidy themselves, the lamps come on), and the finish line

## Deploying

It's just static files, so GitHub Pages, Netlify or Cloudflare Pages all work. For GitHub Pages:
**Settings → Pages → Deploy from a branch → `main` / root**.

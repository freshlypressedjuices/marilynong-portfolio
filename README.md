# Marilyn Ong — portfolio

A personal portfolio where every section is an ASCII lily. Plant a seed on the starting page, watch the garden grow, hover a lily to make it sway gently, and click it to open that section.

Plain HTML, CSS and JavaScript — no build step, so GitHub Pages serves it as-is.

## Files

| File | What it is |
|---|---|
| `index.html` | Page structure and all the written content (about, experience, projects, skills, contact) |
| `style.css` | Colours, light/dark mode, layout, the slide-in panel |
| `garden.js` | The lilies: 3D petals drawn in characters, the bud-to-bloom growth, hover sway, clicks |
| `assets/resume.pdf` | Your resume (add this) |
| `assets/recommendation.pdf` | Your recommendation letter (add this) |
| `assets/favicon.svg` | The little lily in the browser tab |

## Things to edit

- **Links:** in `index.html`, search for `EDIT ME` and replace the email, LinkedIn and GitHub placeholders.
- **Resume and letter:** upload them into `assets/` named exactly `resume.pdf` and `recommendation.pdf`.
- **Lily colours, labels or positions:** the `LILIES` list and `PALETTES` at the top of `garden.js`.
- **Hover sway:** `SWAY_AMOUNT` (how far) and `SWAY_SPEED` (how fast) near the top of `garden.js`.
- **Bloom timing:** `STEM_SECONDS` and `STAGGER` in `garden.js`; dark mode glow: `GLOW`.

## Publishing on GitHub Pages

Settings → Pages → Source: **Deploy from a branch** → Branch: `main`, folder `/ (root)` → Save.
After a minute the site is live at `https://freshlypressedjuices.github.io/marilynong-portfolio/`.

The bloom technique is inspired by [arimecoa](https://www.instagram.com/arimecoa/)'s ASCII lily bouquet.

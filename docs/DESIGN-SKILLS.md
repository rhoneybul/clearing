# Design skills

Seven design skills by Charles Liu are kept in this repository, under
`.claude/skills/charles-*/`, so every session here can use them with no
install and no network. They are a copy, not a link: taken from
[LemonFace0309/charles-skills](https://github.com/LemonFace0309/charles-skills/tree/main/skills/design)
at commit `9b79956b92d7b62f9c480ca14fec4c1edee19d6e` (30 Nov 2026), unchanged
except that their `evals/` are left out. Each folder has the MIT `LICENSE` and
a `VENDORED.md` saying where it came from; `charles-unslop` also keeps its
CC BY 4.0 credits.

They sit **under** this app's own rules. `DESIGN.md` (the house style shared
with Naz and Etapa), the approved prototype, the direction contract from
`/impeccable` and the rules in `AGENTS.md` / `CLAUDE.md` (no emoji, only
licensed photos with credits, tokens only, the kit only) win over anything a
skill suggests. A skill finds problems and proposes fixes; the fix is made in
the kit and the tokens (`src/lib/theme.ts`), never as a one-off style.

## What each one does

| Skill | What it does | Inputs it needs |
| -- | -- | -- |
| `charles-unslop` | Audits a screen for the tells of AI-made UI (generic headline, stray icons, even grey cards, decorative gradients, filler copy), deletes before restyling, then fixes spacing, colour, icons, copy, type and layout and adds one moment only this app could have. | A way to render the screen (Playwright). |
| `charles-polish` | Takes a screen that works from fine to finished: names the weakest thing, then fixes the invisible details (empty, loading and error states, hit areas, contrast, layout shift, type) and checks motion frame by frame. | Node 18+ and Chrome for its capture scripts (optional). |
| `charles-ux-animation` | Decides how the interface moves and responds, and whether people can find, choose and finish things: whether something should move at all, easing, duration, origin, springs, stagger, press states, tap targets, response time, the laws of UX. | Nothing beyond the agent. |
| `charles-color-analysis` | Measures colour (area, lightness, hue gaps, chroma, temperature, contrast) and ranks fixes in exact OKLCH and hex with before and after previews. Routes by what the visual is for: an app, a landing page, a graphic or a palette. | Python 3 with numpy and Pillow; Chrome to render a page. |
| `charles-store-screenshots` | Designs and renders App Store and Google Play screenshot sets: a two-frame hook, frames that read as one world, one signature move, real app UI at its best moment. Also critiques an existing set. | Python 3 with Playwright, Pillow, requests; Chrome. Its generated art and cutouts need OpenAI and fal keys, which we do not use (below). |
| `charles-unreasonable-craft` | Award-level design (Awwwards Site of the Day, Apple Design Award bar): explores many directions, generates assets, polishes to an extreme, verifies every frame. Runs at maximum effort, so it is slow and costly. | Time, and a clear ask. |
| `charles-print-design` | Posters and postage stamps that look printed, from real plates and photographs with live type: botanical, space age, Japanese Swiss, neo-Swiss, with foil on request. | Node 18+, Chrome, playwright-core; Python with Pillow and NumPy for some styles; fetches fonts and pictures on first use. |

## Which one to use for a change

Where this repository's agent rules (`AGENTS.md` / `CLAUDE.md`) name a skill
and say how to run it, they win over this summary.

A UI change runs in this order. Skip a step that does not apply.

1. **Direction: `/impeccable`**. `shape` for a new screen or flow,
   `critique` for one that exists. The charles skills never replace it.
2. **Build from the kit and the tokens.**
3. **`charles-unslop`, beside `/impeccable`, on every change that alters how
   a screen looks or flows** (Robert, Nov 2026): render the changed screens,
   walk its signs (`references/signs.md`), fix the ones found inside the
   house style, and list them in the PR, or say there were none. Its
   *Direction* step uses ours (`DESIGN.md`, the prototype, the contract).
   Never use its image generation in place of a real, licensed photo.
4. **`charles-color-analysis` on every change that touches colour**: a token,
   the scheme or accent, a screen's colours, a new screen, text over a photo.
   Measure with its `scripts/color.py`, give each fix in exact OKLCH and hex,
   land it as a token in the theme file (`src/lib/theme.ts`), and put the
   numbers in the PR. `DESIGN.md` keeps the house's fixed parts; the skill
   sets the measurements.
5. **`charles-ux-animation`** whenever the change adds or changes motion or
   interaction: a sheet or modal, a tab or page change, a press state, a list
   arriving, a number changing, a loader, a gesture; or when a flow feels slow
   or confusing to finish. Build it with the animation code the app already
   uses (React Native `Animated` or Reanimated, CSS, Three.js), and honour
   reduced motion as the app already does.
6. **`charles-polish`** as the last pass on every feature that changes a
   screen, before the fresh review and before the owner sees a preview:
   states, hit areas (44 pt), contrast, layout shift, type.
7. **Fresh review** (`impeccable-finish-reviewer` or `/impeccable`'s finish
   review), as before.

A copy tweak or a one-property style fix needs none of them; the pull request
says why in a line.

For particular jobs:

- **A logo or a new mark, and showpieces: `charles-unreasonable-craft`.**
  Where the agent rules say so, a logo is designed with it (breadth first past
  the obvious mark, one fresh critic's round, the owner picking). Otherwise
  only when the owner asks for a showpiece, such as a landing page that has
  to wow. Never for routine app screens: its exploration goes outside the
  house style. It runs at maximum effort, so say so before starting.
- **The landing page** is drawn as a web page, never a generated image
  (Robert, Nov 2026): `charles-unreasonable-craft`'s breadth before depth and a
  poster-like cover from the strongest photo, then unslop, colour analysis and
  `charles-polish`, as the agent rules say.
- **Store screenshots: `charles-store-screenshots`** when making or redoing
  the App Store and Google Play set, or critiquing it. Use it for the concept,
  the hook and the critique; the set is still built from real captures of the
  app with its real content, at the sizes the repository's own store
  screenshot script and `store.config.json` use. No generated art and no
  cutouts: no OpenAI or fal key is added for it.
- **Print: `charles-print-design`** is not for the app. Use it only when
  asked for a poster or stamp (a launch poster, a noticeboard print).

## Updating them

They do not update themselves, on purpose. To take a newer version, copy the
folders again from a chosen commit of the upstream repository (without
`evals/`), replacing these ones whole, update the commit here and in each
`VENDORED.md`, read the diff of each `SKILL.md`, and make the change in its
own pull request. Never edit them in place.

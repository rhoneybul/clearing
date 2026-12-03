# Clearing's logo round, 3 Dec 2026

The design log for the mark (fohm-scaffold's app-design skill, reference/logo.md; `/charles-unreasonable-craft`).
The decision page is `decision.html`, published for the owner to pick.

## The brief

Clearing is a UK financial planner for DIY investors: every pot and every year ahead on one page.
The approved prototype named its icon an arch; the ground is the app's dark canvas `#0B0F10`, the mark its accent `#1FC7B1`.
One colour, filled, even-odd, on a 512 grid; it has to hold at 29 px (Settings) and as a 32 px favicon on light and dark.

## Breadth first

- Concept: a place (a doorway, a horizon), an object (pots), growth over time (tree rings), a letter (C).
- The obvious marks for money, left out on purpose: a pound sign, a rising chart, a pie.
- The creative risk: tree rings, the years spreading out from now.

## The four concepts (`concepts/<name>-mark.svg`, path data on the 512 grid; `concepts/<name>.svg` the icon)

| Concept | Idea | Score |
| -- | -- | -- |
| Arch | A doorway with the light rising at its threshold: the way through to the years ahead | 7.5 |
| Rings | Tree rings, now at the centre, opening onto the future (the risk) | 7 |
| Horizon | A sun over a horizon cut into bands of years | 6 |
| Pots | Three pots stacked into one | 5 |

## Critique, one round

The critic was not a fresh agent: this round ran in a worker that may not start agents, so by the skill's fallback it was judged from the captures alone, as if new.
Scored against an Apple Design Award (Visuals and Graphics), solid professional work a 7.

Fixed, biggest first, then rendered again:
1. Arch: the dot inside it read as a keyhole, a padlock. It became a half sun standing on the base line between the legs.
2. Rings: two concentric Cs read as the Creative Commons mark. Now the inner ring opens wider and a dot marks now at the centre.
3. Horizon: its bands merged below 32 px; they are thicker.

Left as found: Pots reads as a menu or text-align glyph at every small size, and is out.

## Measured

- Rendered at true size, 29, 58 and 180 px and the 32 px favicon, on `#F7F5F0` and `#0B0F10` (`concepts/sizes.png`, and `sizes-2x.png` scaled without smoothing).
- Arch's bounding box sits 32 units below the grid's centre (144 to 432): centre it by its box (`BOX` in src/lib/logo.ts) when it goes in, then nudge up for the weight of the sun.
- Thinnest part of Arch: the legs at 72 of 288 wide, a quarter of the mark, so about 2.5 px at 29 px.

## Recommendation

Arch: it's the prototype's mark, the most legible after Rings at 29 px, and it survives a rename because it isn't a letter.
Once the owner picks, refine it once more for 29 px and optical balance, put it in `src/lib/logo.ts` as `MARK_PATH` on the 1024 grid, and run `npm run brand`.

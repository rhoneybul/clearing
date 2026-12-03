---
name: charles-print-design
description: "Makes posters and postage stamps that look printed, from real plates and photographs with live type: botanical plates, space age (NASA photos), Japanese Swiss (a red sun) or neo-Swiss (grotesk, grain), with foil, chrome, glass or emboss on request. Use for a botanical, space, Japanese, Swiss or brutalist poster, a stamp, a stamp set or a foil stamp. Witty brand posters are charles-create-posters."
compatibility: "Node 18+, Google Chrome and the npm package playwright-core (npm install in kit/, or run from a project that has it). python3 with Pillow and NumPy for the Japanese Swiss and space-age tools. Pictures, fonts and study references are fetched from the network on first use."
---

# Goal

One printed piece, a poster or a stamp, in ONE look, with the format and any finish decided before a picture is
chosen. The steps below only decide. Each decision names the reference that makes the piece; read those and no
others. Why: each look is one decision about picture, palette and type that took its own study, and a maker who
has read three looks averages them.

`<skill>` is this folder. `<kit>` is `<skill>/kit`, the one renderer every look and format uses
(`<kit>/README.md` lists every command and component). A look's own style files are in `<skill>/style/<look>/`.

# Steps

## 1. Is it this skill?

```
What do they want?
├── A poster for a company or product built on ONE clever picture idea, almost no type   → charles-create-posters
├── A landing page's first screen, a hero image for a site                               → charles-hero-mockups
├── A poster or stamp that looks printed: old plates or paintings, grain, small technical type, perforations
│                                                                                          → continue
└── Anything on a screen (app, dashboard, UI)                                              → not this skill: say so
```

## 2. Format

```
What object did they ask for?
├── a stamp, postage, a pair, a strip, a block, a sheet, a collectible object  → STAMP
└── anything else                                                              → POSTER
```

- **POSTER:** the look's own reference carries its poster steps. Ask for the size only if they will print it; the
  default sheet is 1214 x 2048, and 3:4 (1080 x 1440) when they name Instagram or a feed. A Japanese Swiss,
  botanical or space age poster is a cover poster as well: its sheet, how large the subject is, where headline and picture
  meet, its type sizes and what its render must show are in [references/poster.md](references/poster.md), and its
  default sheet is that page's cover, 1080 x 1440. A botanical poster also has its own compose tree and type
  table at sheet size: [references/botanical-poster.md](references/botanical-poster.md).
- **STAMP:** [references/stamp-steps.md](references/stamp-steps.md) makes the object (teeth, sets, grounds), with its
  numbers in [references/stamp.md](references/stamp.md).

## 3. Look

Match their words and their subject, top to bottom. The first row that fits wins.

| They say, or the subject is | Look | Read |
| --- | --- | --- |
| flowers, plants, fruit, fungi, insects, herbarium, garden, "botanical" | Real 16th- to 19th-century plates from open collections, cropped hard, printed as their period would have printed them, true words in the plate's own period face; a stamp, a set or a poster | [references/botanical.md](references/botanical.md) |
| space, the Moon, orbit, rockets, astronauts, NASA, "space age" | NASA's real photographs, one frame in grain on a black sheet or bone paper, one second ink taken from the subject, the record's own numbers set as its press set them; a poster (this look's stamps have not passed their rounds: for a stamp, say so and offer the poster) | [references/space-age.md](references/space-age.md) |
| Japan, a red sun, Japanese words, kanji, Kamekura, ink landscape, "Japanese Swiss" | Bone paper, black ink and one red sun behind a real monochrome photograph or ink painting, true vertical Japanese, a few checked facts; a poster, a tutorial poster in steps or a stamp pair | [references/japanese-swiss.md](references/japanese-swiss.md) |
| "Swiss", "International Style", "brutalist", "grotesk", grainy gradients, a studio or event poster, a label stamp | A real monochrome photograph or a grainy gradient, a grotesk headline stating the one fact the picture proves, small type from the record, one hot colour; a poster or a label stamp | [references/neo-swiss.md](references/neo-swiss.md) |

If they gave a reference image, read it for six signals before the table: the picture's kind (plate, painting,
photograph, none), the ground, serif or grotesk headline, how many colours besides black and paper, any Japanese
type, which ornaments (globe, crosshair, barcode, cancellation). Name the look those add up to.

```
How many rows fit?
├── One   → that look
├── Two   → say both in one line each ("botanical plate on a neo-Swiss grid") and ask which leads. Ask once.
│            The leader supplies picture and palette; take only type or ornaments from the other.
└── None
    ├── a STAMP, or they handed over finished artwork to frame or finish
    │        → no look: stamp-steps.md alone, with their artwork as the picture
    └── a POSTER → say in one line that no look here makes it, name the nearest, and ask what the piece is for
                   and what picture they imagine. Never pick silently, and never fake a look this table does
                   not list.
```

Why ask instead of blending: each look is one decision about picture, palette and type. Half of two looks is a
pastiche, and pastiche is what this skill exists to avoid.

## 4. Finish

Only when they ask: foil, holographic, gold, chrome, liquid metal, glass, frosted, prism, embossed. One finish a
piece. The recipes are in [references/finishes.md](references/finishes.md); they are written on a stamp and work
through a poster's shapes too.

## 5. Read, then make

Say in one line where the request went and why ("botanical look, as a se-tenant pair, no finish"). Then read
exactly these, and walk them in this order:

| The piece | Read | Order |
| --- | --- | --- |
| A poster in a look | the look's reference | its steps, first to last |
| A botanical poster | botanical.md, botanical-poster.md, poster.md | botanical.md's steps for the idea, the plate, its preparation and its colours; then botanical-poster.md in place of its compose step and its type table, to poster.md's numbers; then render and poster.md's checks |
| A Japanese Swiss or space age poster | the look's reference, poster.md | the look's steps for subject, picture and its preparation; then the poster's sheet, peak, presence and meeting (poster.md, with the look's poster steps deciding how); then the look's colours, type and words at poster.md's sizes; then render and poster.md's checks |
| A stamp in a look | the look's reference, stamp-steps.md, stamp.md | the look's steps for subject, picture and its preparation; then stamp-steps.md's form, issue, shape and ground; then compose (the look's tree says what to keep of the picture, stamp-steps.md places it and hangs the type); then the look's colours, type and words; then stamp-steps.md's render, finish and checks |
| A stamp with no look | stamp-steps.md, stamp.md | its steps, with their artwork as the picture |
| Any piece with a finish | finishes.md as well | its recipe overrules the look's paper, ink and colour rules for whatever takes the finish |

Pass on to those steps: the subject, the format, the finish, every word the person gave, and any reference image.

# Never

- **Never read a second look's reference "for ideas".** One look a piece; the other look's rules pull the piece
  toward an average of the two.
- **Never fake a look the table does not list** from its name alone. A look here is a studied decision about
  pictures and type; a guessed one is a costume.
- **Never copy a reference piece's words, picture or layout,** and never give a reference image to an image model.
  The kit's study set (`print.mjs refs`) is there to measure against.

# Deliver

The one line saying where the request went, then everything the look's reference (and stamp-steps.md, for a
stamp) lists under its own Deliver.

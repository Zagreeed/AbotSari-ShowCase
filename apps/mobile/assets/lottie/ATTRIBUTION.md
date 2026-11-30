# Lottie animation attribution

All five files are LottieFiles free animations published under the
[Lottie Simple License (FL 9.12.2020)](https://lottiefiles.com/page/license), which permits commercial
use and modification. Attribution is not required by the license; it is recorded here anyway.

| File                     | Original                                                                                         | Author         |
| ------------------------ | ------------------------------------------------------------------------------------------------ | -------------- |
| `booking-check.json`     | [Checked](https://lottiefiles.com/free-animation/checked-zBAXfHoRai)                             | Priya Muda     |
| `booking-confetti.json`  | [Confetti Animation 01](https://lottiefiles.com/free-animation/confetti-animation-01-L8FggVf1tQ) | Serhiy Ozhibko |
| `booking-hourglass.json` | [Clock Time](https://lottiefiles.com/free-animation/clock-time-0jZLDxBENl)                       | Not recorded   |
| `payment-clock.json`     | `Clock_loop` — supplied from the design folder, not downloaded here                              | Not recorded   |
| `warning-status.json`    | `Warning Status` — supplied from the design folder, not downloaded here                          | Bilal Arief    |

`payment-clock.json` arrived as `AbotSari-Design/Clock_loop.json` rather than from a LottieFiles
URL, so neither its page nor its author is recorded. Its `meta.g` is `LottieFiles AE 3.1.1`, which
places it in the same free library, but that is an inference — fill both cells in if you have the
source page, and confirm the licence before this ships.

The author of `clock time` could not be read from the source page: LottieFiles serves a Cloudflare
challenge to automated clients, so the file was downloaded by hand. Fill the cell in from the page
if you have it open.

## Modifications

All five are plain Lottie JSON — the first two were downloaded as `.lottie` (dotLottie) containers
and unpacked — so Metro resolves them with a normal `require()` and `metro.config.js` needs no
`assetExts` entry.

Fill and stroke colors were remapped to `src/theme/tokens.json` values so the hero matches the design
without a runtime `colorFilters` prop:

- `booking-check.json` — `#139859` → `color.action.shopper`, `#A6D3B5` → `booking.color.mint`,
  `#E2F1E4` → `color.status.success.surface`. The check stroke stays `color.text.onAction`.
- `booking-confetti.json` — `#FFE600` → `color.accent.peach`, `#FF0000` → `booking.color.urgent`,
  `#13BC2C` → `color.action.shopper`, `#4587F3` → `booking.color.mint`.

Per the license, these derivative works remain under the Lottie Simple License.

`booking-hourglass.json` uses exactly two colours, so its remap is unambiguous:

- `#021030` (frame, 3 strokes) → `color.text.onAction` `#FFFFFF`
- `#F57800` (sand, 1 stroke) → `color.accent.peach` `#FCD28A`

Unlike `booking-check.json`, this composition is a bare glyph with no halo or circle of its own, so
the hero draws those rings around it (`booking-celebration.tsx`, `MarkRings`). Against that circle's
`booking.color.scheduled` `#8D6414` the two measure 5.30:1 and 3.71:1, both above the 3:1 WCAG 2.2
threshold for a meaningful graphic.

### `payment-clock.json`

The composition is an orange dial with white hands (`Shape Layer 2`/`3`), a filled disc (`Bulet`)
and three echo rings (`Bayang 2`/`3`/`4`) that pulse outward in sequence. Because it paints its own
disc, the deadline pill draws no badge behind it — the composition _is_ the badge, which is what
mockup 1 shows.

That layering is what fixes the colour choice. The hands sit on the dial, so the dial has to be
dark enough for white to clear 3:1:

- `#FF9D3B` (dial + echo fill) → `booking.color.urgent` `#DE562A` — white hands measure **3.84:1**
  against it, above the WCAG 2.2 threshold for a meaningful graphic.
- `#F46363` (echo accent) → `color.accent.amber` `#FC9C36`.
- `#FFFFFF` (hands) → unchanged.

The echoes are the one sub-threshold element: `#FC9C36` on the pill's `#FFF0D6` warning surface is
1.88:1. They are pure decoration behind the dial and carry no part of the meaning — the dial's
shape and the `Pay within 29m 29s` text beside it do — and the whole badge is
`accessibilityElementsHidden`.

**Known calibration knob.** The composition runs frames 44–202 at 30fps — 5.3s, or ~8.8s at
`BookingLottie`'s `SPEED = 0.6`. That is deliberately slow: it has to read as ambient beside a
per-second countdown rather than compete with it. If it reads as sluggish on a device, raise the
speed for this kind alone; it loops cleanly, so there is no seam to work around.

### `booking-hourglass.json`

It was also **cropped 720x720 → 360x360**. The artwork spans only ~30% of the original frame, so at
icon size the glyph all but vanished. The crop translates rather than rescales — 180 subtracted from
x and y on the two unparented layers, `outline-shape` `[360,360] → [180,180]` and `timeline`
`[360,347.04] → [180,167.04]` — which leaves the glyph at ~59% of the frame while still clearing the
296pt circle its 193-degree rotation peak sweeps.

### `warning-status.json`

The app-wide validation notice (`src/components/ui/alert-toast.tsx`). Nine layers draw one mark:
a filled disc, a stroked ring and an exclamation, each in a white, light and dark copy that the
composition cross-fades. Its `meta.a` records the author; like `payment-clock.json` it arrived
from the design folder rather than a LottieFiles URL, so its page is not recorded — confirm the
licence before this ships.

The remap inverts the original's white-on-yellow, because white on any amber in the palette is
under the 3:1 floor for a meaningful graphic:

- `#FFB700` (disc) and `#EDAA00` (dark copies) → `color.accent.amber` `#FC9C36`
- `#FFCD4D` (light copies) → `color.accent.peach` `#FCD28A`
- `#FFFFFF` (exclamation) → `color.text.primary` `#0D1F1A`, which measures **8.10:1** on the
  amber disc — the pair DESIGN_SYSTEM.md already approves for text on amber callouts.

The disc against the notice's `color.status.warning.surface` card is 1.88:1. That boundary
carries no meaning: the exclamation inside it does, the message beside it names the problem, and
the whole mark is `accessibilityElementsHidden` with a static phosphor `WarningCircle` as its
substitute. Unlike the other four this one plays at **speed 1**: the notice dismisses itself after
`motion.toast`, so a 0.6x mark would still be drawing itself as the card disappeared.

## Compositions

| File                     | Size      | Frame rate | Frames | Duration |
| ------------------------ | --------- | ---------- | ------ | -------- |
| `booking-check.json`     | 520 x 520 | 24         | 0-63   | 2.63s    |
| `booking-confetti.json`  | 800 x 800 | 29.97      | 0-59   | 1.97s    |
| `booking-hourglass.json` | 360 x 360 | 60         | 0-60   | 1.00s    |
| `payment-clock.json`     | 1080x1080 | 30         | 44-202 | 5.27s    |
| `warning-status.json`    | 1080x1080 | 60         | 0-104  | 1.73s    |

`warning-status.json` is one-shot and holds its final frame, so it is absent from `LOOPING` and
from the confirmation-motion rules: it depicts a local validation problem, never a server result.

`booking-hourglass.json` and `payment-clock.json` are the looping compositions — `BookingLottie`
lists them in `LOOPING` and never unmounts them on finish, so a replacement for either has to loop
cleanly. Both depict a wait that is still happening; their callers unmount them when the state
moves, which is the whole justification for letting them loop at all.

**Known calibration knob.** Its `outline-shape` rotation keys are `0 → 7 (t20) → 193 (t30) → 176
(t39, held to t60)`. It settles at 176 degrees rather than 180, so the wrap back to 0 can show a
roughly 4-degree snap. Left as the artist drew it. If a seam is visible on a device, change that last
keyframe to `180` — one value, no code change.

Container aspect ratio must match the composition if `renderMode="HARDWARE"` is ever enabled.

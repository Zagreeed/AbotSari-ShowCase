---
name: AbotSari Admin Console
description: The head office's desktop console, drawn as a palengke of hung tarpaulins and tied price tags in owner orange and shopper teal.
colors:
  # Ground and desks
  cream-ground: "#FBF6EF"
  desk-white: "#FFFFFF"
  awning-shade: "#F6EEE2"
  owner-panel: "#FAF4F1"
  sand-well: "#F3EDE6"
  pressed-sand: "#F3EFE8"
  hairline: "#E8E2D8"
  soft-hairline: "#F0EBE3"
  field-edge: "#8A8F8C"
  # Ink
  street-ink: "#0D1F1A"
  weathered-ink: "#4D5756"
  # Owner orange (Primary)
  tindahan-orange: "#C64922"
  tindahan-orange-pressed: "#B23F1B"
  orange-text: "#A83B1C"
  orange-tint: "#F8E7DE"
  # Shopper teal (Secondary)
  suki-teal: "#00685A"
  teal-selected: "#E4EFEB"
  teal-selected-edge: "#A9CFC5"
  teal-wash: "#EFF6F2"
  # Barangay street map (2026-11-01). Dark: map-land #17231F, map-sea #0D2A29.
  map-land: "#F4EEE5"
  map-sea: "#C9E0DA"
  map-street-casing: "#D9CDBC"
  map-main-road: "#FFF1DE"
  # Tarps and brass (Tertiary)
  tarp-orange: "#C64922"
  tarp-teal: "#00685A"
  tarp-ink: "#13261F"
  tarp-amber: "#8D6414"
  grommet-brass: "#D9B36A"
  grommet-shine: "#F3DDA8"
  awning-peach: "#FBE0CD"
  amber-tile: "#FFF0D6"
  plain-tile: "#F0EBE3"
  # Status
  hold-wash: "#FFF0D6"
  hold-ink: "#714C14"
  hold-edge: "#F0DDB5"
  coin-amber: "#FC9C36"
  on-coin: "#5A3F0B"
  danger: "#B3261E"
  danger-wash: "#FDEBEC"
  danger-edge: "#F2C4C0"
  # Map choropleth ramp (none yet, then 4 steps)
  map-none: "#F3EDE6"
  map-none-edge: "#D9D0C4"
  map-1: "#E4EFEB"
  map-2: "#A9CFC5"
  map-3: "#2E7D6E"
  map-4: "#00574B"
  # Data series
  booking-walk-in: "#00685A"
  booking-scheduled: "#8D6414"
  booking-on-demand: "#DE562A"
  plan-sakto: "#D99A2B"
  plan-suki: "#008A73"
  plan-bossing: "#C64922"
  wallet-gcash: "#005CE6"
  wallet-gcash-tint: "#E8F0FE"
  wallet-maya: "#00704A"
  wallet-maya-tint: "#E3F5EC"
  # Resibo paper (report pages)
  resibo-paper: "#FFFDF7"
  resibo-ink: "#1F2523"
  resibo-sub: "#5B6461"
  resibo-rule: "#CFC6B8"
typography:
  tarp-title:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: "34px"
    letterSpacing: "-0.025em"
  figure:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "32px"
    fontWeight: 800
    lineHeight: "36px"
    letterSpacing: "-0.03em"
    fontFeature: "tnum"
  desk-title:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    lineHeight: "20px"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: "20px"
    fontFeature: "tnum"
  label:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    lineHeight: "18px"
  small:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "12px"
    fontWeight: 650
    lineHeight: "16px"
  nav-group:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "12px"
    fontWeight: 800
    lineHeight: "16px"
    letterSpacing: "0.06em"
rounded:
  tag: "6px"
  control: "10px"
  tile: "11px"
  desk: "14px"
  dialog: "20px"
spacing:
  hairline-gap: "2px"
  tight: "6px"
  control-x: "16px"
  desk-pad: "18px"
  gutter: "28px"
  nav-width: "248px"
  rail-width: "72px"
  topbar: "56px"
components:
  button-primary:
    backgroundColor: "{colors.tindahan-orange}"
    textColor: "{colors.desk-white}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.tindahan-orange-pressed}"
  button-secondary:
    backgroundColor: "{colors.desk-white}"
    textColor: "{colors.street-ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.pressed-sand}"
  button-small:
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-danger-outline:
    backgroundColor: "{colors.desk-white}"
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
    height: "40px"
  button-danger-filled:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.desk-white}"
    rounded: "{rounded.control}"
    height: "40px"
  button-disabled:
    backgroundColor: "{colors.sand-well}"
    textColor: "{colors.weathered-ink}"
  input:
    backgroundColor: "{colors.desk-white}"
    textColor: "{colors.street-ink}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "40px"
  desk:
    backgroundColor: "{colors.desk-white}"
    rounded: "{rounded.desk}"
    padding: "16px 18px"
  tarp-orange:
    backgroundColor: "{colors.tarp-orange}"
    textColor: "{colors.desk-white}"
    rounded: "{rounded.desk}"
    padding: "18px 24px 18px 20px"
  tarp-teal:
    backgroundColor: "{colors.tarp-teal}"
    textColor: "{colors.desk-white}"
    rounded: "{rounded.desk}"
    padding: "18px 24px 18px 20px"
  nav-item:
    textColor: "{colors.street-ink}"
    rounded: "{rounded.control}"
    height: "44px"
  nav-item-active:
    backgroundColor: "{colors.desk-white}"
    textColor: "{colors.street-ink}"
  price-tag:
    rounded: "{rounded.tag}"
    padding: "0 9px 0 15px"
    height: "24px"
  price-tag-large:
    rounded: "{rounded.tag}"
    padding: "0 12px 0 18px"
    height: "30px"
  segmented-selected:
    backgroundColor: "{colors.desk-white}"
    textColor: "{colors.suki-teal}"
    rounded: "{rounded.control}"
    height: "32px"
  icon-tile-owner:
    backgroundColor: "{colors.orange-tint}"
    textColor: "{colors.orange-text}"
    rounded: "{rounded.tile}"
    size: "36px"
  icon-tile-shopper:
    backgroundColor: "{colors.teal-selected}"
    textColor: "{colors.suki-teal}"
    rounded: "{rounded.tile}"
    size: "36px"
  sticker:
    backgroundColor: "{colors.tindahan-orange}"
    textColor: "{colors.desk-white}"
    height: "26px"
  dialog:
    backgroundColor: "{colors.desk-white}"
    rounded: "{rounded.dialog}"
    width: "560px"
  side-sheet:
    backgroundColor: "{colors.cream-ground}"
    rounded: "{rounded.dialog}"
    width: "520px"
---

<!-- Scope: the Administrator console only (redesign/admin.html, admin.js, admin-pages.js). The Store Owner canvas keeps the root DESIGN.md. Token values mirror the CSS custom properties in redesign/admin.html; that file wins on any disagreement. History and rejected rounds live in redesign/admin.notes.md. -->

# Design System: AbotSari Admin Console

## Overview

**Creative North Star: "The Palengke Head Office"**

The head office runs the network the way a sari-sari store talks to its street: through tarpaulins and price tags. Each page hangs one tarp across its head, in owner orange or shopper teal, with brass grommets at its corners. Every status is a price tag tied onto the thing it describes. Work happens on plain white desks set on a cream ground. The tarp says where you are and the one fact that matters there. The desk is where you do the work. The tag says what state something is in.

This is an Operate surface: ops staff at a desk in daylight, in long sessions, at 1280 to 1600 px, with a 1024 tablet layout. Density is high but calm. The two apps' colours carry meaning here, not decoration: orange is always the owner side and teal is always the shopper side, so a glance tells you whose data you are reading. The playfulness lives in the objects (the tarp, the grommet, the tag notch, the awning, the storefront thumbnails, the stamp) and never in the layout, which stays a strict grid of desks.

The user has rejected several looks along the way: a black, sharp, too-white bulletin; a plain-text route board; KPI-card grids; maps that lift or raise areas; dots and tags crowding the map. The system is "fun but formal, pleasing yet info-dense": warm enough to feel like the AbotSari family and exact enough to hold money and custody.

**Key Characteristics:**
- One coloured tarp per page header, coloured by actor: orange for owner pages, teal for shopper and insight pages.
- White desks with 14px corners and hairline edges on a cream ground. Flat at rest.
- Status is a notched price tag that pairs a glyph with a word. It is never colour alone.
- Phosphor icons sit on rounded-square icon tiles tinted by role. Counts go on tilted sticker discs.
- Plus Jakarta Sans throughout, 800 for lettering, with tabular figures everywhere.
- Two control heights only: 40px and 32px.
- Money lines are never summed across kinds. Data that needs backend work carries a dashed Proposed board mark, which is not product chrome.

## Colors

The two apps' palettes meet on cream: owner orange and shopper teal as equal voices, brass and amber as the hardware between them, and ink-green as the quiet anchor.

### Primary
- **Tindahan Orange** (`--act`): the owner voice. Primary buttons, owner tarps (Overview, Applications, Stores, Credit plans), owner-side series, the nav count sticker, and the store awning.
- **Orange Text** (`--act-text`): orange that passes 4.5:1 for links, "more" links, crumbs and owner figures on white. Never use Tindahan Orange itself for body-size text.
- **Orange Tint** (`--owner-tint`): owner icon-tile and avatar wash.

### Secondary
- **Suki Teal** (`--teal`, `--teal-text`): the shopper voice and the selection colour. Shopper and insight tarps (Online Shoppers, Analytics, Reports, Audit, System), the selected tab or segment text, shopper series, and the "ok" stamp.
- **Teal Selected** and **Teal Selected Edge** (`--sel`, `--sel-edge`): selected rows, the selected-segment wash, the input focus glow, and text selection.

### Tertiary
- **Tarp Ink** and **Tarp Amber** (`--tarp-i`, `--tarp-a`): tile colours for neutral and money pages in the nav (Audit and System use ink tiles; amber marks money).
- **Grommet Brass** and **Grommet Shine** (`--brass`, `--brass-hi`): only as the radial grommet dots on tarps, on the active nav item, and on shortcut-tarp hems. Never as a fill or a text colour.
- **Awning Peach** (`--awn-b`): the pale stripe of the nav awning.

### Neutral
- **Cream Ground** (`--ground`): the page canvas and side-sheet body.
- **Desk White** (`--sheet`): every working surface: desks, tables, dialogs, the top bar.
- **Awning Shade** (`--route`): the nav column.
- **Sand Well** and **Pressed Sand** (`--well`, `--pressed`): segmented-control and table-head wells, disabled fills, and the hover and press state.
- **Hairline** and **Soft Hairline** (`--hair`, `--hair2`): desk edges, then row dividers.
- **Field Edge** (`--field`): input strokes and "off" tags, at 3:1 on white.
- **Street Ink** and **Weathered Ink** (`--ink`, `--sub`): primary and secondary text.

### Status and data
- **Hold** (`--warn`, `--warn-ink`, `--warn-edge`): waiting, near full, low credits. Near full is amber, never the error red.
- **Danger** (`--bad`, `--bad-wash`, `--bad-fill`): failures, rejections, deactivation, and the danger buttons.
- **Map ramp** (`--l0a/--l0b` for "none yet" as a flat pale fill, then `--l1` to `--l4` in teal): the one choropleth ramp at every map level.
- **Booking types** (`--bt-w`, `--bt-p`, `--bt-o`): Walk-In teal, Pre-Scheduled amber, On-Demand orange, matching the apps' chips.
- **Credit plans** (`--pl-s/u/b`): Sakto amber, Suki teal, Bossing orange. Teal sits between the two warm plans so neighbours never blur. Validated in light and dark.
- **Wallets**: GCash blue and Maya green, only on wallet chips.
- **Resibo paper** (`--paper` family): only on report pages and PDF previews.

### Dark theme

Dark tokens apply on `.f[data-theme=dark]`, covering key frames, not every state. Tarps darken rather than glow; brass dims.

| Role | Light | Dark |
|---|---|---|
| ground / sheet | #FBF6EF / #FFFFFF | #0E1714 / #15211D |
| ink / sub | #0D1F1A / #4D5756 | #E9EFEC / #A9B6B1 |
| hair / well | #E8E2D8 / #F3EDE6 | #2A3A34 / #1E2C27 |
| act / act-text | #C64922 / #A83B1C | #E0663A / #F29872 |
| teal / teal-text | #00685A / #00685A | #2FA58E / #62CBB5 |
| tarp-o / tarp-t | #C64922 / #00685A | #9A3A1A / #0F5A4E |
| brass | #D9B36A | #B8955A |
| warn / warn-ink | #FFF0D6 / #714C14 | #352A12 / #E8BC63 |
| bad / bad-fill | #B3261E / #B3261E | #F28B82 / #E5484D |
| map 1 to 4 | #E4EFEB, #A9CFC5, #2E7D6E, #00574B | #3A7868, #4E9C88, #6DC2AC, #A3EAD7 |

In dark mode, text on orange fills and stickers flips to near-black (#1A0E08 or #0E1714), and legend steps 1 and 2 use dark numerals.

### Named Rules
**The Actor Colour Rule.** Orange means owner and teal means shopper, on every tarp, series, tile and avatar. Never use either to mean "good", "bad", or "work waiting".

**The Brass Is Hardware Rule.** Brass appears only as grommet dots. If it is filling an area or colouring a word, it is wrong.

**The Separate Money Rule.** Credit sales (AbotSari's revenue), stores' fee income, money passing through, and money still owed to stores are each drawn as their own series, receipt or line. They never share a total, a stacked bar, or a sum.

## Typography

**Display, body and label font:** Plus Jakarta Sans (400 to 800), with sans-serif as the fallback. It is the apps' own face.

**Character:** one geometric-humanist family doing every job. Heavy 800 weights give the tarp-lettering voice, 650 to 750 carry the working labels, and tabular figures keep every column of numbers aligned.

### Hierarchy
- **Tarp title** (800, 28/34, -0.025em, balanced wrap): the page name on its tarp. One per page.
- **Figure** (800, 32/36, -0.03em): headline numbers on shortcut tarps and hero cards. 24/28 on price-tag plan cards.
- **Desk title** (800, 15/20, -0.01em): the heading of every desk and card, often led by an icon tile.
- **Body** (500, 14/20, tabular): tables, rows, readings, and dialog copy.
- **Label** (700, 13/18): field labels, buttons (750, 14 at 40px or 13 at 32px), crumbs, and "more" links.
- **Small** (650, 12/16): meta lines, table heads (750), sticker counts (800), and tag text. 12px is the floor: nothing in the console is smaller, including leaderboard ranks, deltas and map labels.
- **Nav group** (800, 12/16, +0.06em): the group headings in the nav.

### Named Rules
**The Twelve Floor Rule.** No text below 12px, anywhere, in either theme.

**The Tabular Everywhere Rule.** `font-variant-numeric: tabular-nums` is set on the frame, so every figure lines up. Never turn it off for a "nicer" proportional number.

## Layout

- **Frame:** a two-column grid. Light themes run at a 1440px default and 1280px. The nav is a 248px column on the left. The main column has a 56px top bar, then the tarp, then desks.
- **Tablet (1024):** the nav collapses to a 72px icon rail. Labels, group headings and the user block hide, and the count sticker moves to the tile's corner. The active item drops its slide-out and grommets.
- **Page gutter:** 28px left and right. The tarp sits 18px below the top bar.
- **Desk grid:** desks sit on a 16px gap. Overview's shortcut wall is 3 by 2 at every width. Analytics tabs follow one structure: a hero row (the main chart, with the Reading card stretched to its height), then full-width rows, so nothing trails off into an empty corner. Table views span the full width.
- **Desk padding:** 16px by 18px. A desk header strip is 14px by 18px with a hairline beneath it.
- **Controls:** 40px and 32px only. Segmented controls and tabs sit in a 4px sand well with 2 to 4px between options.
- **Overlays:** dialogs are 560px wide, centred 140px from the top. Side sheets are 520px, pinned right, with a cream body between white header and footer bars.
- **Decision surfaces:** the application review is a split, with the queue on the left and documents on the right. Its decision bar is sticky and keeps Approve on the far right.

## Elevation & Depth

The system is flat at rest. Depth comes from tone (cream ground, white desk, sand well) and hairlines, not shadows. Shadows have three jobs only: the hung tarp lifts slightly off the page, things that move (a swinging tarp, the active nav item) cast a short drop, and overlays float.

### Shadow Vocabulary
- **Tarp hang** (`box-shadow: 0 12px 22px -16px rgba(13,31,26,.5)`): under every page tarp.
- **Row** (`--shadow-row: 0 1px 2px rgba(13,31,26,.05)`): the selected segment or tab chip. Removed in dark mode.
- **Active nav** (`0 1px 0 var(--hair), 0 6px 16px -10px rgba(13,31,26,.35)`): the pulled-forward nav item.
- **Swing** (`0 14px 26px -18px rgba(13,31,26,.45)`): a shortcut tarp on hover.
- **Sticker** (`0 2px 4px rgba(13,31,26,.16)`): count discs.
- **Pop** (`--shadow-pop: 0 18px 40px rgba(13,31,26,.16)`, `.55` black in dark): dialogs, sheets and popovers, over a `--scrim` of ink at 42%.

### Named Rules
**The Hung, Not Raised Rule.** Things hang and swing from their top grommets (`rotateX`, origin at the top). Nothing lifts toward the viewer in 3D, including map areas: a picked area is cut out under a veil, never raised.

## Shapes

- **Corners:** tags 6px, controls 10px, icon tiles 8 to 16px (scaling with size: 28px tile at 8px, 36px at 11px, 46px at 13px, 60px at 16px), desks and tarps 14px, dialogs and sheets 20px. Avatars and stickers are full circles or pills.
- **The tag notch:** price tags are clipped into an arrow on the left (`polygon(7px 0, 100% 0, 100% 100%, 7px 100%, 0 50%)`, 9px on large tags and 12px on plan cards), with a punched string hole in the ground colour.
- **Grommets:** 5px brass radial dots, 6px in from each corner of a tarp, and a pair on the active nav item and each shortcut-tarp hem.
- **The awning:** the nav opens on a scalloped orange and peach awning with 24px stripes, cut by a radial mask.
- **Stickers and stamps tilt:** count stickers turn -6 to -8deg, and decision stamps turn -3deg. Nothing else rotates at rest.
- **Rules:** a dashed hairline separates the destructive zone and the nav footer. Solid hairlines do everything else.

## Components

### Page tarp
The signature. A full-width field in `--tarp` (orange or teal by actor) with four brass grommets, a 52px translucent icon well holding the page's duotone icon, the tarp title, one fact line, and the page actions on the right.
- **Inside the tarp:** the primary button inverts to white with tarp-coloured text, secondary buttons are translucent white with a white edge, and segmented controls sit in a darker well with a white selected chip.
- **The fact line:** it carries one fact, such as the urgent count or the period, never a description of the page.
- **Hang tag:** an optional notched white tag hangs off the tarp's bottom-right edge for scope or "as of".

### Navigation
An awning over a column of icon tiles.
- **Item:** 44px, a 32px icon tile tinted by role (owner, shopper, ink or amber), and a 700 label.
- **Hover:** a translucent white wash, and the tile swings -7deg from its top.
- **Active:** the item becomes a white chip, shifts 3px right, gets two grommets, and its tile fills solid in its role colour with a white glyph.
- **Count:** an orange sticker disc, tilted, ringed in the nav colour. A warning count is outlined amber instead.

### Buttons
- **Shape:** 10px corners, at 40px or 32px tall, 750 weight.
- **Primary:** Tindahan Orange with white text. Hover darkens. Press moves it 1px down.
- **Secondary:** white with a hairline edge. Hover goes to Pressed Sand with a Field Edge border.
- **Teal:** suki teal with white text, used for shopper-side primaries.
- **Ghost:** underlined orange text, for low-weight actions.
- **Danger:** outlined (1.5px red edge on white) on the page, and filled only inside its confirming dialog.
- **Disabled:** sand fill with weathered text, no underline. **Busy:** a 16px spinner before the label.

### Price tags (status)
- **Style:** a 24px notched tag (30px large) with the string hole, a glyph and a word, in a wash colour with matching ink. Solid orange and solid teal variants exist for emphasis.
- **Plan tags:** credit plans are large tags with a 6px colour spine on the left, a name, a 24px price, and a dashed footer of facts. A plan that isn't offered greys to Sand Well.
- **Not a tag:** verification on Online Shoppers is plain text with an icon, not a tag.

### Desks (cards)
- **Corner style:** 14px. **Background:** Desk White. **Border:** 1px hairline. **Shadow:** none.
- **Header:** a desk title led by an icon tile, with a "more" link pushed right.
- **Tag strip:** an optional 44 by 6px colour tab hangs from the desk's top-right edge.

### Shortcut tarps (Overview)
Desks with a 7px coloured hem and two grommets. They hold an icon tile, a name, one 32px figure, a spark chart, and a "door" link naming the destination. On hover the whole tarp swings back 5deg from the top and the door slides in. The door is always visible on focus and on the active tarp.

### Icon tiles and stickers
- **Icon tiles:** rounded squares at 28, 36, 46 or 60px, in a role wash with a role glyph (owner, shopper, amber, red, neutral, ink). A solid variant holds a white glyph.
- **Stickers:** 26px pill discs, tilted, for counts: orange, teal, amber with dark ink, red, or a flat neutral.

### Inputs and fields
- **Style:** 40px, 1px Field Edge stroke, 10px corners, white fill, label above in 700 13px.
- **Focus:** a teal border plus a 3px Teal Selected Edge glow.
- **Error:** a 2px red border, with the message as text below.
- **Prefix:** a weathered 700 prefix (₱, +63) sits inside the field.

### Tables
- **Head:** 750 12px weathered text on a Sand Well band. The sorted column turns teal.
- **Rows:** 10px by 12px cells, 18px at the outer edges, divided by Soft Hairlines, with a Pressed Sand hover.
- **Density:** Compact rows are 44px, with a Compact or Comfortable toggle. Numbers align right.

### Decision stamps
Approve, confirm and resolve outcomes ink once as a stamp: an uppercase 800 word with a double-ruled border, tilted -3deg, in teal (ok), amber (hold), red (bad) or weathered (neutral). On arrival the stamp lands with a 0.5s overshoot.

### Storefront thumbnails
Illustrated store fronts built from each store's awning colour, on the owner panel. They carry state: crates in the window when the store is near full, a shutter and a Sarado sign when it isn't listed, and a low-credit battery.

### Explore map
- **One rule per level:** children are shaded on the teal ramp, the current scope is cut out under a veil with a fine ink edge, and there is one legend.
- **Barangay level is an actual map:** OpenStreetMap streets, coast, rivers and landmarks drawn as SVG in the console's palette (Map Land, Map Sea, white streets with a warm casing, main roads named along their lines), under the same veil and ink edge, with medium-resolution PSGC outlines. Streets are credited "© OpenStreetMap contributors" (ODbL) in the key row.
- **Stores are dots, at barangay level only:** one dot per store on its spot, in its status colour (teal listed, amber low on credits, orange near full, a hollow grey ring when not listed, so shape carries it too). Dots stay a fixed pixel size at any camera, and dots on the same spot fan out a few pixels. The overview shows the whole barangay; the + control and the "Zoom to the N stores" chip fly to street level, where names sit beside the dots and landmarks appear. Name and figures show in a hover or focus tooltip. Shoppers are not drawn: the API has no shopper coordinates, and the map never pins a private home.
- **Accessibility:** the map is a group in which every data area is a keyboard link, and it has a table view. A drill-down announces its new scope.

### Focus ring
A two-tone ring on every focusable element: a 3px ink outline over a 2px desk-white halo. On tarps it flips to a white outline over an ink halo. It shows on cream, on white, and on colour.

## Do's and Don'ts

### Do:
- **Do** hang exactly one tarp per page, coloured by actor (orange for owner pages, teal for shopper and insight pages), carrying one fact.
- **Do** pair every status colour with a glyph and a word on a price tag.
- **Do** use only the 40px and 32px control heights, and 12px as the smallest text.
- **Do** keep money kinds as separate series, receipts or lines with no shared total.
- **Do** keep destructive actions (Reject, Deactivate, Stop offering) outlined below a dashed rule, and fill them only inside their dialog. Reject stays disabled until it has a reason.
- **Do** mark anything the admin API can't produce yet with the dashed amber Proposed board mark, and verify against `apps/backend/routes/api.php` before drawing a state as real.
- **Do** give every motion a reduced-motion version: no flight and no growth, just a 200ms fade at most. Under `?capture` every animation is off.
- **Do** desaturate unlisted stores, deactivated accounts, hidden ratings and plans that aren't offered. Keep them in the list.

### Don't:
- **Don't** build a SaaS grid of KPI cards, a black and sharp "bulletin" (round 2, PAGASA), or a plain-text route board (round 3, Pasada). All three were rejected as bland.
- **Don't** raise, lift or 3D-extrude map areas, and don't put number-in-a-circle discs on the map.
- **Don't** draw stores above barangay level. At barangay level the store dots on the street map are the chosen marker (2026-11-01). Signboard pins, price tags on strings, storefront markers and palengke rows were all tried and replaced. Judge any marker change with 15 or more stores bunched on one street, not 4.
- **Don't** draw a shopper dot or heat layer until the API stores shopper locations, and then never at single-home precision.
- **Don't** rebuild Overview as an attention list plus a system card plus a five-figure strip (rejected in round 5). Overview is the tag rail, the 3 by 2 shortcut-tarp wall, then the map, busiest stores and system row.
- **Don't** use tarp colour to mean "work waiting". That rule was tried and replaced by the Actor Colour Rule.
- **Don't** use the error red for "near full". Near full is amber.
- **Don't** let a single key approve. Approval is Shift+A, and `r` only opens the reject dialog.
- **Don't** offer "All look right" on documents. Each document is ticked on its own.
- **Don't** bring back the awning-and-banderitas greeting sign on working pages. The awning lives only at the top of the nav.

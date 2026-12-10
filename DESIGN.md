# Design: Glousi

World: **sticker sheet**. Products are glossy die-cut stickers peeled into a bag. Bright, playful, phone-first; distinct from the team's Clove page (dark plum, serif, gold).

## Color (Committed: bubblegum carries the hero and header)
| Token | Hex | Role |
|---|---|---|
| `--chicle` | #FF4FA0 | Hero/header field, kit tiles, step numbers |
| `--algodon` | #FFE8F3 | Page ground, chips, steppers |
| `--tinta` | #2B0A3D | Text, primary buttons, bag |
| `--tinta-suave` | #6A3560 | Secondary text |
| `--lima` | #D4F53C | Price stickers, counts, selection |
| `--cereza` | #D4123A | Wholesale band only |
| `--wa` | #1C8F4C | Send-to-WhatsApp button only |
Text on chicle is always ink, never white.

## Type
- Display and prices: **Bagel Fat One** (self-hosted via @fontsource). Headlines −0.02 to −0.03em.
- Text and UI: **Nunito Variable**, 600–900 for UI labels.
- Numbers: tabular lining.

## Components
- **Sticker**: white 6px border, radius 20–22px, soft lifted shadow (`--sombra-calco`), small rotation (−2°…2°); straightens and lifts on hover, peel corner appears.
- **Price sticker**: lime pill, Bagel, rotated −2°. Sold out: outlined, muted, no rotation.
- **Nuevo**: holographic conic foil dot, top-left of the photo.
- **Add (+)**: ink circle, rotates 90° on hover, flashes green when added; the sticker flies into the bag.
- Pills everywhere (radius 99px). Hero bottom edge is a scalloped die-cut.
- Dialogs: bottom sheets on phone, centered card (product) / right drawer (order) on desktop.

## Motion
Spring ease `cubic-bezier(.34,1.56,.64,1)` for small pops; expo-out for sheets. One signature moment: sticker flight to the bag. Reduced motion disables all.

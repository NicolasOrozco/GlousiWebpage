# Design: Glousi

World: **sticker sheet**. Products are glossy die-cut stickers peeled into a bag. Bright, playful, phone-first; distinct from the team's Clove page (dark plum, serif, gold).

## Logo
`public/marca/glousi-logo.svg`: vector trace of the official script wordmark with sparkles (single path, `currentColor`). White on purple in the header; purple on light grounds. Favicon: white four-point sparkle on purple.

## Color (Committed: brand purple carries hero and header)
| Token | Hex | Role |
|---|---|---|
| `--chicle` | #AD6CE6 | Brand purple (logo background): hero/header field, kit tiles, step numbers |
| `--chicle-hondo` | #7B3FC4 | Deep purple accents, category label |
| `--algodon` | #F5EFFD | Page ground (lavender) |
| `--algodon-2` | #E8DBFB | Hover/soft fills |
| `--tinta` | #24093F | Text, primary buttons, wholesale band |
| `--tinta-suave` | #5D3F7C | Secondary text |
| `--lima` | #D4F53C | Price tags, counts, selection (complement to purple) |
| `--rosa` | #FF5FA8 | Sparkles, tape stars |
| `--wa` | #1C8F4C | Send-to-WhatsApp only |
Text on purple is ink; white only for the logo and large display.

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

## Hero styles
Chosen in the editor (`Datos de la tienda → Estilo de la portada`, `heroEstilo`); preview all with `/?opciones`.
- **foco**: one large product, background color computed from each photo (`src/lib/colores.js`).
- **vitrina**: 3D rotating ring of featured products, pauses on hover.
- **abanico**: fan of cards that shuffles every 3 s, spreads on hover.
- **columnas**: tilted endless photo columns.
- **burbujas**: products float up as glossy bubbles behind/right of the headline.
Featured products come from the `destacado` flag.

## Motion
Spring ease `cubic-bezier(.34,1.56,.64,1)` for small pops; expo-out for sheets. Signature moments: the color-shifting spotlight and the sticker flight to the bag. Reduced motion disables all.

## Owner panel (`/panel`)
Same brand as the store: logo (`Logo.astro`) and purple `#AD6CE6`.
- `--morado` #AD6CE6: sidebar, main figure card, login. Text on it is ink; only the logo and the big figure are white.
- `--morado-hondo` #8A3FD1: every data mark and primary button. One series = one color; pink only as the second part (computer vs. phone).
- Heat map: one purple ramp, light to dark. Green/red only for up/down against the same days of the previous month.
- Below 1000px the five sections are a fixed bottom bar (icon over label); the ink pill on Pedidos counts orders to confirm. From 1000px it is the purple sidebar.
- Filled bar = sold; outlined bar = to confirm or not sold. Buttons are pills with a verb; order states are small 8px-radius tags, never pills.
- Field outlines use `--borde` #9270AD (over 3:1); `--raya` is only for decorative lines.
- Counts under 20 show the difference ("2 menos"), not a percentage.
- Figures in Nunito 900; Bagel only for headings. Every chart has a hover/keyboard detail and a table or printed values.

# Glousi: retail catalog

Astro static site + Netlify Functions. Spanish UI, prices in COP. Retail orders go to WhatsApp; wholesale buyers go to the WhatsApp group.

## Run locally
```
npm install
npm run dev        # http://localhost:4321
npm run build      # outputs dist/
```
Stats calls (`/api/...`) only work on Netlify (or with `netlify dev`).

## Where things live
- Products: `src/content/productos/*.json` (one file per product). Retail price `precio`; `precioMayorista` is stored for reference and is **never rendered**.
- Store info (WhatsApp, wholesale group, minimum units): `src/data/tienda.json`. `minimoMayorista` is 12, confirmed by Glousi.
- Photos: `public/fotos/` (currently cropped from WhatsApp screenshots, so low resolution; replace with originals).
- Product editor: `/admin` (Decap CMS). Look, Spanish texts and preview live in `public/admin/` (`estilo.css`, `editor.js`, `vista.css`). Decap is pinned to 3.19.0 because the styles target its class names: review the editor when you upgrade it. Owner stats: `/panel`; `/panel?ejemplo` opens it with made-up data (works locally, no password).
- Stock: counted per product (or per option) in `/panel#inventario` and kept in Netlify Blobs (`inventario`). Marking an order as sold subtracts its units, undoing returns them. The public `/api/existencias` only lists what is sold out or has 3 units or fewer. Rules live in `src/lib/inventario.js`. Many references can be updated at once by pasting rows from Excel.
- Many options at once: in `/admin`, "Agregar varias opciones" takes one per line; `editor.js` moves them into `opciones` on save and never stores the helper field.
- Stats functions: `netlify/functions/registrar.mjs` (counts events), `estadisticas.mjs` (serves the panel) and `pedido.mjs` (order search and sold / not sold).

## Deploy on Netlify (one time)
The editor and the stats need a Git-connected site; drag-and-drop deploys won't run them.
1. Push this folder to a GitHub repo (branch `main`).
2. Netlify → Add new site → Import from GitHub → pick the repo. Build settings come from `netlify.toml`.
3. Site configuration → Environment variables → add `PANEL_CLAVE` with a password for the owner's panel. Redeploy.
4. Enable the editor: Site configuration → Identity → Enable. Set Registration to **Invite only**. Under Identity → Services, enable **Git Gateway**.
5. Identity → Invite users → Glousi's admin email. They open the invite, set a password, then edit at `https://<site>/admin`.
6. Owner panel: `https://<site>/panel` with the `PANEL_CLAVE` password.

Each save in `/admin` commits to GitHub and Netlify republishes in about 1–2 minutes. Netlify Blobs (used for stats) needs no setup.

## What the stats count
Product views (opening a product), adds to the bag, orders **sent** to WhatsApp (with their value) and clicks to the wholesale group, summed per month in Colombia time. Sent orders are not confirmed sales.

Also, per month: visits (one per browser session) with their source and device, a day/hour map, the visit → product → bag → order funnel, catalog searches (with and without results), options ordered, "Avísame cuando vuelva" clicks, and the last 600 orders (code, date, products, total, status).

### Confirmed sales
Every order gets a 5-character code that appears both in the WhatsApp message and in `/panel` → Pedidos. There the owner marks it as sold (optionally with a different final value) or not sold; `netlify/functions/pedido.mjs` saves it, protected by `PANEL_CLAVE`. Sales count on the day the order was sent. Sending the same unchanged bag twice counts once. The shared math lives in `src/lib/ventas.js`.

Orders still to confirm from the last 12 months always show in the panel, whatever month is selected. The order search (code, pasted WhatsApp message or product) loads those 12 months from `GET /api/pedido`. While a month has orders to confirm, its sales are not compared with the previous month.

Browsers where the panel key is saved only send orders, not visits or clicks, so the owner does not inflate the numbers. "Agotados y fotos" uses this month plus the previous one, whatever month is selected.

No names or phone numbers are collected. Search text is stored as typed, except searches containing long numbers, which are dropped. These extra numbers start from the deploy that includes them; older months only show the original ones.

Tag shared links to know their source, e.g. `https://<site>/?utm_source=whatsapp` (also `instagram`, `tiktok`, `facebook`, `google`).

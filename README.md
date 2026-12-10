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
- Store info (WhatsApp, wholesale group, minimum units): `src/data/tienda.json`. `minimoMayorista` is a placeholder (12) until Glousi confirms it.
- Photos: `public/fotos/` (currently cropped from WhatsApp screenshots, so low resolution; replace with originals).
- Product editor: `/admin` (Decap CMS). Owner stats: `/panel`.
- Stats functions: `netlify/functions/registrar.mjs` (counts events) and `estadisticas.mjs` (serves the panel).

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
Product views (opening a product), adds to the bag, orders **sent** to WhatsApp (with their value) and clicks to the wholesale group, summed per month in Colombia time. No personal data is stored. Sent orders are not confirmed sales.

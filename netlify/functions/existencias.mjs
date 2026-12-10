// Le dice a la tienda qué está agotado y de qué quedan pocas. Es público: no incluye el resto del inventario.
import { paraLaTienda } from "../../src/lib/inventario.js";
import { leerInventario } from "../../src/lib/inventario-servidor.js";

export default async () => {
  try {
    return Response.json(paraLaTienda(await leerInventario()), { headers: { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, s-maxage=30" } });
  } catch { return Response.json({}, { headers: { "cache-control": "no-store" } }); }
};

export const config = { path: "/api/existencias" };

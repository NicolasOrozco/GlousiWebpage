// Guarda las unidades que se cambian en el panel. Pide la clave PANEL_CLAVE.
// POST { lote, cambios: [{ k, n } | { k, suma }] }. El mismo lote enviado dos veces cuenta una sola.
import { ajustar, CLAVE_VALIDA } from "../../src/lib/inventario.js";
import { cambiarInventario } from "../../src/lib/inventario-servidor.js";

const entero = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
const valido = (c) => c && CLAVE_VALIDA.test(c.k || "") && (c.suma !== undefined ? entero(c.suma, -9999, 9999) : c.n === null || entero(c.n, 0, 9999));

export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Método no permitido." }, { status: 405 });
  const clave = process.env.PANEL_CLAVE;
  if (!clave) return Response.json({ error: "Falta configurar PANEL_CLAVE en Netlify." }, { status: 500 });
  if ((req.headers.get("x-panel-clave") || "") !== clave) return Response.json({ error: "Clave incorrecta." }, { status: 401 });
  const { lote, cambios } = (await req.json().catch(() => null)) || {};
  if (!/^[\w-]{8,40}$/.test(lote || "") || !Array.isArray(cambios) || !cambios.length || cambios.length > 300 || !cambios.every(valido)) return Response.json({ error: "Revisa las unidades." }, { status: 400 });
  try {
    const n = await cambiarInventario((inv) => {
      inv.lotes ||= [];
      if (inv.lotes.includes(lote)) return false;
      for (const c of cambios) ajustar(inv, c);
      inv.lotes = [...inv.lotes, lote].slice(-40);
    });
    return Response.json({ inventario: n }, { headers: { "cache-control": "no-store" } });
  } catch { return Response.json({ error: "Hay mucho movimiento. Intenta de nuevo." }, { status: 503 }); }
};

export const config = { path: "/api/inventario" };

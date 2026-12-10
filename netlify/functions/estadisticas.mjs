// Entrega el resumen mensual al panel. Protegido con la clave PANEL_CLAVE (variable de entorno en Netlify).
import { getStore } from "@netlify/blobs";

export default async (req) => {
  const clave = process.env.PANEL_CLAVE;
  const enviada = req.headers.get("x-panel-clave") || "";
  if (!clave) return Response.json({ error: "Falta configurar PANEL_CLAVE en Netlify." }, { status: 500 });
  if (enviada !== clave) return Response.json({ error: "Clave incorrecta." }, { status: 401 });
  const url = new URL(req.url);
  const mes = /^\d{4}-\d{2}$/.test(url.searchParams.get("mes") || "") ? url.searchParams.get("mes") : new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 7);
  const store = getStore("estadisticas");
  const datos = (await store.get("mes/" + mes, { type: "json" })) || {};
  const { blobs } = await store.list({ prefix: "mes/" });
  const meses = blobs.map((b) => b.key.slice(4)).sort().reverse();
  return Response.json({ mes, meses, datos }, { headers: { "cache-control": "no-store" } });
};

export const config = { path: "/api/estadisticas" };

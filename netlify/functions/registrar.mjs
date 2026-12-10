// Recibe eventos anónimos del catálogo y los suma en un resumen mensual (Netlify Blobs).
import { getStore } from "@netlify/blobs";

const TIPOS = new Set(["ver", "agregar", "pedido", "grupo"]);
const limpio = (s) => String(s || "").replace(/[^a-z0-9-]/gi, "").slice(0, 80);

function hoyBogota() {
  // fecha local de Colombia (UTC-5) en formato AAAA-MM-DD
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

function sumar(r, ev, dia) {
  r.dias ||= {};
  const d = (r.dias[dia] ||= { visitas: 0, pedidos: 0, valor: 0, grupo: 0 });
  r.vistas ||= {}; r.agregados ||= {}; r.pedidos_por_producto ||= {};
  r.pedidos ||= 0; r.valor ||= 0; r.grupo ||= 0; r.vistas_total ||= 0;
  if (ev.t === "ver" && ev.id) { r.vistas[ev.id] = (r.vistas[ev.id] || 0) + 1; r.vistas_total++; d.visitas++; }
  if (ev.t === "agregar" && ev.id) r.agregados[ev.id] = (r.agregados[ev.id] || 0) + ev.cant;
  if (ev.t === "pedido") {
    r.pedidos++; r.valor += ev.total; d.pedidos++; d.valor += ev.total;
    for (const it of ev.items) r.pedidos_por_producto[it.id] = (r.pedidos_por_producto[it.id] || 0) + it.cant;
  }
  if (ev.t === "grupo") { r.grupo++; d.grupo++; }
  return r;
}

export default async (req) => {
  if (req.method !== "POST") return new Response("Método no permitido", { status: 405 });
  let ev;
  try { ev = JSON.parse(await req.text()); } catch { return new Response("JSON inválido", { status: 400 }); }
  if (!ev || !TIPOS.has(ev.t)) return new Response("Evento desconocido", { status: 400 });
  const limpioEv = {
    t: ev.t,
    id: limpio(ev.id),
    cant: Math.min(99, Math.max(1, parseInt(ev.cant, 10) || 1)),
    total: Math.min(10_000_000, Math.max(0, Number(ev.total) || 0)),
    items: Array.isArray(ev.items) ? ev.items.slice(0, 60).map((i) => ({ id: limpio(i.id), cant: Math.min(99, Math.max(1, parseInt(i.cant, 10) || 1)) })).filter((i) => i.id) : [],
  };
  const dia = hoyBogota();
  const store = getStore("estadisticas");
  const clave = "mes/" + dia.slice(0, 7);
  for (let intento = 0; intento < 5; intento++) {
    const actual = await store.getWithMetadata(clave, { type: "json" });
    const datos = sumar(actual?.data || {}, limpioEv, dia);
    const opciones = actual ? { onlyIfMatch: actual.etag } : { onlyIfNew: true };
    const res = await store.setJSON(clave, datos, opciones);
    if (res.modified) return new Response(null, { status: 204 });
  }
  return new Response("Ocupado, intenta de nuevo", { status: 503 });
};

export const config = { path: "/api/registrar" };

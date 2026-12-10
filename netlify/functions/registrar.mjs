// Recibe eventos anónimos del catálogo y los suma en un resumen mensual (Netlify Blobs).
import { getStore } from "@netlify/blobs";

const TIPOS = new Set(["visita", "ver", "agregar", "pedido", "grupo", "buscar", "avisame"]);
const ORIGENES = new Set(["instagram", "whatsapp", "tiktok", "facebook", "google", "directo", "otro"]);
const EQUIPOS = new Set(["movil", "computador"]);
// topes para que nadie pueda inflar el resumen con claves inventadas
const MAX_CLAVES = 400;
const MAX_REFERENCIAS = 4000; // productos y opciones
const MAX_PEDIDOS = 600;

const limpio = (s) => String(s || "").replace(/[^a-z0-9-]/gi, "").slice(0, 80);
const texto = (s, n) => String(s || "").replace(/[^\p{L}\p{N} .,&+%-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, n);
// las búsquedas con números largos (teléfonos, cédulas) no se guardan
const busqueda = (s) => { const t = texto(s, 40).toLowerCase(); return /\d{5,}/.test(t.replace(/[ .,-]/g, "")) ? "" : t; };
const entero = (n, max) => Math.min(max, Math.max(1, parseInt(n, 10) || 1));
const dinero = (n) => Math.min(10_000_000, Math.max(0, Number(n) || 0));

// código corto del pedido, sin letras ni números que se confundan (0/O, 1/I)
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codigo = (c) => (/^[A-HJ-NP-Z2-9]{5}$/.test(c || "") ? c : Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => LETRAS[n % 32]).join(""));

// hora de Colombia (UTC-5)
const ahoraBogota = () => new Date(Date.now() - 5 * 3600 * 1000);

function sube(obj, clave, n = 1, max = MAX_CLAVES) {
  if (!Object.hasOwn(obj, clave)) {
    if (Object.keys(obj).length >= max) return;
    obj[clave] = 0;
  }
  obj[clave] += n;
}

export function sumar(r, ev, fecha) {
  const dia = fecha.toISOString().slice(0, 10);
  const franja = `${fecha.getUTCDay()}-${fecha.getUTCHours()}`; // día de la semana (0 = domingo) y hora
  for (const k of ["dias", "vistas", "agregados", "pedidos_por_producto", "valor_por_producto", "opciones", "origenes", "equipos", "embudo", "mapa_visitas", "mapa_pedidos", "busquedas", "busquedas_vacias", "avisos"]) r[k] ||= {};
  for (const k of ["pedidos", "valor", "grupo", "vistas_total", "sesiones"]) r[k] ||= 0;
  r.lista ||= [];
  // el mismo pedido enviado dos veces cuenta una sola
  if (ev.t === "pedido" && r.lista.some((p) => p.c === ev.c)) return r;
  const d = (r.dias[dia] ||= { visitas: 0, pedidos: 0, valor: 0, grupo: 0 });

  // embudo: ev.u llega solo la primera vez que una visita da ese paso
  if (ev.u) sube(r.embudo, ev.t);

  if (ev.t === "visita") {
    r.sesiones++; d.sesiones = (d.sesiones || 0) + 1;
    sube(r.origenes, ev.origen); sube(r.equipos, ev.equipo); sube(r.mapa_visitas, franja);
  }
  if (ev.t === "ver" && ev.id) { sube(r.vistas, ev.id, 1, MAX_REFERENCIAS); r.vistas_total++; d.visitas++; }
  if (ev.t === "agregar" && ev.id) sube(r.agregados, ev.id, ev.cant, MAX_REFERENCIAS);
  if (ev.t === "avisame" && ev.id) sube(r.avisos, ev.id, 1, MAX_REFERENCIAS);
  if (ev.t === "buscar" && ev.q) sube(ev.n === 0 ? r.busquedas_vacias : r.busquedas, ev.q);
  if (ev.t === "pedido") {
    r.pedidos++; r.valor += ev.total; d.pedidos++; d.valor += ev.total;
    sube(r.mapa_pedidos, franja);
    for (const it of ev.items) {
      sube(r.pedidos_por_producto, it.id, it.cant, MAX_REFERENCIAS);
      sube(r.valor_por_producto, it.id, it.sub, MAX_REFERENCIAS);
      if (it.op) sube(r.opciones, `${it.id}|${it.op}`, it.cant, MAX_REFERENCIAS);
    }
    r.lista.push({ c: ev.c, f: fecha.toISOString().slice(0, 16), total: ev.total, items: ev.items.map(({ id, cant, op }) => (op ? { id, cant, op } : { id, cant })) });
    // si se llena, sale el más antiguo que no sea una venta
    if (r.lista.length > MAX_PEDIDOS) r.lista.splice(Math.max(0, r.lista.findIndex((p) => p.e !== "vendido")), 1);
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
    u: ev.u === 1,
    id: limpio(ev.id),
    cant: entero(ev.cant, 99),
    total: dinero(ev.total),
    origen: ORIGENES.has(ev.origen) ? ev.origen : "otro",
    equipo: EQUIPOS.has(ev.equipo) ? ev.equipo : "movil",
    c: codigo(ev.c),
    q: busqueda(ev.q),
    n: Math.max(0, parseInt(ev.n, 10) || 0),
    items: Array.isArray(ev.items)
      ? ev.items.slice(0, 300).map((i) => ({ id: limpio(i?.id), cant: entero(i?.cant, 99), op: texto(i?.op, 60), sub: dinero(i?.sub) })).filter((i) => i.id)
      : [],
  };
  const fecha = ahoraBogota();
  const store = getStore("estadisticas");
  const clave = "mes/" + fecha.toISOString().slice(0, 7);
  for (let intento = 0; intento < 5; intento++) {
    const actual = await store.getWithMetadata(clave, { type: "json" });
    const datos = sumar(actual?.data || {}, limpioEv, fecha);
    const opciones = actual ? { onlyIfMatch: actual.etag } : { onlyIfNew: true };
    const res = await store.setJSON(clave, datos, opciones);
    if (res.modified) return new Response(null, { status: 204 });
  }
  return new Response("Ocupado, intenta de nuevo", { status: 503 });
};

export const config = { path: "/api/registrar" };

// Entrega el resumen mensual al panel. Protegido con la clave PANEL_CLAVE (variable de entorno en Netlify).
import { getStore } from "@netlify/blobs";
import { leerInventario } from "../../src/lib/inventario-servidor.js";
import { diasConVentas, resumenVentas, sumarConteos } from "../../src/lib/ventas.js";

export default async (req) => {
  const clave = process.env.PANEL_CLAVE;
  const enviada = req.headers.get("x-panel-clave") || "";
  if (!clave) return Response.json({ error: "Falta configurar PANEL_CLAVE en Netlify." }, { status: 500 });
  if (enviada !== clave) return Response.json({ error: "Clave incorrecta." }, { status: 401 });
  const url = new URL(req.url);
  const mes = /^\d{4}-\d{2}$/.test(url.searchParams.get("mes") || "") ? url.searchParams.get("mes") : new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 7);
  const store = getStore("estadisticas");
  const { blobs } = await store.list({ prefix: "mes/" });
  const meses = blobs.map((b) => b.key.slice(4)).sort().reverse();
  const leidos = {}; // cada mes se lee una sola vez
  const leer = (m) => (leidos[m] ||= store.get("mes/" + m, { type: "json" }).then((r) => r || {}));
  const [a, m] = mes.split("-").map(Number);
  const previo = new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7);
  // los 12 meses que terminan en el elegido, para la historia
  const ultimos = meses.filter((x) => x <= mes).slice(0, 12).reverse();
  const [datos, anterior, ...resumenes] = await Promise.all([leer(mes), leer(previo), ...ultimos.map(leer)]);
  const historia = resumenes.map((r, i) => ({ mes: ultimos[i], pedidos: r.pedidos || 0, valor: r.valor || 0, sesiones: r.sesiones || 0, vendido: resumenVentas(r.lista).vendido }));
  // pedidos por confirmar de los demás meses (último año), para que no se pierdan al cambiar de mes
  const otros = await Promise.all(meses.slice(0, 12).filter((x) => x !== mes).map(leer));
  const pendientes = otros.flatMap((r) => (r.lista || []).filter((p) => !p.e)).sort((x, y) => (x.f < y.f ? 1 : -1));
  // este mes y el pasado, sin importar el mes elegido: lo que falta por reponer es de hoy
  const hoy = new Date(Date.now() - 5 * 3600e3);
  const ultimosDos = await Promise.all([0, -1].map((i) => leer(new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + i, 1)).toISOString().slice(0, 7))));
  const recientes = { avisos: sumarConteos(...ultimosDos.map((r) => r.avisos)), vistas: sumarConteos(...ultimosDos.map((r) => r.vistas)) };
  const inventario = await leerInventario().catch(() => null); // null = no se pudo leer
  return Response.json({ inventario, recientes, mes, meses, datos, anterior: { mes: previo, dias: diasConVentas(anterior.dias, anterior.lista) }, historia, pendientes }, { headers: { "cache-control": "no-store" } });
};

export const config = { path: "/api/estadisticas" };

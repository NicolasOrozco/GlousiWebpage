// Pedidos del panel. Pide la clave PANEL_CLAVE.
// GET: los pedidos del último año, para buscar por código o producto.
// POST: cambia el estado de uno (vendido, perdido o por confirmar) y ajusta el inventario.
import { getStore } from "@netlify/blobs";
import { aplicarPedido } from "../../src/lib/inventario.js";
import { cambiarInventario } from "../../src/lib/inventario-servidor.js";

const ESTADOS = new Set(["vendido", "perdido", "pendiente"]);

export default async (req) => {
  if (!["GET", "POST"].includes(req.method)) return Response.json({ error: "Método no permitido." }, { status: 405 });
  const clave = process.env.PANEL_CLAVE;
  if (!clave) return Response.json({ error: "Falta configurar PANEL_CLAVE en Netlify." }, { status: 500 });
  if ((req.headers.get("x-panel-clave") || "") !== clave) return Response.json({ error: "Clave incorrecta." }, { status: 401 });

  const store = getStore("estadisticas");
  if (req.method === "GET") {
    const { blobs } = await store.list({ prefix: "mes/" });
    const claves = blobs.map((b) => b.key).sort().reverse().slice(0, 12);
    const meses = await Promise.all(claves.map((k) => store.get(k, { type: "json" })));
    return Response.json({ pedidos: meses.flatMap((r) => r?.lista || []) }, { headers: { "cache-control": "no-store" } });
  }

  const { mes, codigo, estado, valor } = (await req.json().catch(() => null)) || {};
  if (!/^\d{4}-\d{2}$/.test(mes || "") || !codigo || !ESTADOS.has(estado)) return Response.json({ error: "Faltan datos del pedido." }, { status: 400 });
  if (valor != null && !(Number.isInteger(valor) && valor > 0 && valor <= 100_000_000)) return Response.json({ error: "Revisa el valor final." }, { status: 400 });

  for (let intento = 0; intento < 5; intento++) {
    const actual = await store.getWithMetadata("mes/" + mes, { type: "json" });
    const pedido = actual?.data?.lista?.find((p) => p.c === codigo);
    if (!pedido) return Response.json({ error: "Ese pedido ya no está en la lista." }, { status: 404 });
    const antes = pedido.e;
    delete pedido.e; delete pedido.v;
    if (estado !== "pendiente") pedido.e = estado;
    if (estado === "vendido" && valor != null && valor !== pedido.total) pedido.v = valor;
    const res = await store.setJSON("mes/" + mes, actual.data, { onlyIfMatch: actual.etag });
    if (!res.modified) continue;
    // null = la venta quedó guardada pero las unidades no; el panel lo avisa
    const inventario = (antes === "vendido") === (pedido.e === "vendido") ? undefined
      : await cambiarInventario((inv) => aplicarPedido(inv, antes, pedido)).catch(() => null);
    return Response.json({ pedido, inventario }, { headers: { "cache-control": "no-store" } });
  }
  return Response.json({ error: "Hay mucho movimiento. Intenta de nuevo." }, { status: 503 });
};

export const config = { path: "/api/pedido" };

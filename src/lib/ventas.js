// Ventas confirmadas a partir de la lista de pedidos del mes. Lo usan el panel y netlify/functions.
// Un pedido: { c: código, f: "AAAA-MM-DDTHH:MM", total, items, e?: "vendido" | "perdido", v?: valor final }
export const valorFinal = (p) => p.v ?? p.total;

export function resumenVentas(lista = []) {
  const r = { ventas: 0, vendido: 0, perdidos: 0, pendientes: 0, porConfirmar: 0, unidades: {} };
  for (const p of lista) {
    if (p.e === "vendido") {
      r.ventas++; r.vendido += valorFinal(p);
      for (const i of p.items) r.unidades[i.id] = (r.unidades[i.id] || 0) + i.cant;
    } else if (p.e === "perdido") r.perdidos++;
    else { r.pendientes++; r.porConfirmar += p.total; }
  }
  return r;
}

// agrega a cada día sus ventas y lo vendido, según el día en que se envió el pedido
export function diasConVentas(dias = {}, lista = []) {
  const r = Object.fromEntries(Object.entries(dias).map(([k, d]) => [k, { ...d, ventas: 0, vendido: 0 }]));
  for (const p of lista) {
    if (p.e !== "vendido") continue;
    const d = (r[p.f.slice(0, 10)] ||= { ventas: 0, vendido: 0 });
    d.ventas++; d.vendido += valorFinal(p);
  }
  return r;
}

// suma varios conteos { clave: n } en uno
export function sumarConteos(...partes) {
  const r = {};
  for (const p of partes) for (const [k, n] of Object.entries(p || {})) r[k] = (r[k] || 0) + n;
  return r;
}

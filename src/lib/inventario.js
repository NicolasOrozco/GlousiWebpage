// Inventario: lo usan la tienda, el panel y netlify/functions.
// inv = { n: { clave: unidades }, hechos: { códigoDePedido: lo que se descontó }, lotes: [ids ya guardados] }
// clave: "id" o "id|opción". Sin clave = sin contar, y el producto funciona como antes.
export const POCAS = 3;

const limpiar = (s) => String(s || "").replace(/[^\p{L}\p{N} .,&+%-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
export const claveDe = (id, op = "") => (op ? `${id}|${limpiar(op)}` : id);
export const clavesDe = (id, ops = []) => (ops.length ? ops.map((o) => claveDe(id, o)) : [id]);
export const CLAVE_VALIDA = /^[a-z0-9-]{1,80}(\|[\p{L}\p{N} .,&+%-]{1,60})?$/iu;
const tiene = (o, k) => Object.hasOwn(o, k);

// cómo va un producto; con opciones solo se agota cuando todas llegan a cero
export function estadoDeProducto(id, ops, n) {
  const claves = clavesDe(id, ops), contadas = claves.filter((k) => tiene(n, k));
  const total = contadas.reduce((s, k) => s + n[k], 0);
  const cero = contadas.length === claves.length && total === 0;
  return { total, contadas: contadas.length, faltan: claves.length - contadas.length, cero, pocas: !cero && contadas.some((k) => n[k] <= POCAS) };
}

// a la tienda solo llega lo agotado y lo que está por acabarse, nunca el inventario completo
export const paraLaTienda = (n = {}) => Object.fromEntries(Object.entries(n).filter(([, u]) => u <= POCAS));

// { k, n } fija las unidades (null = dejar de contar); { k, suma } agrega o quita
export function ajustar(inv, { k, n, suma }) {
  inv.n ||= {};
  if (suma != null) inv.n[k] = Math.min(9999, Math.max(0, (tiene(inv.n, k) ? inv.n[k] : 0) + suma));
  else {
    if (n == null) delete inv.n[k]; else inv.n[k] = n;
    // se acaba de contar a mano: deshacer una venta vieja ya no debe mover este número
    for (const q of Object.values(inv.hechos || {})) delete q[k];
  }
}

// Descuenta al marcar vendido y devuelve exactamente lo mismo si se deshace.
// hechos[código][clave] es lo descontado; null = esas unidades ya no estaban cuando se contó, así que no se tocan.
export function aplicarPedido(inv, estadoAntes, pedido) {
  const era = estadoAntes === "vendido", es = pedido.e === "vendido", c = pedido.c;
  if (era === es || !c) return false;
  inv.n ||= {}; inv.hechos ||= {};
  const previo = inv.hechos[c] || {}, hecho = {};
  for (const i of pedido.items) {
    const k = claveDe(i.id, i.op);
    if (!tiene(inv.n, k) || (es && previo[k] === null)) continue;
    if (es) {
      const u = Math.min(inv.n[k], i.cant);
      inv.n[k] -= u; hecho[k] = (hecho[k] || 0) + u;
    } else if (previo[k] != null) { inv.n[k] += previo[k]; delete previo[k]; hecho[k] = undefined; }
    else if (!tiene(hecho, k)) hecho[k] = null;
  }
  delete inv.hechos[c];
  if (Object.values(hecho).some((u) => u !== undefined)) inv.hechos[c] = hecho;
  const codigos = Object.keys(inv.hechos);
  for (const viejo of codigos.slice(0, Math.max(0, codigos.length - 800))) delete inv.hechos[viejo];
  return true;
}

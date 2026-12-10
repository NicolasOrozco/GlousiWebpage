// Datos inventados para conocer el panel antes de tener visitas reales. No se mezclan con los reales.
import { ajustar, aplicarPedido, clavesDe } from "../lib/inventario.js";
import { diasConVentas, resumenVentas, sumarConteos } from "../lib/ventas.js";

const cache = {}; // se conserva mientras la página está abierta, para poder probar los cambios
export let pedidosEjemplo = () => [];
const inv = { n: {} };
export const ajustarEjemplo = (c) => ajustar(inv, c);
function contarEjemplo(catalogo) {
  const unidades = [14, 6, 2, 22, 9, 1, 11, 30, 5, 3, 17, 8];
  Object.entries(catalogo).forEach(([id, p], i) => {
    if (i % 9 === 8) return; // algunos quedan sin contar
    clavesDe(id, p.o).forEach((k, j) => { inv.n[k] = p.a ? 0 : unidades[(i * 5 + j * 7) % 12]; });
  });
}
export function guardarEjemplo(p) {
  const lista = cache[p.f.slice(0, 7)].lista, i = lista.findIndex((x) => x.c === p.c);
  aplicarPedido(inv, lista[i].e, p);
  lista[i] = p;
}

export function ejemplo(mesPedido, hoy, catalogo) {
  const mesActual = hoy.slice(0, 7);
  const mover = (m, n) => {
    const [a, b] = m.split("-").map(Number);
    return new Date(Date.UTC(a, b - 1 + n, 1)).toISOString().slice(0, 7);
  };
  const meses = Array.from({ length: 7 }, (_, i) => mover(mesActual, -i));
  const ids = Object.keys(catalogo);
  const mesDe = (m) => (cache[m] ||= crear(m));

  function crear(m) {
    // azar repetible: el mismo mes siempre muestra lo mismo
    let s = [...m].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const azar = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const elegir = (pesos) => {
      let x = azar() * pesos.reduce((a, b) => a + b[1], 0);
      for (const [k, w] of pesos) if ((x -= w) <= 0) return k;
      return pesos[0][0];
    };
    const sube = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
    const r = {
      sesiones: 0, pedidos: 0, valor: 0, grupo: 0, vistas_total: 0,
      dias: {}, vistas: {}, agregados: {}, pedidos_por_producto: {}, valor_por_producto: {}, opciones: {},
      origenes: {}, equipos: {}, embudo: {}, mapa_visitas: {}, mapa_pedidos: {},
      busquedas: {}, busquedas_vacias: {}, avisos: {}, lista: [],
    };
    const pesosProd = ids.map((id, i) => [id, 10 / (1 + ((i * 7) % ids.length) * 0.35)]);
    const horas = Array.from({ length: 24 }, (_, h) => [h, h < 7 ? 0.2 : h < 11 ? 2 : h < 14 ? 4 : h < 18 ? 3 : h < 23 ? 7 : 2]);
    const ritmo = 1 - meses.indexOf(m) * 0.09;
    const [a, b] = m.split("-").map(Number);
    const ultimo = m === mesActual ? Number(hoy.slice(8)) : new Date(a, b, 0).getDate();

    for (let d = 1; d <= ultimo; d++) {
      const k = `${m}-${String(d).padStart(2, "0")}`;
      const semana = new Date(k + "T12:00Z").getUTCDay();
      const dia = (r.dias[k] = { sesiones: 0, visitas: 0, pedidos: 0, valor: 0, grupo: 0 });
      const n = Math.round((14 + azar() * 12 + (semana >= 5 ? 12 : 0)) * ritmo);
      for (let i = 0; i < n; i++) {
        const h = elegir(horas);
        r.sesiones++; dia.sesiones++;
        sube(r.embudo, "visita");
        sube(r.mapa_visitas, `${semana}-${h}`);
        sube(r.origenes, elegir([["instagram", 46], ["whatsapp", 27], ["directo", 12], ["tiktok", 9], ["google", 4], ["facebook", 2]]));
        sube(r.equipos, azar() < 0.88 ? "movil" : "computador");
        if (azar() < 0.04) { r.grupo++; dia.grupo++; }
        if (azar() < 0.1) sube(r.busquedas, elegir([["gloss", 9], ["espejo", 6], ["crema", 5], ["splash", 4], ["corrector", 3], ["kit", 2]]));
        if (azar() < 0.035) sube(r.busquedas_vacias, elegir([["pestañina", 7], ["sombras", 4], ["labial mate", 3], ["esmalte", 2]]));

        if (azar() > 0.72) continue;
        sube(r.embudo, "ver");
        const vistos = Array.from({ length: 1 + Math.floor(azar() * 4) }, () => elegir(pesosProd));
        for (const id of vistos) {
          sube(r.vistas, id); r.vistas_total++; dia.visitas++;
          if (catalogo[id].a && azar() < 0.2) sube(r.avisos, id);
        }

        const libres = [...new Set(vistos)].filter((id) => !catalogo[id].a);
        if (!libres.length || azar() > 0.4) continue;
        sube(r.embudo, "agregar");
        const items = libres.map((id) => {
          const ops = catalogo[id].o;
          return { id, cant: azar() < 0.75 ? 1 : 2, op: ops.length ? ops[Math.floor(azar() * azar() * ops.length)] : "" };
        });
        for (const it of items) sube(r.agregados, it.id, it.cant);

        if (azar() > 0.55) continue;
        sube(r.embudo, "pedido");
        sube(r.mapa_pedidos, `${semana}-${h}`);
        let total = 0;
        for (const it of items) {
          const sub = catalogo[it.id].p * it.cant;
          total += sub;
          sube(r.pedidos_por_producto, it.id, it.cant);
          sube(r.valor_por_producto, it.id, sub);
          if (it.op) sube(r.opciones, `${it.id}|${it.op}`, it.cant);
        }
        r.pedidos++; r.valor += total; dia.pedidos++; dia.valor += total;
        const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const c = Array.from({ length: 5 }, () => LETRAS[Math.floor(azar() * 32)]).join("");
        const suerte = azar(), reciente = m === mesActual && d > ultimo - 2;
        // de los meses cerrados solo quedan sueltos unos pocos del final del mes pasado
        const suelto = m === mesActual || (m === mover(mesActual, -1) && d > ultimo - 7);
        const e = reciente ? (suerte < 0.15 ? "vendido" : "") : suerte < 0.66 ? "vendido" : suerte < 0.86 || !suelto ? "perdido" : "";
        r.lista.push({ c, ...(e && { e }), f: `${k}T${String(h).padStart(2, "0")}:${String(Math.floor(azar() * 60)).padStart(2, "0")}`, total, items });
      }
    }
    r.lista.sort((x, y) => (x.f < y.f ? -1 : 1));
    return r;
  }

  const mes = meses.includes(mesPedido) ? mesPedido : mesActual;
  const previo = mover(mes, -1);
  pedidosEjemplo = () => meses.flatMap((m) => mesDe(m).lista);
  const dos = [mesDe(mesActual), mesDe(mover(mesActual, -1))];
  if (!Object.keys(inv.n).length) contarEjemplo(catalogo);
  return {
    inventario: inv.n,
    recientes: { avisos: sumarConteos(...dos.map((r) => r.avisos)), vistas: sumarConteos(...dos.map((r) => r.vistas)) },
    mes, meses,
    pendientes: meses.filter((m) => m !== mes).flatMap((m) => mesDe(m).lista.filter((p) => !p.e)).sort((x, y) => (x.f < y.f ? 1 : -1)),
    datos: mesDe(mes),
    anterior: { mes: previo, dias: meses.includes(previo) ? diasConVentas(mesDe(previo).dias, mesDe(previo).lista) : {} },
    historia: meses.filter((m) => m <= mes).reverse().map((m) => ({ mes: m, pedidos: mesDe(m).pedidos, valor: mesDe(m).valor, sesiones: mesDe(m).sesiones, vendido: resumenVentas(mesDe(m).lista).vendido })),
  };
}

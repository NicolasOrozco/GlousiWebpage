/* Panel de la tienda. Todo texto entra con textContent: las búsquedas y opciones las escribe el público. */
import { ejemplo, guardarEjemplo, pedidosEjemplo } from "./panel-ejemplo.js";
import { diasConVentas, resumenVentas, valorFinal } from "../lib/ventas.js";

const { productos: CAT, categorias: CATEGORIAS } = JSON.parse(document.getElementById("datos").textContent);
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const num = (n) => Math.round(n || 0).toLocaleString("es-CO").replace(/,/g, ".");
const pesos = (n) => "$" + num(n);
const corto = (n) => (n >= 1e6 ? `$${String(Math.round(n / 1e5) / 10).replace(".", ",")} M` : n >= 1000 ? `$${num(n / 1000)} mil` : pesos(n));
const plural = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;
const fechaMes = (m, o) => new Date(m + "-15T12:00").toLocaleDateString("es-CO", o);
const hoyBogota = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
const orden = (o) => Object.entries(o || {}).sort((x, y) => y[1] - x[1]);
const sumarEn = (o, k, n) => { o[k] = (o[k] || 0) + n; };
const nombre = (id) => CAT[id]?.n || id;
const sinTildes = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// crea un elemento: h("p", "clase", hijos…) o h("p", { class, title… }, hijos…)
function h(tag, props, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(typeof props === "string" ? { class: props } : props || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style") e.style.cssText = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...hijos.flat().filter((x) => x != null && x !== false));
  return e;
}
const pintar = (sel, ...hijos) => (typeof sel === "string" ? $(sel) : sel).replaceChildren(...hijos.flat().filter(Boolean));
const nada = (t) => h("p", "nada", t);
const cabeza = (titulo, ayuda, ...extra) => h("div", "tarj__cab", h("div", null, h("h2", null, titulo), ayuda && h("p", "ayuda", ayuda)), ...extra);
const ico = (n) => $(`#ico-${n}`).content.cloneNode(true);
const foto = (id) => (CAT[id]?.f ? h("img", { src: CAT[id].f, alt: "", width: 40, height: 50, loading: "lazy" }) : h("span", "sin-foto", ico("camara")));

/* ---------- globo de detalle ---------- */
const globo = $("#globo");
function mostrarGlobo(el, valor, texto) {
  globo.replaceChildren(h("b", null, valor), h("span", null, texto));
  globo.classList.add("ver");
  const r = el.getBoundingClientRect(), g = globo.getBoundingClientRect();
  const arriba = r.top - g.height - 8;
  globo.style.left = Math.max(8, Math.min(innerWidth - g.width - 8, r.left + r.width / 2 - g.width / 2)) + "px";
  globo.style.top = (arriba < 8 ? r.bottom + 8 : arriba) + "px";
}
const ocultarGlobo = () => globo.classList.remove("ver");
addEventListener("scroll", ocultarGlobo, { passive: true, capture: true });

/* El mouse, el dedo o las flechas del teclado muestran el detalle de cada marca del gráfico. */
function interactivo(caja, marcas, etiqueta, porFila = 0) {
  let i = -1;
  const ver = (n) => {
    marcas[i]?.el.classList.remove("activa");
    i = n;
    const m = marcas[i];
    if (!m) return ocultarGlobo();
    m.el.classList.add("activa");
    mostrarGlobo(m.el, m.valor, m.texto);
  };
  marcas.forEach((m, n) => m.el.addEventListener("pointerenter", () => ver(n)));
  caja.addEventListener("pointerleave", () => ver(-1));
  caja.addEventListener("blur", () => ver(-1));
  caja.addEventListener("keydown", (e) => {
    const paso = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: porFila, ArrowUp: -porFila }[e.key];
    if (!paso) return;
    e.preventDefault();
    const n = i < 0 ? 0 : i + paso;
    ver(Math.abs(paso) > 1 && !marcas[n] ? i : Math.max(0, Math.min(marcas.length - 1, n)));
    $("#voz").textContent = marcas[i] ? `${marcas[i].texto}: ${marcas[i].valor}` : "";
  });
  caja.tabIndex = 0;
  caja.setAttribute("role", "group");
  caja.setAttribute("aria-roledescription", "gráfico");
  caja.setAttribute("aria-label", etiqueta + ". Usa las flechas para recorrerlo o abre la tabla.");
  return caja;
}

function tabla(cols, filas) {
  return h("div", "tabla-caja", h("table", "tabla",
    h("thead", null, h("tr", null, cols.map((c, i) => h("th", { scope: "col", class: i > 0 && "der" }, c)))),
    h("tbody", null, filas.map((f) => h("tr", null, f.map((c, i) => h(i ? "td" : "th", i ? { class: "der num" } : { scope: "row" }, c)))))));
}
const conTabla = (grafico, cols, filas) => [grafico, h("details", "ver-tabla", h("summary", null, "Ver en tabla"), tabla(cols, filas))];

/* ---------- columnas ---------- */
function techo(max) {
  if (max <= 4) return 4;
  const e = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((x) => x * e).find((x) => x >= max);
}
function columnas(puntos, { fmt = num, etiqueta, clase = "" }) {
  const tope = techo(Math.max(0, ...puntos.map((p) => (p.v || 0) + (p.resto || 0))));
  const marcas = [];
  const cols = puntos.map((p) => {
    const el = h("div", `col ${p.clase || ""}`,
      h("div", "col__zona",
        p.resto > 0 && h("div", { class: "col__barra col__barra--resto", style: `height:${(p.resto / tope) * 100}%` }),
        h("div", { class: "col__barra", style: `height:${((p.v || 0) / tope) * 100}%` })),
      h("span", "col__x", String(p.x)));
    if (p.v != null) marcas.push({ el, valor: p.valor, texto: p.texto });
    return el;
  });
  return interactivo(h("div", `columnas ${clase}`,
    h("div", { class: "eje", "aria-hidden": "true" }, [tope, tope / 2, 0].map((t) => h("span", null, fmt(t)))),
    h("div", "columnas__plano", cols)), marcas, etiqueta);
}

/* ---------- barras horizontales con su valor ---------- */
function barras(filas, { fotos = false } = {}) {
  const max = Math.max(1, ...filas.map((f) => f.v));
  return h("ol", `barras ${fotos ? "barras--foto" : ""}`, filas.map((f) =>
    h("li", null, fotos && foto(f.id),
      h("div", null,
        h("div", "barras__txt", h("span", null, f.n), h("b", "num", num(f.v), f.extra && h("small", null, ` ${f.extra}`))),
        h("div", { class: "riel", "aria-hidden": "true" }, h("i", { style: `width:${(f.v / max) * 100}%` }))))));
}

/* ---------- estado ---------- */
const CLAVE = "glousi_panel";
let clave = "";
try { clave = localStorage.getItem(CLAVE) || ""; } catch {}
let modoEjemplo = new URLSearchParams(location.search).has("ejemplo");
let R = null, medida = "pedidos", buscaTabla = "", ordenTabla = ["pedidos", -1];

async function cargar(mes, signal) {
  if (modoEjemplo) return ejemplo(mes, hoyBogota(), CAT);
  let r;
  try { r = await fetch("/api/estadisticas" + (mes ? "?mes=" + mes : ""), { headers: { "x-panel-clave": /^[\x20-\xff]*$/.test(clave) ? clave : "-" }, signal }); }
  catch { throw new Error("No hay conexión. Revisa tu internet e intenta de nuevo."); }
  const j = await r.json().catch(() => null);
  if (r.ok && j) return j;
  throw Object.assign(new Error(j?.error || "No pudimos traer tus datos. Intenta de nuevo en unos minutos."), { clave: r.status === 401 });
}

/* Compara contra los mismos días del mes anterior, para que un mes a medias no parezca una caída. */
function periodo() {
  const hoy = hoyBogota(), enCurso = R.mes === hoy.slice(0, 7);
  const [a, m] = R.mes.split("-").map(Number);
  const corte = enCurso ? Number(hoy.slice(8)) : 31;
  const dias = R.anterior?.dias || {};
  return {
    enCurso, corte, diasMes: new Date(a, m, 0).getDate(),
    antes: (campo) => Object.entries(dias).reduce((s, [k, d]) => s + (Number(k.slice(8)) <= corte ? d[campo] || 0 : 0), 0),
  };
}
/* poco: con cantidades pequeñas un porcentaje asusta sin razón, así que se dice la diferencia */
function cambio(ahora, antes, P, poco = false) {
  if (!Object.keys(R.anterior?.dias || {}).length) return null; // se avisa una sola vez, arriba
  const mesAntes = fechaMes(R.anterior.mes, { month: "long" });
  if (!antes) return h("p", "cambio", `Sin datos de ${mesAntes}`);
  const dif = ahora - antes, p = Math.round((dif / antes) * 100), chico = poco && Math.max(ahora, antes) < 20;
  const signo = Math.sign(chico ? dif : p);
  return h("p", `cambio ${signo > 0 ? "sube" : signo < 0 ? "baja" : ""}`,
    h("b", null, !signo ? "Igual" : `${signo > 0 ? "▲" : "▼"} ${chico ? `${num(Math.abs(dif))} ${signo > 0 ? "más" : "menos"}` : `${num(Math.abs(p))} %`}`),
    chico || !signo ? " que " : " vs. ", P.enCurso ? `${chico || !signo ? "del " : ""}1 al ${P.corte} de ${mesAntes}` : chico || !signo ? `en ${mesAntes}` : mesAntes);
}
const kpi = (t, v, pie, clase = "") => h("div", `kpi ${clase}`, h("h2", null, t), h("p", "kpi__v", v), pie);

/* ---------- resumen ---------- */
/* Con pedidos sin confirmar, comparar con un mes ya cerrado mostraría una caída que no es real. */
function comparaVentas(V, P) {
  if (V.pendientes) return h("p", "cambio", h("b", null, `${V.pendientes === 1 ? "Falta" : "Faltan"} ${num(V.pendientes)} por confirmar`), `: hasta ${pesos(V.porConfirmar)} más`);
  if (R.pendientes.some((p) => p.f.startsWith(R.anterior?.mes))) return h("p", "cambio", `Podrás comparar cuando confirmes los pedidos de ${fechaMes(R.anterior.mes, { month: "long" })}`);
  return cambio(V.vendido, P.antes("vendido"), P);
}
const verPorConfirmar = () => { filtro = "pendiente"; buscaPedido = ""; };
function verResumen() {
  const d = R.datos, P = periodo();
  const ped = d.pedidos || 0, val = d.valor || 0, ses = d.sesiones || 0, fin = d.embudo?.pedido || 0;
  const pedA = P.antes("pedidos"), valA = P.antes("valor"), V = resumenVentas(d.lista);
  const cerrados = V.ventas + V.perdidos, otros = R.pendientes.length;
  pintar("#kpis",
    kpi("Ventas confirmadas", pesos(V.vendido), [
      comparaVentas(V, P),
      otros > 0 && h("p", "cambio", V.pendientes ? `Y ${num(otros)} más de otros meses.` : `Te ${otros === 1 ? "queda" : "quedan"} ${num(otros)} por confirmar de otros meses.`),
      h("p", "kpi__nota", V.ventas ? `${plural(V.ventas, "venta", "ventas")}. ` : "Marca tus pedidos como vendidos para ver aquí lo que de verdad entra. ",
        cerrados >= 10 && `De cada 10 pedidos ya cerrados, ${num((10 * V.ventas) / cerrados)} se ${Math.round((10 * V.ventas) / cerrados) === 1 ? "vende" : "venden"}.`),
      V.pendientes + otros > 0 && h("a", { class: "pbtn kpi__boton", href: "#pedidos", onclick: verPorConfirmar }, `Confirmar ${plural(V.pendientes + otros, "pedido", "pedidos")}`)], "kpi--lleno"),
    P.enCurso && paraRevisar(),
    kpi("Pedidos enviados", num(ped), [cambio(ped, pedA, P, true), h("p", "cambio", `${pesos(val)} en total`)]),
    kpi("Pedido promedio", ped ? pesos(val / ped) : "—", !ped ? h("p", "cambio", "Aún no hay pedidos") : ped < 5 || (pedA && pedA < 5) ? h("p", "cambio", "Muy pocos pedidos para comparar") : cambio(val / ped, pedA ? valA / pedA : 0, P)),
    kpi("Visitas a la tienda", num(ses), cambio(ses, P.antes("sesiones"), P, true)),
    kpi("Visitas que piden", ses ? `${((100 * fin) / ses).toFixed(1).replace(".", ",")} %` : "—", h("p", "cambio", ses ? `${num(fin)} de ${num(ses)} visitas` : "Aún no hay visitas")));
  verDias(P);

  const emb = d.embudo || {};
  const pasos = [["visita", "Entraron a la tienda"], ["ver", "Abrieron un producto"], ["agregar", "Agregaron al pedido"], ["pedido", "Enviaron por WhatsApp"]];
  pintar("#g-embudo", cabeza("Del clic al pedido", "Cuántas visitas llegan a cada paso."),
    emb.visita
      ? barras(pasos.map(([k, n]) => ({ n, v: emb[k] || 0, extra: k !== "visita" && `· ${Math.round((100 * (emb[k] || 0)) / emb.visita)} %` })))
      : nada("Se llena con las primeras visitas."));

  const H = (R.historia || []).map((x) => (x.mes === R.mes ? { ...x, vendido: V.vendido } : x));
  const largo = { month: "long", year: "numeric" };
  const porConfirmar = {};
  for (const p of [...(d.lista || []).filter((x) => !x.e), ...R.pendientes]) sumarEn(porConfirmar, p.f.slice(0, 7), p.total);
  pintar("#g-historia", cabeza("Mes a mes", `Valor de los pedidos.${P.enCurso ? ` El mes de ${fechaMes(R.mes, { month: "long" })} va en curso.` : ""}`,
    h("ul", "leyenda leyenda--fila", h("li", null, h("i", "parte--a"), "Vendido"), h("li", null, h("i", "resto"), "Por confirmar o no vendido"))),
    H.some((x) => x.valor)
      ? conTabla(
        columnas(H.map((x) => ({ v: x.vendido || 0, resto: Math.max(0, x.valor - (x.vendido || 0)), x: fechaMes(x.mes, { month: "short" }).replace(".", ""), valor: `${pesos(x.vendido)} vendidos`, texto: `${fechaMes(x.mes, largo)} · ${pesos(x.valor)} enviados${porConfirmar[x.mes] ? `, ${pesos(porConfirmar[x.mes])} por confirmar` : ""}` })),
          { fmt: corto, etiqueta: "Valor vendido y enviado por mes", clase: "columnas--anchas" }),
        ["Mes", "Vendido", "Por confirmar", "Enviado", "Pedidos", "Visitas"], H.map((x) => [fechaMes(x.mes, largo), pesos(x.vendido), pesos(porConfirmar[x.mes]), pesos(x.valor), num(x.pedidos), num(x.sesiones)]))
      : nada("Aquí verás cada mes a medida que pasen."));
}

const MEDIDAS = {
  pedidos: ["Pedidos", num, (n) => plural(n, "pedido", "pedidos")],
  vendido: ["Vendido", corto, pesos],
  sesiones: ["Visitas", num, (n) => plural(n, "visita", "visitas")],
};
function verDias(P) {
  const dias = diasConVentas(R.datos.dias, R.datos.lista), [titulo, fmt, detalle] = MEDIDAS[medida];
  const lista = Array.from({ length: P.diasMes }, (_, i) => {
    const k = `${R.mes}-${String(i + 1).padStart(2, "0")}`;
    return { n: i + 1, x: dias[k] || {}, futuro: P.enCurso && i + 1 > P.corte, fecha: new Date(k + "T12:00").toLocaleDateString("es-CO", { weekday: "long", day: "numeric" }) };
  });
  const puntos = lista.map((d) => ({ v: d.futuro ? null : d.x[medida] || 0, x: d.n === 1 || d.n % 5 === 0 ? d.n : "", valor: detalle(d.x[medida] || 0), texto: d.fecha }));
  const selector = h("div", { class: "segmento", role: "group", "aria-label": "Qué mostrar" }, Object.entries(MEDIDAS).map(([k, [t]]) =>
    h("button", { type: "button", "aria-pressed": String(k === medida), "data-medida": k, onclick: () => { medida = k; verDias(P); $(`[data-medida="${k}"]`).focus(); } }, t)));
  pintar("#g-dias", cabeza("Día a día", null, selector),
    puntos.some((p) => p.v)
      ? conTabla(columnas(puntos, { fmt, etiqueta: `${titulo} por día` }), ["Día", "Visitas", "Pedidos", "Enviado", "Ventas", "Vendido"],
        lista.filter((d) => !d.futuro).map((d) => [d.fecha, num(d.x.sesiones), num(d.x.pedidos), pesos(d.x.valor), num(d.x.ventas), pesos(d.x.vendido)]))
      : nada("Todavía no hay datos este mes."));
}

/* ---------- lo que conviene revisar: son tareas de hoy, por eso solo sale en el mes en curso ---------- */
function sinPedir() {
  const pp = R.datos.pedidos_por_producto || {};
  return Object.entries(R.datos.vistas || {})
    .filter(([id, v]) => v >= 5 && CAT[id] && !CAT[id].a)
    .map(([id, v]) => ({ id, v, p: pp[id] || 0 }))
    .filter((x) => x.p / x.v < 0.15)
    .sort((a, b) => a.p / a.v - b.p / b.v || b.v - a.v);
}
let verTodas = false, destino = ""; // destino: la tarjeta a la que lleva un enlace de la lista
function paraRevisar() {
  const d = R.datos, L = [];
  const ayer = new Date(Date.now() - 29 * 3600e3).toISOString().slice(0, 16); // hace un día, en hora de Colombia
  const viejos = [...(d.lista || []), ...R.pendientes].filter((p) => p.c && !p.e && p.f < ayer).length;
  if (viejos) L.push([`${plural(viejos, "pedido lleva", "pedidos llevan")} más de un día sin confirmar`, "Escríbeles o márcalos para que tus ventas queden al día.", "#pedidos", "Ver pedidos", verPorConfirmar]);
  const aviso = orden(R.recientes?.avisos).find(([id]) => CAT[id]?.a);
  if (aviso) L.push([`Vuelve a traer ${nombre(aviso[0])}`, `${plural(aviso[1], "persona pidió", "personas pidieron")} aviso para cuando llegue.`, "#catalogo", "Ver agotados", "#g-agotados"]);
  const [vacia] = orden(d.busquedas_vacias);
  if (vacia) L.push([`Buscan “${vacia[0]}” y no aparece`, `${plural(vacia[1], "búsqueda", "búsquedas")} sin resultado este mes.`, "#visitas", "Ver búsquedas", "#g-vacias"]);
  const [frio] = sinPedir();
  if (frio) L.push([`Revisa ${nombre(frio.id)}`, `${plural(frio.v, "vista", "vistas")} y ${frio.p ? plural(frio.p, "unidad pedida", "unidades pedidas") : "ningún pedido"}. Mira su foto, precio o descripción.`, "#productos", "Ver productos", "#g-oportunidad"]);
  const sinF = Object.values(CAT).filter((p) => !p.f).length;
  if (sinF) L.push([plural(sinF, "producto está sin foto", "productos están sin foto"), "No aparecen en la tienda hasta que tengan foto.", "#catalogo", "Ver cuáles", "#g-sin-foto"]);
  const caja = h("div", { class: "tarj", id: "hacer" });
  const llenar = () => pintar(caja, cabeza("Para revisar"), L.length
    ? h("ul", "hacer", (verTodas ? L : L.slice(0, 3)).map(([t, s, url, acc, a]) => h("li", null, h("div", null, h("h3", null, t), h("p", null, s)),
      h("a", { class: "pbtn", href: url, onclick: typeof a === "function" ? a : () => { destino = a; } }, acc))))
    : nada("Todo en orden por ahora."),
  L.length > 3 && h("button", { type: "button", class: "enlace", onclick: () => { verTodas = !verTodas; llenar(); caja.querySelector(".enlace").focus(); } }, verTodas ? "Ver menos" : `Ver ${num(L.length - 3)} más`));
  llenar();
  return caja;
}

/* ---------- productos ---------- */
function verProductos() {
  const d = R.datos, pp = d.pedidos_por_producto || {}, vp = d.valor_por_producto || {};
  const sinPedidos = "Aún no hay pedidos este mes.";
  const top = orden(pp).slice(0, 6);
  pintar("#g-top", cabeza("Lo más pedido", "Unidades en pedidos enviados."), top.length ? barras(top.map(([id, v]) => ({ id, n: nombre(id), v })), { fotos: true }) : nada(sinPedidos));

  const frios = sinPedir().slice(0, 6);
  pintar("#g-oportunidad", cabeza("Los miran mucho y los piden poco", "Revisa su foto, precio o descripción."), frios.length
    ? h("ul", "lista-foto", frios.map((x) => h("li", null, foto(x.id), h("span", null, nombre(x.id)), h("b", "num", plural(x.v, "vista", "vistas"), h("small", null, ` · ${x.p ? plural(x.p, "pedida", "pedidas") : "ninguna pedida"}`)))))
    : nada("Ninguno por ahora."));

  const porCat = CATEGORIAS.map((c) => ({ n: c, v: Object.entries(pp).reduce((s, [id, v]) => s + (CAT[id]?.c === c ? v : 0), 0) })).sort((a, b) => b.v - a.v);
  pintar("#g-cat", cabeza("Por categoría", "Unidades en pedidos enviados."), porCat[0].v ? barras(porCat) : nada(sinPedidos));

  const ops = orden(d.opciones).slice(0, 6);
  pintar("#g-opciones", cabeza("Tonos y aromas favoritos", "Las opciones más pedidas, para saber qué reponer."), ops.length
    ? barras(ops.map(([k, v]) => { const [id, op] = k.split("|"); return { n: `${op} · ${nombre(id)}`, v }; }))
    : nada("Aparece cuando pidan productos con opciones."));

  const un = resumenVentas(d.lista).unidades;
  tablaProductos(Object.entries(CAT).map(([id, p]) => ({ id, nombre: p.n, cat: p.c, vistas: d.vistas?.[id] || 0, agregados: d.agregados?.[id] || 0, pedidos: pp[id] || 0, valor: vp[id] || 0, vendidas: un[id] || 0 })));
}
function tablaProductos(filas) {
  const COLS = [["nombre", "Producto"], ["pedidos", "Pedidas"], ["vendidas", "Vendidas"], ["valor", "Valor pedido"], ["vistas", "Vistas"], ["agregados", "Agregados"]];
  const caja = h("div");
  const llenar = () => {
    const [k, dir] = ordenTabla, q = sinTildes(buscaTabla.trim());
    const ver = filas.filter((f) => sinTildes(f.nombre + " " + f.cat).includes(q))
      .sort((a, b) => dir * (k === "nombre" ? a.nombre.localeCompare(b.nombre, "es") : a[k] - b[k]) || a.nombre.localeCompare(b.nombre, "es"));
    selOrden.value = k;
    if (!ver.length) return caja.replaceChildren(nada("Ningún producto coincide."));
    const ordenar = (c) => { ordenTabla = [c, c === k ? -dir : c === "nombre" ? 1 : -1]; llenar(); caja.querySelector(`[data-col="${c}"]`).focus(); };
    caja.replaceChildren(h("div", "tabla-caja", h("table", "tabla",
      h("thead", null, h("tr", null, COLS.map(([c, t], i) =>
        h("th", { scope: "col", class: i > 0 && "der", "aria-sort": c === k && (dir > 0 ? "ascending" : "descending") },
          h("button", { type: "button", "data-col": c, onclick: () => ordenar(c) }, t, h("i", { "aria-hidden": "true" }, c === k ? (dir > 0 ? "↑" : "↓") : "↕")))))),
      h("tbody", null, ver.map((f) => h("tr", null,
        h("th", { scope: "row" }, h("span", "prod", foto(f.id), h("span", null, f.nombre, h("small", null, CAT[f.id].a ? `${f.cat} · Agotado` : f.cat)))),
        [num(f.pedidos), num(f.vendidas), pesos(f.valor), num(f.vistas), num(f.agregados)].map((v) => h("td", "der num", v))))))));
  };
  const buscador = h("input", { type: "search", placeholder: "Buscar producto", "aria-label": "Buscar en la tabla", class: "campo", oninput: (e) => { buscaTabla = e.target.value; llenar(); } });
  buscador.value = buscaTabla;
  const selOrden = h("select", { class: "campo", onchange: (e) => { const c = e.target.value; ordenTabla = [c, c === "nombre" ? 1 : -1]; llenar(); } }, COLS.map(([c, t]) => h("option", { value: c }, t)));
  llenar();
  pintar("#t-productos", cabeza("Todos los productos", "Pedidas y vendidas son unidades.", h("div", "acciones", buscador, h("label", "ordena", "Ordenar por", selOrden),
    botonCsv(() => [["Producto", "Categoría", "Vistas", "Agregados", "Unidades pedidas", "Unidades vendidas", "Valor pedido"], ...filas.map((f) => [f.nombre, f.cat, f.vistas, f.agregados, f.pedidos, f.vendidas, f.valor])], "productos"))), caja);
}

/* ---------- visitas ---------- */
const ORIGEN = { instagram: "Instagram", whatsapp: "WhatsApp", tiktok: "TikTok", facebook: "Facebook", google: "Google", directo: "Directo o sin identificar", otro: "Otras páginas" };
const DIAS = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"]];
const hora = (n) => `${n % 12 || 12}\u00a0${n < 12 ? "a.\u00a0m." : "p.\u00a0m."}`;
function verVisitas() {
  const d = R.datos, P = periodo(), ses = d.sesiones || 0;
  const avisos = Object.values(d.avisos || {}).reduce((a, b) => a + b, 0);
  pintar("#kpis-visitas",
    kpi("Visitas a la tienda", num(ses), [cambio(ses, P.antes("sesiones"), P, true), h("p", "cambio", "No cuenta las tuyas en equipos con tu clave guardada.")]),
    kpi("Clics al grupo de mayoristas", num(d.grupo), cambio(d.grupo || 0, P.antes("grupo"), P, true)),
    kpi("Pidieron “Avísame cuando vuelva”", num(avisos), h("p", "cambio", "En productos agotados")));

  const primeras = "Se llena con las primeras visitas.";
  const ori = orden(d.origenes);
  pintar("#g-origen", cabeza("De dónde llegan", "Visitas según la red o página de origen."), ori.length ? barras(ori.map(([k, v]) => ({ n: ORIGEN[k] || k, v, extra: `· ${Math.round((100 * v) / ses)} %` }))) : nada(primeras));

  const mov = d.equipos?.movil || 0, com = d.equipos?.computador || 0, tot = mov + com;
  const parte = (v, c) => v > 0 && h("div", { class: `parte ${c}`, style: `flex:${v} 0 0` }, v / tot > 0.1 ? `${Math.round((100 * v) / tot)} %` : "");
  pintar("#g-equipo", cabeza("Desde qué equipo", "Visitas en celular y en computador."), tot ? [
    h("div", { class: "partes", role: "img", "aria-label": `Celular ${num(mov)} visitas, computador ${num(com)} visitas` }, parte(mov, "parte--a"), parte(com, "parte--b")),
    h("ul", "leyenda", h("li", null, h("i", "parte--a"), "Celular", h("b", "num", num(mov))), h("li", null, h("i", "parte--b"), "Computador", h("b", "num", num(com))))] : nada(primeras));

  verMapa();
  const lista = (o, vacio) => { const l = orden(o).slice(0, 8); return l.length ? barras(l.map(([n, v]) => ({ n, v }))) : nada(vacio); };
  pintar("#g-busquedas", cabeza("Lo que más buscan", "Búsquedas que sí encontraron algo."), lista(d.busquedas, "Aún no hay búsquedas."));
  pintar("#g-vacias", cabeza("Lo que buscan y no aparece", "Ideas para tu próximo surtido."), lista(d.busquedas_vacias, "Nadie se ha quedado sin encontrar."));
}
function verMapa() {
  const m = R.datos.mapa_visitas || {}, mp = R.datos.mapa_pedidos || {};
  const franjas = Array.from({ length: 12 }, (_, f) => f * 2); // de 2 en 2 horas
  const suma = (o, d, f) => (o[`${d}-${f}`] || 0) + (o[`${d}-${f + 1}`] || 0);
  // promedio por día: en un mes a medias hay más lunes que viernes y los totales engañan
  const P = periodo(), medidos = Object.keys(R.datos.dias || {}).filter((k) => R.datos.dias[k].sesiones).sort();
  const desde = medidos.length ? Number(medidos[0].slice(8)) : 1, fin = Math.min(P.corte, P.diasMes), veces = Array(7).fill(0);
  for (let x = desde; x <= fin; x++) veces[new Date(`${R.mes}-${String(x).padStart(2, "0")}T12:00`).getDay()]++;
  const filas = DIAS.map(([d, n]) => ({ n, v: franjas.map((f) => { const t = suma(m, d, f); return { dia: n, f, t, veces: veces[d], v: t / Math.max(1, veces[d]), p: suma(mp, d, f) }; }) }));
  const dec = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
  const todas = filas.flatMap((c) => c.v), tope = Math.max(...todas.map((x) => x.v));
  if (!tope) return pintar("#g-mapa", cabeza("A qué horas entran"), nada("Se llena con las primeras visitas."));
  const pico = todas.find((x) => x.v === tope);
  const rango = (f) => `${hora(f)} a ${hora((f + 2) % 24)}`;
  const marcas = [];
  const rejilla = h("div", "mapa", h("span"), franjas.map((f) => h("span", "mapa__h", f % 6 === 0 ? hora(f) : "")),
    filas.flatMap((c) => [h("span", "mapa__d", h("span", "largo", c.n), h("span", "breve", c.n.slice(0, 3))), ...c.v.map((x) => {
      const el = h("i", `celda n${Math.ceil((x.v / tope) * 5)}`);
      marcas.push({ el, valor: `${dec(x.v)} ${x.v === 1 ? "visita" : "visitas"} en promedio`, texto: `${c.n}, ${rango(x.f)} · en ${plural(x.veces, "día", "días")}: ${plural(x.t, "visita", "visitas")} y ${plural(x.p, "pedido", "pedidos")}` });
      return el;
    })]));
  pintar("#g-mapa",
    cabeza("A qué horas entran", fin - desde >= 13 && (R.datos.sesiones || 0) >= 150
      ? `Buen rato para publicar: el ${pico.dia.toLowerCase()} de ${rango(pico.f)} es cuando más entran.`
      : "Visitas promedio. Aún es pronto para decir a qué hora publicar.",
      h("div", { class: "escala", "aria-hidden": "true" }, "Menos", [0, 1, 2, 3, 4, 5].map((n) => h("i", `celda n${n}`)), "Más")),
    conTabla(interactivo(rejilla, marcas, "Visitas promedio por día de la semana y hora", 12), ["Día", ...franjas.map(hora)], filas.map((c) => [c.n, ...c.v.map((x) => dec(x.v))])));
}

/* ---------- pedidos ---------- */
const ESTADO = { pendiente: "Por confirmar", vendido: "Vendido", perdido: "No se vendió" };
const estadoDe = (p) => p.e || "pendiente";
let filtro = "", hasta = 20, buscaPedido = "", todos = null; // todos: pedidos del último año, se piden al buscar
const abiertos = new Set(), fallos = {}; // fallos: cambios que no se pudieron guardar
let ultimo = null, marcadoEn = 0;

async function guardarEstado(p, estado, valor) {
  if (modoEjemplo) {
    const { e, v, ...nuevo } = p;
    if (estado !== "pendiente") nuevo.e = estado;
    if (estado === "vendido" && valor !== p.total) nuevo.v = valor;
    guardarEjemplo(nuevo);
    return nuevo;
  }
  let r;
  try {
    r = await fetch("/api/pedido", { method: "POST", headers: { "x-panel-clave": clave, "content-type": "application/json" }, body: JSON.stringify({ mes: p.f.slice(0, 7), codigo: p.c, estado, valor }) });
  } catch { throw new Error("No hay conexión y el pedido no cambió. Revisa tu internet e intenta de nuevo."); }
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.pedido) throw Object.assign(new Error(j?.error || "No se pudo guardar. Intenta de nuevo."), { clave: r.status === 401 });
  return j.pedido;
}
/* todos los pedidos del último año; si falla, se puede volver a intentar */
function pedirTodos() {
  if (todos) return todos;
  const esta = (todos = modoEjemplo ? Promise.resolve(pedidosEjemplo()) : fetch("/api/pedido", { headers: { "x-panel-clave": clave } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("error")))).then((j) => j.pedidos));
  esta.catch(() => { if (todos === esta) todos = null; });
  return esta;
}
/* pone el pedido cambiado en todo lo que ya está cargado; sumar ajusta las ventas de los meses vecinos */
function reemplazar(p, nuevo, sumar) {
  const mes = p.f.slice(0, 7), mismo = (x) => x.c === p.c;
  const cambiar = (l) => { const i = l.findIndex(mismo); if (i >= 0) l[i] = nuevo; };
  if (mes === R.mes) cambiar(R.datos.lista || []);
  else {
    R.pendientes = [...R.pendientes.filter((x) => !mismo(x)), ...(nuevo.e ? [] : [nuevo])].sort((x, y) => (x.f < y.f ? 1 : -1));
    const vendido = (x) => (x.e === "vendido" ? valorFinal(x) : 0), mas = sumar ? vendido(nuevo) - vendido(p) : 0;
    const enHistoria = R.historia?.find((x) => x.mes === mes), dia = mes === R.anterior?.mes && R.anterior.dias[p.f.slice(0, 10)];
    if (enHistoria) enHistoria.vendido = (enHistoria.vendido || 0) + mas;
    if (dia) dia.vendido = (dia.vendido || 0) + mas;
  }
  if (todos) todos = todos.then((l) => l.map((x) => (mismo(x) ? nuevo : x)));
}
/* guarda y vuelve a pintar; se puede deshacer en el aviso o en la línea "Último cambio" de la lista */
async function marcar(p, estado, valor, boton, deshacer = true) {
  const alEmpezar = R, antes = { e: estadoDe(p), v: valorFinal(p) };
  $$("#l-pedidos .pedido-acc button, #l-pedidos .rapido, #aviso button, .ultimo button").forEach((b) => { b.disabled = true; });
  if (boton) boton.textContent = "Guardando…";
  delete fallos[p.c];
  let nuevo;
  try { nuevo = await guardarEstado(p, estado, valor); } catch (e) {
    if (!R) return;
    if (e.clave) { olvidarClave(); reiniciar(); return mostrarAcceso(`La clave cambió y ${p.c} no se guardó. Entra de nuevo.`); }
    fallos[p.c] = { texto: e.message, valor };
    abiertos.add(p.c);
    ir(); await pintado;
    $(`[data-c="${p.c}"] .pedido-acc [type="submit"]`)?.focus();
    return avisar(`${p.c} no se guardó`);
  }
  if (!R) return; // salió del panel mientras guardaba
  reemplazar(p, nuevo, R === alEmpezar);
  abiertos.delete(p.c);
  const texto = { vendido: `${p.c} vendido por ${pesos(valorFinal(nuevo))}`, perdido: `${p.c} no se vendió`, pendiente: `${p.c} quedó por confirmar` }[estado];
  const volver = deshacer ? (e) => marcar(nuevo, antes.e, antes.v, e.currentTarget, false) : null;
  ultimo = volver && { texto, volver };
  ir(); await pintado;
  marcadoEn = performance.now();
  if (!$('[data-vista="pedidos"]').hidden) ($(`[data-c="${p.c}"] summary`) || $(`[data-filtro="${filtro}"]`))?.focus({ preventScroll: true });
  avisar(texto, volver);
}
/* el aviso espera mientras tenga encima el mouse o el foco */
let tAviso, plazo = 0;
const aviso = $("#aviso");
function quitarAviso() { clearTimeout(tAviso); plazo = 0; aviso.classList.remove("ver"); aviso.replaceChildren(); }
const correr = () => { clearTimeout(tAviso); if (plazo) tAviso = setTimeout(quitarAviso, plazo); };
function avisar(texto, deshacer, fijo = false) {
  aviso.replaceChildren(h("span", null, texto), deshacer ? h("button", { type: "button", onclick: deshacer }, "Deshacer") : "");
  aviso.classList.add("ver");
  plazo = fijo ? 0 : deshacer ? 15000 : 7000;
  correr();
}
for (const ev of ["pointerenter", "focusin"]) aviso.addEventListener(ev, () => clearTimeout(tAviso));
for (const ev of ["pointerleave", "focusout"]) aviso.addEventListener(ev, correr);

async function copiarCodigo(c) {
  try { await navigator.clipboard.writeText(c); avisar(`Copiaste ${c}. Pégalo en el buscador de WhatsApp.`); }
  catch { avisar(`No se pudo copiar. El código es ${c}.`); }
}

function accionesPedido(p) {
  if (!p.c) return null;
  const est = estadoDe(p);
  const campo = h("input", { type: "text", inputmode: "numeric", class: "campo num", id: `v-${p.c}`, autocomplete: "off" });
  const fallo = fallos[p.c];
  campo.value = num(fallo?.valor ?? valorFinal(p));
  const texto = est === "vendido" ? "Guardar valor" : "Marcar como vendido";
  const enviar = h("button", { type: "submit", class: "pbtn pbtn--fuerte" }, texto);
  const alerta = h("p", { class: "pedido-acc__alerta", id: `a-${p.c}`, role: "alert" }, fallo?.texto || "");
  let revisado = null; // valor raro que ya se preguntó
  const avisarValor = (t, boton = texto) => {
    alerta.textContent = t; enviar.textContent = boton;
    if (t) { campo.setAttribute("aria-invalid", "true"); campo.setAttribute("aria-describedby", alerta.id); }
    else { campo.removeAttribute("aria-invalid"); campo.removeAttribute("aria-describedby"); }
  };
  campo.addEventListener("input", () => {
    const d = campo.value.replace(/\D/g, "").slice(0, 8);
    campo.value = d ? num(+d) : "";
    revisado = null; avisarValor("");
  });
  const vender = (e) => {
    e.preventDefault();
    const valor = +campo.value.replace(/\D/g, "");
    if (!valor) { avisarValor("Escribe cuánto te pagaron. Si no te compraron, toca “No se vendió”."); return campo.focus(); }
    if ((valor < p.total / 2 || valor > p.total * 2) && valor !== revisado && valor !== p.v) {
      revisado = valor;
      return avisarValor(`El pedido era de ${pesos(p.total)}. ¿Seguro que quedó en ${pesos(valor)}?`, `Sí, guardar ${pesos(valor)}`);
    }
    marcar(p, "vendido", valor, enviar);
  };
  return h("form", { class: "pedido-acc", onsubmit: vender },
    h("div", null, h("label", { for: campo.id }, "Valor final"), campo),
    enviar,
    est !== "perdido" && h("button", { type: "button", class: "pbtn", onclick: (e) => marcar(p, "perdido", undefined, e.currentTarget) }, "No se vendió"),
    est !== "pendiente" && h("button", { type: "button", class: "pbtn", onclick: (e) => marcar(p, "pendiente", undefined, e.currentTarget) }, "Volver a por confirmar"),
    alerta,
    h("p", "ayuda", "Cámbialo si hubo descuento o ajustaron el pedido. No incluyas el envío."));
}

let pintado = null; // la búsqueda espera a los demás meses; quien mueva el foco espera esto
function verPedidos() {
  const L = [...(R.datos.lista || [])].reverse(), V = resumenVentas(L);
  filtro ||= V.pendientes + R.pendientes.length ? "pendiente" : "todos";
  const espera = (p) => {
    const n = estadoDe(p) === "pendiente" ? Math.floor((Date.now() - new Date(p.f + ":00-05:00")) / 864e5) : 0;
    return n > 0 && h("b", "espera-dias", `Hace ${plural(n, "día", "días")}`);
  };
  const fecha = (f) => new Date(f).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short", ...(f.slice(0, 4) !== hoyBogota().slice(0, 4) && { year: "numeric" }) });
  const reloj = (f) => new Date(f).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, "\u00a0");
  const linea = (i) => `${i.cant} × ${nombre(i.id)}${i.op ? ` (${i.op})` : ""}`;
  const unidades = (p) => p.items.reduce((s, i) => s + i.cant, 0);
  const cuantos = { todos: L.length, pendiente: V.pendientes + R.pendientes.length, vendido: V.ventas, perdido: V.perdidos };

  const fila = (p) => {
    const est = estadoDe(p);
    const det = h("details", { open: abiertos.has(p.c), ontoggle: (e) => abiertos[e.target.open ? "add" : "delete"](p.c) },
      h("summary", null,
        h("span", "pedidos__f", h("b", null, p.c || "—"), h("small", null, `${fecha(p.f)}, ${reloj(p.f)}`, espera(p))),
        h("span", "pedidos__r", p.items.map((i) => nombre(i.id)).join(", ")),
        h("span", `estado estado--${est}`, ESTADO[est]),
        h("b", "num pedidos__t", pesos(est === "vendido" ? valorFinal(p) : p.total))),
      h("div", "pedidos__det",
        h("ul", "pedidos__i", p.items.map((i) => h("li", null, foto(i.id), linea(i)))),
        p.c && h("button", { type: "button", class: "pbtn copiar", onclick: () => copiarCodigo(p.c) }, ico("copiar"), "Copiar código"),
        p.v != null && h("p", "ayuda", `Pidió por ${pesos(p.total)} y quedó en ${pesos(p.v)}.`),
        accionesPedido(p)));
    return h("li", { "data-c": p.c }, det, est === "pendiente" && p.c && h("button", { type: "button", class: "pbtn rapido", "aria-label": `Marcar vendido ${p.c} por ${pesos(p.total)}`, onclick: (e) => {
      if (performance.now() - marcadoEn < 600) return; // un doble toque no debe marcar el pedido que subió a este lugar
      marcar(p, "vendido", p.total, e.currentTarget);
    } }, ico("check"), "Marcar vendido"));
  };

  const caja = h("div"), cuenta = h("p", { class: "ayuda", role: "status" });
  const ul = (l) => l.length > 0 && h("ul", "pedidos", l.map(fila));
  const mostrar = (ver, ...extra) => caja.replaceChildren(...[
    ul(ver.slice(0, hasta)),
    ver.length > hasta && h("button", { type: "button", class: "pbtn", onclick: () => { hasta += 20; mostrar(ver, ...extra); } }, `Ver más (${num(ver.length - hasta)})`),
    ...extra].filter(Boolean));
  let vuelta = 0;
  const buscar = async () => {
    const turno = ++vuelta;
    // sirve pegar el código, el mensaje completo de WhatsApp o escribir un producto
    const q = sinTildes(buscaPedido.match(/c[oó]digo:\s*([a-z0-9]{5})/i)?.[1] || buscaPedido).trim(), palabras = q.split(/\s+/);
    let todo = null;
    if (!modoEjemplo) cuenta.textContent = "Buscando…";
    try { todo = await pedirTodos(); } catch {}
    if (turno !== vuelta) return; // ya escribió otra cosa
    const base = [...(todo || [...L, ...R.pendientes])].sort((x, y) => (x.f < y.f ? 1 : -1));
    const porCodigo = base.filter((p) => p.c?.toLowerCase() === q);
    const ver = porCodigo.length ? porCodigo : base.filter((p) => {
      const t = sinTildes([p.c, ...p.items.map((i) => `${nombre(i.id)} ${i.op || ""}`)].join(" "));
      return palabras.every((w) => t.includes(w));
    });
    if (porCodigo.length === 1) abiertos.add(porCodigo[0].c);
    cuenta.textContent = `${ver.length ? plural(ver.length, "pedido", "pedidos") : "Ningún pedido"} ${todo ? "en el último año" : "en lo que ya está cargado"}.`;
    const reintentar = !todo && h("p", "ayuda", "No pudimos revisar los demás meses. ", h("button", { type: "button", class: "pbtn", onclick: () => { pintado = buscar(); } }, "Reintentar"));
    mostrar(ver, !ver.length && nada("Revisa el código: son 5 letras o números, como aparecen en el mensaje."), reintentar);
  };
  const llenar = () => {
    filtros.hidden = !!buscaPedido.trim() || !(L.length + R.pendientes.length);
    cuenta.hidden = !buscaPedido.trim();
    if (buscaPedido.trim()) { pintado = buscar(); return; }
    vuelta++; pintado = null;
    cuenta.hidden = filtro !== "pendiente" || cuantos.pendiente < 2;
    cuenta.textContent = "De todos los meses. Primero los que llevan más tiempo esperando.";
    const ver = filtro === "pendiente" ? [...L.filter((p) => !p.e), ...R.pendientes].sort((x, y) => (x.f < y.f ? -1 : 1)) : L.filter((p) => filtro === "todos" || estadoDe(p) === filtro);
    if (ver.length) return mostrar(ver);
    caja.replaceChildren(nada(filtro === "pendiente" ? "Estás al día: no hay pedidos por confirmar." : L.length
      ? { vendido: "Aún no marcas ventas este mes.", perdido: "Ningún pedido marcado así." }[filtro]
      : R.datos.pedidos ? "La lista empieza con los pedidos que lleguen desde esta versión del panel." : "Todavía no hay pedidos este mes."));
  };
  const buscador = h("input", { type: "search", class: "campo campo--busca", placeholder: "Código o producto", "aria-label": "Buscar pedido por código o producto", autocomplete: "off", autocapitalize: "characters", spellcheck: "false",
    onfocus: () => { pedirTodos().catch(() => {}); }, oninput: (e) => { buscaPedido = e.target.value; hasta = 20; llenar(); } });
  buscador.value = buscaPedido;
  const filtros = h("div", { class: "filtro", role: "group", "aria-label": "Filtrar pedidos" }, Object.entries({ pendiente: "Por confirmar", todos: "Todos", vendido: "Vendidos", perdido: "No se vendieron" }).map(([k, t]) =>
    h("button", { type: "button", "data-filtro": k, "aria-pressed": String(k === filtro), onclick: () => {
      filtro = k; hasta = 20;
      $$("[data-filtro]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filtro === k)));
      llenar();
    } }, t, h("span", "num", num(cuantos[k])))));
  llenar();
  pintar("#l-pedidos", cabeza("Enviados a WhatsApp", "Cada mensaje de WhatsApp trae el código de su pedido. Pégalo aquí para encontrarlo.",
    L.length > 0 && botonCsv(() => [["Código", "Fecha", "Hora", "Estado", "Productos", "Unidades", "Total enviado", "Valor final"],
      ...L.map((p) => [p.c || "", p.f.slice(0, 10), p.f.slice(11), ESTADO[estadoDe(p)], p.items.map(linea).join(", "), unidades(p), p.total, p.e === "vendido" ? valorFinal(p) : ""])], "pedidos")),
    buscador, filtros, ultimo && h("p", "ultimo", h("span", null, `Último cambio: ${ultimo.texto}.`), h("button", { type: "button", class: "enlace", onclick: ultimo.volver }, "Deshacer")), cuenta, caja);
}

/* ---------- catálogo ---------- */
function verCatalogo() {
  const T = Object.entries(CAT), av = R.recientes?.avisos || {}, vistas = R.recientes?.vistas || {};
  const editar = (id) => `/admin/#/collections/productos/entries/${encodeURIComponent(id)}`;
  const grupo = (titulo, ayuda, lista, pie, id) => h("div", { class: "tarj", id }, cabeza(`${titulo} (${lista.length})`, ayuda), lista.length
    ? h("ul", "lista-foto", lista.map(([id, p]) => h("li", null, foto(id), h("span", null, p.n, h("small", null, p.c, pie && ` · ${pie(id)}`)), h("a", { class: "enlace", href: editar(id), "aria-label": `Editar ${p.n}` }, "Editar"))))
    : nada("Ninguno."));
  const agotados = T.filter(([, p]) => p.a).sort((a, b) => (av[b[0]] || 0) - (av[a[0]] || 0) || (vistas[b[0]] || 0) - (vistas[a[0]] || 0));
  const sinF = T.filter(([, p]) => !p.f), sinD = T.filter(([, p]) => !p.d);
  $("#salud").replaceChildren(
    h("div", "kpis kpis--tres",
      kpi("Productos en la tienda", num(T.length), h("p", "cambio", `${num(T.length - agotados.length)} disponibles`)),
      kpi("Agotados", num(agotados.length), h("p", "cambio", "No se pueden pedir")),
      kpi("Con foto", `${num(T.length - sinF.length)} de ${num(T.length)}`, h("p", "cambio", sinF.length ? `Faltan ${num(sinF.length)}` : "Completo"))),
    h("div", "dos",
      grupo("Agotados", "Primero los que más piden de vuelta, este mes y el pasado.", agotados, (id) => (av[id] ? plural(av[id], "aviso", "avisos") : plural(vistas[id] || 0, "vista", "vistas")), "g-agotados"),
      grupo("Sin foto", "No aparecen en la tienda. Toca Editar y sube la foto en vertical.", sinF, null, "g-sin-foto"),
      sinD.length > 0 && grupo("Sin descripción", "Cuenta tamaño, aroma o para qué sirve.", sinD)),
    h("p", "centro", h("a", { class: "pbtn pbtn--fuerte", href: "/admin/" }, "Editar productos")));
}

/* ---------- descargar para Excel ---------- */
function botonCsv(filas, archivo) {
  // comillas dobles, y apóstrofo ante = + - @ para que Excel no lo lea como fórmula
  const celda = (c) => (typeof c === "number" ? c : `"${String(c).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`);
  const bajar = () => {
    const url = URL.createObjectURL(new Blob(["﻿" + filas().map((f) => f.map(celda).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    h("a", { href: url, download: `glousi-${archivo}-${R.mes}${modoEjemplo ? "-ejemplo" : ""}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return h("button", { type: "button", class: "pbtn", onclick: bajar }, ico("bajar"), "Descargar para Excel");
}

/* ---------- navegación y carga ---------- */
const VISTAS = { resumen: ["Resumen", verResumen], productos: ["Productos", verProductos], visitas: ["Visitas", verVisitas], pedidos: ["Pedidos", verPedidos], catalogo: ["Agotados y fotos", verCatalogo] };
function ir(porEnlace) {
  const v = VISTAS[location.hash.slice(1)] ? location.hash.slice(1) : "resumen";
  $$("[data-vista]").forEach((s) => { s.hidden = s.dataset.vista !== v; });
  $$("[data-ir]").forEach((a) => (a.dataset.ir === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("#titulo").textContent = VISTAS[v][0];
  $("#caja-mes").hidden = v === "catalogo";
  ocultarGlobo();
  VISTAS[v][1]();
  const faltan = (R.datos.lista || []).filter((p) => !p.e).length + R.pendientes.length, n = $("#n-pedidos");
  n.hidden = !faltan;
  n.replaceChildren(faltan > 99 ? "99+" : num(faltan), h("span", "sr", " por confirmar"));
  $("#sin-antes").hidden = !["resumen", "visitas"].includes(v) || Object.keys(R.anterior?.dias || {}).length > 0;
  cerrarMas();
  const meta = porEnlace && destino && $(destino);
  destino = "";
  if (!porEnlace) return;
  if (!meta) { scrollTo(0, 0); return $("#titulo").focus({ preventScroll: true }); }
  const t = meta.querySelector("h2");
  t.tabIndex = -1; t.focus({ preventScroll: true });
  meta.scrollIntoView({ block: "start" });
}
/* una sola pantalla a la vez: acceso, espera o tablero */
const pantalla = (id) => ["acceso", "espera", "tablero"].forEach((x) => { $("#" + x).hidden = x !== id; });
function mostrarAcceso(msg = "") {
  quitarAviso(); pantalla("acceso");
  $("#acceso-error").textContent = msg;
  $("#clave").setAttribute("aria-invalid", String(!!msg));
  $("#clave").focus();
}
function mostrarEspera(titulo, texto = "", acciones = false) {
  pantalla("espera");
  $("#espera-titulo").textContent = titulo; $("#espera-texto").textContent = texto; $("#espera-acc").hidden = !acciones;
}
let turnoCarga = 0, control = null;
async function iniciar(mes = "", desdeForm = false) {
  if (!clave && !modoEjemplo) return mostrarAcceso();
  // si piden otro mes antes de que llegue este, solo cuenta el último
  const turno = ++turnoCarga;
  control?.abort(); control = new AbortController();
  const cont = $("#contenido"), entrar = $("#entrar"), primera = !R;
  cont.classList.add("cargando"); cont.setAttribute("aria-busy", "true");
  if (desdeForm) { entrar.disabled = true; entrar.textContent = "Entrando…"; } else if (primera) mostrarEspera("Cargando tu tienda…");
  const lento = setTimeout(() => {
    if (!primera) avisar(`Cargando ${fechaMes(mes, { month: "long" })}…`, null, true);
    else if (!desdeForm) mostrarEspera("Está tardando más de lo normal", "Puede ser tu conexión. Seguimos intentando.", true);
  }, primera ? 8000 : 300);
  try {
    const r = await cargar(mes, control.signal);
    if (turno !== turnoCarga) return;
    R = r; R.datos ||= {}; R.pendientes ||= [];
    todos = null;
    if (!modoEjemplo) try { localStorage.setItem(CLAVE, clave); } catch {}
    $("#fallo").hidden = true;
    const meses = [...new Set([R.mes, hoyBogota().slice(0, 7), ...R.meses])].sort().reverse();
    $("#mes").replaceChildren(...meses.map((m) => h("option", { value: m, selected: m === R.mes }, fechaMes(m, { month: "long", year: "numeric" }))));
    pantalla("tablero"); $("#ejemplo").hidden = !modoEjemplo;
    if (!primera) quitarAviso();
    ir();
  } catch (e) {
    if (turno !== turnoCarga) return;
    if (e.clave) { olvidarClave(); reiniciar(); mostrarAcceso(e.message); }
    else if (R) {
      quitarAviso();
      pintar("#fallo", h("span", null, e.message), h("button", { type: "button", class: "pbtn", onclick: () => iniciar(mes) }, "Reintentar"));
      $("#fallo").hidden = false; $("#mes").value = R.mes;
    } else if (desdeForm) mostrarAcceso(e.message);
    else mostrarEspera("No pudimos cargar tu panel", e.message, true);
  } finally {
    clearTimeout(lento);
    if (turno === turnoCarga) {
      cont.classList.remove("cargando"); cont.removeAttribute("aria-busy");
      entrar.disabled = false; entrar.textContent = "Entrar";
    }
  }
}
function olvidarClave() { clave = ""; try { localStorage.removeItem(CLAVE); } catch {} }
function reiniciar() {
  modoEjemplo = false; R = null; todos = null; ultimo = null; buscaPedido = ""; filtro = ""; abiertos.clear();
  history.replaceState(null, "", location.pathname);
}
function salirDelPanel() { turnoCarga++; control?.abort(); olvidarClave(); reiniciar(); $("#clave").value = ""; mostrarAcceso(); }

$("#acceso-form").addEventListener("submit", (e) => { e.preventDefault(); reiniciar(); clave = $("#clave").value; iniciar("", true); });
$("#ver-clave").addEventListener("click", (e) => {
  const ver = $("#clave").type === "password";
  $("#clave").type = ver ? "text" : "password";
  e.currentTarget.textContent = ver ? "Ocultar" : "Mostrar";
  e.currentTarget.setAttribute("aria-label", ver ? "Ocultar clave" : "Mostrar clave");
});
$("#ver-ejemplo").addEventListener("click", () => { modoEjemplo = true; iniciar(); });
$("#salir-ejemplo").addEventListener("click", () => { reiniciar(); iniciar(); });
$("#reintentar").addEventListener("click", () => iniciar());
$("#otra-clave").addEventListener("click", salirDelPanel);
$("#mes").addEventListener("change", (e) => iniciar(e.target.value));

/* salir borra la clave de este equipo: se pregunta una vez */
const salir = $("#salir");
function preguntarSalir(si) { salir.dataset.seguro = si ? "1" : ""; salir.querySelector("span").textContent = si ? "¿Seguro? Salir" : "Salir"; }
salir.addEventListener("click", () => {
  if (!modoEjemplo && !salir.dataset.seguro) return preguntarSalir(true);
  cerrarMas(); salirDelPanel();
});
salir.addEventListener("blur", () => preguntarSalir(false));
/* menú "Más" del celular */
const mas = $("#mas"), menu = $("#menu-mas");
function cerrarMas() { mas.setAttribute("aria-expanded", "false"); menu.classList.remove("abierto"); preguntarSalir(false); }
mas.addEventListener("click", () => {
  const abrir = mas.getAttribute("aria-expanded") !== "true";
  cerrarMas();
  if (abrir) { mas.setAttribute("aria-expanded", "true"); menu.classList.add("abierto"); }
});
addEventListener("keydown", (e) => { if (e.key === "Escape" && mas.getAttribute("aria-expanded") === "true") { cerrarMas(); mas.focus(); } });
addEventListener("click", (e) => { if (!e.target.closest("#mas, #menu-mas")) cerrarMas(); });

addEventListener("hashchange", () => R && ir(true));
iniciar();

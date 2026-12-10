/* Glousi: catálogo, pedido y envío por WhatsApp. */
import { claveDe, estadoDeProducto } from "../lib/inventario.js";
import { sonar, alternarSonido, sonidoActivo } from "./sonidos.js";
const { tienda, productos } = JSON.parse(document.getElementById("datos").textContent);
const porId = new Map(productos.map((p) => [p.id, p]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const REDUCIR = matchMedia("(prefers-reduced-motion: reduce)").matches;
const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO").replace(/,/g, ".");
const sinTildes = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* ---------- estadísticas (anónimas) ---------- */
// en los equipos con la clave del panel guardada solo se registran los pedidos: lo demás es la dueña mirando
let esDuena = false;
try { esDuena = !!localStorage.getItem("glousi_panel"); } catch {}
function registrar(evento) {
  if (esDuena) {
    if (evento.t !== "pedido") return;
    evento = { ...evento, u: 0 };
  }
  try {
    const cuerpo = JSON.stringify(evento);
    if (!navigator.sendBeacon?.("/api/registrar", new Blob([cuerpo], { type: "application/json" }))) {
      fetch("/api/registrar", { method: "POST", body: cuerpo, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
    }
  } catch {}
}

// 1 solo la primera vez que esta visita da el paso (para el embudo del panel)
function primera(paso) {
  try {
    const k = "glousi_paso_" + paso;
    if (sessionStorage.getItem(k)) return 0;
    sessionStorage.setItem(k, "1");
    return 1;
  } catch { return 0; }
}
function origen() {
  const pista = `${new URLSearchParams(location.search).get("utm_source") || ""} ${document.referrer} ${navigator.userAgent}`.toLowerCase();
  if (/instagram/.test(pista)) return "instagram";
  if (/tiktok|bytedance|musical_ly/.test(pista)) return "tiktok";
  if (/whatsapp|wa\.me/.test(pista)) return "whatsapp";
  if (/facebook|fb\.com|fban|fbav/.test(pista)) return "facebook";
  if (/(^|[ /.])google\./.test(pista) || /utm_source=google/i.test(location.search)) return "google";
  return document.referrer && !document.referrer.startsWith(location.origin) ? "otro" : "directo";
}
if (primera("visita")) {
  registrar({ t: "visita", u: 1, origen: origen(), equipo: matchMedia("(pointer: coarse)").matches || innerWidth < 760 ? "movil" : "computador" });
}

/* ---------- pedido guardado ---------- */
const CLAVE = "glousi_pedido_v1";
let pedido = [];
try { pedido = JSON.parse(localStorage.getItem(CLAVE)) || []; } catch {}
pedido = pedido.filter((l) => porId.has(l.id) && !porId.get(l.id).agotado && l.cant > 0);

const precioDe = (p, opcion) => p.opciones.find((o) => o.nombre === opcion)?.precio ?? p.precio;
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(pedido)); } catch {} };

/* unidades: solo llega lo agotado y lo que está por acabarse; lo demás no tiene límite */
let quedan = {};
const tope = (id, opcion = "") => quedan[claveDe(id, opcion)] ?? 99;
const enPedido = (id, opcion = "") => pedido.find((x) => x.id === id && x.opcion === opcion)?.cant || 0;
const soloQuedan = (n) => (n > 0 ? `${n === 1 ? "Solo queda" : "Solo quedan"} ${n}` : "Se acaba de agotar");

// dice si se pudo agregar: cuando quedan pocas, no deja pedir más de las que hay
function agregar(id, lineas = [["", 1]]) {
  for (const [opcion, n] of lineas) {
    const ya = enPedido(id, opcion), max = tope(id, opcion);
    if (max < 99 && ya + n > max) { avisar((opcion ? `${opcion}: ` : "") + (ya ? `${soloQuedan(max)} y ya ${ya === 1 ? "está" : "están"} en tu pedido` : soloQuedan(max))); return false; }
  }
  for (const [opcion, n] of lineas) {
    const l = pedido.find((x) => x.id === id && x.opcion === opcion);
    if (l) l.cant = Math.min(99, l.cant + n);
    else { // las opciones de un mismo producto quedan juntas
      const ultima = pedido.findLastIndex((x) => x.id === id);
      pedido.splice(ultima < 0 ? pedido.length : ultima + 1, 0, { id, opcion, cant: n });
    }
  }
  const cant = Math.min(99, lineas.reduce((s, [, n]) => s + n, 0));
  guardar(); pintarPedido();
  sonar("agregar");
  registrar({ t: "agregar", id, cant, u: primera("agregar") });
  return true;
}
function cambiar(i, delta) {
  sonar(delta < 0 ? "quitar" : "elegir");
  pedido[i].cant += delta;
  if (pedido[i].cant <= 0) pedido.splice(i, 1);
  guardar(); pintarPedido();
}
const totalPedido = () => pedido.reduce((s, l) => s + precioDe(porId.get(l.id), l.opcion) * l.cant, 0);
const unidades = () => pedido.reduce((s, l) => s + l.cant, 0);

/* código del pedido: va en el mensaje de WhatsApp y en el panel, para encontrar el chat */
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nuevoCodigo = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => LETRAS[n % 32]).join("");
const CLAVE_COD = "glousi_codigo_v1";
let codigo = null; // { c, firma }: la firma dice con qué contenido se envió
try { codigo = JSON.parse(localStorage.getItem(CLAVE_COD)); } catch {}
const firma = (lineas) => JSON.stringify(lineas.map((l) => [l.id, l.opcion, l.cant]));
// el mismo pedido conserva su código; si cambia después de enviarlo, es uno nuevo
function codigoDe(lineas) {
  if (!codigo?.c || (codigo.firma && codigo.firma !== firma(lineas))) guardarCodigo({ c: nuevoCodigo() });
  return codigo.c;
}
function guardarCodigo(x) { codigo = x; try { localStorage.setItem(CLAVE_COD, JSON.stringify(x)); } catch {} }

function mensaje(lineas, cod) {
  let total = 0;
  const grupos = new Map(); // varias opciones del mismo producto van bajo un solo nombre
  for (const l of lineas) grupos.set(l.id, [...(grupos.get(l.id) || []), l]);
  const filas = [...grupos].map(([id, ls]) => {
    const p = porId.get(id), sub = ls.reduce((s, l) => s + precioDe(p, l.opcion) * l.cant, 0);
    total += sub;
    if (ls.length === 1) return `• ${ls[0].cant} × ${p.nombre}${ls[0].opcion ? ` (${ls[0].opcion})` : ""}: ${pesos(sub)}`;
    return `• ${ls.reduce((s, l) => s + l.cant, 0)} × ${p.nombre}: ${pesos(sub)}\n${ls.map((l) => `   ${l.cant} ${l.opcion}`).join("\n")}`;
  });
  return `¡Hola Glousi! Quiero hacer este pedido:\n\n${filas.join("\n")}\n\nTotal: ${pesos(total)} (sin envío)\nCódigo: ${cod}\n\n¿Me confirman disponibilidad y envío?`;
}
function registrarPedido(lineas, c) {
  const items = lineas.map((l) => ({ id: l.id, cant: l.cant, op: l.opcion, sub: precioDe(porId.get(l.id), l.opcion) * l.cant }));
  registrar({ t: "pedido", c, u: primera("pedido"), total: items.reduce((s, i) => s + i.sub, 0), items });
}
const enlaceWa = (texto) => `https://wa.me/${tienda.whatsapp}?text=${encodeURIComponent(texto)}`;

/* ---------- pintar bolsa ---------- */
const bolsa = $("#abrir-bolsa"), bolsaN = $("#bolsa-n"), barra = $("#barra-pedido");
function pintarPedido() {
  const n = unidades(), total = totalPedido();
  bolsaN.textContent = n; bolsaN.hidden = n === 0;
  bolsa.setAttribute("aria-label", `Ver mi pedido, ${n} ${n === 1 ? "producto" : "productos"}`);
  barra.hidden = n === 0;
  $("#barra-n").textContent = n; $("#barra-total").textContent = pesos(total);
  $("#pedido-total").textContent = pesos(total);
  $("#pedido-vacio").hidden = n > 0; $("#pedido-pie").hidden = n === 0;
  $("#pedido-enviar").href = n ? enlaceWa(mensaje(pedido, codigoDe(pedido))) : "#";

  const lista = $("#pedido-lista");
  lista.replaceChildren(...pedido.map((l, i) => {
    const p = porId.get(l.id), max = tope(l.id, l.opcion), lleno = l.cant >= max;
    const li = document.createElement("li");
    li.className = "linea";
    li.innerHTML = `
      ${p.foto ? `<img src="${p.foto}" alt="" width="64" height="80">` : `<span class="mini">${(p.nombre.match(/\d+/) || ["K"])[0]}</span>`}
      <div><p class="linea__nombre"></p>${l.opcion ? `<p class="linea__opc"></p>` : ""}<span class="linea__precio num">${pesos(precioDe(p, l.opcion) * l.cant)}</span>${lleno && max < 99 ? `<p class="linea__quedan">${soloQuedan(max)}</p>` : ""}</div>
      <div class="contador">
        <button type="button" data-d="-1" aria-label="Quitar uno">${icono(l.cant === 1 ? "basura" : "menos")}</button>
        <output class="num">${l.cant}</output>
        <button type="button" data-d="1" aria-label="Agregar uno"${lleno ? " disabled" : ""}>${icono("mas")}</button>
      </div>`;
    $(".linea__nombre", li).textContent = p.nombre;
    if (l.opcion) $(".linea__opc", li).textContent = l.opcion;
    $$("[data-d]", li).forEach((b) => b.addEventListener("click", () => cambiar(i, +b.dataset.d)));
    return li;
  }));
}
function icono(n) {
  const d = { mas: '<path d="M12 5.5v13M5.5 12h13"/>', menos: '<path d="M5.5 12h13"/>', basura: '<path d="M5 7h14M10 7V5h4v2M7 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4L17 7"/>' }[n];
  return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

/* ---------- avisos ---------- */
let tAviso;
function avisar(t, dura = 2200) {
  const a = $("#aviso"); a.textContent = t; a.classList.add("ver");
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove("ver"), dura);
}

/* ---------- calcomanía que vuela ---------- */
function volar(origen) {
  if (REDUCIR || !origen) { pegar(); return; }
  const img = origen.querySelector("img");
  const a = origen.getBoundingClientRect();
  const destino = (barra.hidden || getComputedStyle(barra).display === "none" ? bolsa : barra).getBoundingClientRect();
  const v = document.createElement("div");
  v.className = "volando";
  if (img) v.innerHTML = `<img src="${img.currentSrc || img.src}" alt="">`;
  else v.style.background = "var(--chicle)";
  Object.assign(v.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
  document.body.appendChild(v);
  const dx = destino.left + destino.width / 2 - (a.left + a.width / 2);
  const dy = destino.top + destino.height / 2 - (a.top + a.height / 2);
  const anim = v.animate([
    { transform: "translate(0,0) rotate(0) scale(1)", opacity: 1 },
    { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 80}px) rotate(-14deg) scale(.7)`, opacity: 1, offset: 0.45 },
    { transform: `translate(${dx}px, ${dy}px) rotate(12deg) scale(.12)`, opacity: 0.6 },
  ], { duration: 700, easing: "cubic-bezier(.5,0,.3,1)" });
  anim.onfinish = () => { v.remove(); pegar(); };
}
function pegar() { bolsa.classList.remove("pega"); void bolsa.offsetWidth; bolsa.classList.add("pega"); }

/* ---------- ficha de producto ---------- */
const ficha = $("#ficha");
let actual = null, cantidad = 1, codigoSolo = "", buscaOpcion = "";
let elegidas = new Map(); // opción → unidades; se pueden elegir varias a la vez
const hayOpciones = () => actual.opciones.length > 0;
const lineasFicha = () => (hayOpciones() ? [...elegidas] : [["", cantidad]]);
// cuántas más se pueden pedir de una opción
const libres = (op = "") => Math.min(99, tope(actual.id, op)) - enPedido(actual.id, op);
function abrirFicha(id) {
  const p = porId.get(id); if (!p) return;
  actual = p; elegidas = new Map(); cantidad = 1; buscaOpcion = "";
  $("#ficha-foto").innerHTML = p.foto
    ? `<img src="${p.foto}" alt="" class="${p.ajuste === "contener" ? "foto--contener" : ""}" style="--enfoque:${p.enfoque}" width="256" height="320">`
    : `<span class="sinfoto"><span class="sinfoto__n">${(p.nombre.match(/(\d+) productos/) || [, "Kit"])[1]}</span><span class="sinfoto__t">productos<br>en un kit</span></span>`;
  $("#ficha-foto img")?.setAttribute("alt", p.nombre);
  $("#ficha-cat").textContent = p.categoria;
  $("#ficha-nombre").textContent = p.nombre;
  $("#ficha-desc").textContent = p.descripcion;
  const fs = $("#ficha-opciones"); fs.classList.remove("falta");
  fs.hidden = !hayOpciones() || p.agotado;
  $("#ficha-cuantas").textContent = `(${p.opciones.length})`;
  $("#ficha-busca").hidden = p.opciones.length < 9;
  $("#ficha-q").value = "";
  pintarOpciones();
  $(".ficha__acciones").hidden = p.agotado;
  $(".ficha__acciones").classList.toggle("ficha__acciones--fija", hayOpciones());
  $(".ficha__acciones .contador").hidden = hayOpciones();
  $("#ficha-solo").hidden = p.agotado;
  $("#ficha-aviso").hidden = !p.agotado;
  $("#ficha-avisame").href = enlaceWa(`¡Hola Glousi! ¿Me avisan cuando vuelva ${p.nombre}?`);
  pintarFicha();
  ficha.showModal();
  $(".ficha__caja").scrollTop = 0;
  sonar("abrir");
  registrar({ t: "ver", id, u: primera("ver") });
}
/* una fila por opción; primero la que venía buscando, y las agotadas al final */
function pintarOpciones() {
  const p = actual, distintos = new Set(p.opciones.map((x) => x.precio ?? p.precio)).size > 1;
  const buscadas = sinTildes(q).split(/\s+/).filter((w) => w && !sinTildes(`${p.nombre} ${p.categoria} ${p.descripcion}`).includes(w));
  const lugar = (o) => (tope(p.id, o.nombre) === 0 ? 2 : buscadas.length && buscadas.every((w) => sinTildes(o.nombre).includes(w)) ? 0 : 1);
  const filtro = sinTildes(buscaOpcion).split(/\s+/).filter(Boolean);
  const ver = p.opciones.filter((o) => filtro.every((w) => sinTildes(o.nombre).includes(w))).sort((a, b) => lugar(a) - lugar(b));
  $("#ficha-nada").hidden = ver.length > 0;
  $("#ficha-lista").replaceChildren(...ver.map((o) => {
    const li = document.createElement("li"), max = tope(p.id, o.nombre), ya = enPedido(p.id, o.nombre);
    li.className = "opcion"; li.classList.toggle("opcion--buscada", lugar(o) === 0);
    li.innerHTML = `<div><span class="opcion__n"></span><small></small></div>`;
    $(".opcion__n", li).textContent = o.nombre;
    $("small", li).textContent = max === 0 ? "Agotada" : [distintos && pesos(o.precio ?? p.precio), max < 99 && soloQuedan(max), ya && `${ya} en tu pedido`].filter(Boolean).join(" · ");
    if (max === 0) { li.classList.add("opcion--agotada"); return li; }
    const c = document.createElement("div"); c.className = "contador";
    c.innerHTML = `<button type="button" data-d="-1">${icono("menos")}</button><output class="num"></output><button type="button" data-d="1">${icono("mas")}</button>`;
    const [menos, mas] = $$("button", c);
    menos.setAttribute("aria-label", `Quitar ${o.nombre}`); mas.setAttribute("aria-label", `Agregar ${o.nombre}`);
    const pintarN = () => {
      const n = elegidas.get(o.nombre) || 0;
      $("output", c).textContent = n || ""; c.classList.toggle("contador--cero", !n); li.classList.toggle("opcion--elegida", n > 0);
      menos.disabled = !n; mas.disabled = n >= libres(o.nombre);
    };
    const mover = (d) => {
      const n = Math.max(0, Math.min(libres(o.nombre), (elegidas.get(o.nombre) || 0) + d));
      if (n) elegidas.set(o.nombre, n); else elegidas.delete(o.nombre);
      $("#ficha-opciones").classList.remove("falta"); sonar(d > 0 ? "elegir" : "quitar");
      pintarN(); pintarFicha();
      if (!n && d < 0) mas.focus();
    };
    menos.addEventListener("click", () => mover(-1)); mas.addEventListener("click", () => mover(1));
    pintarN(); li.append(c);
    return li;
  }));
}
$("#ficha-q").addEventListener("input", (e) => { buscaOpcion = e.target.value; pintarOpciones(); });
function pintarFicha() {
  const p = actual, lineas = lineasFicha(), n = lineas.reduce((s, [, c]) => s + c, 0), total = lineas.reduce((s, [op, c]) => s + precioDe(p, op) * c, 0);
  const max = tope(p.id), ya = enPedido(p.id), nota = $("#ficha-quedan");
  nota.hidden = p.agotado || hayOpciones() || max === 99;
  nota.textContent = soloQuedan(max) + (ya ? `. Ya ${ya === 1 ? "tienes 1" : `tienes ${ya}`} en tu pedido` : "");
  $("#ficha-mas").disabled = cantidad >= libres();
  $("#ficha-agregar").disabled = !hayOpciones() && libres() < 1;
  const el = $("#ficha-precio"), precios = p.opciones.map((o) => o.precio ?? p.precio);
  el.classList.toggle("agotado", p.agotado);
  el.textContent = p.agotado ? "Agotado" : hayOpciones() ? (new Set(precios).size > 1 ? "desde " : "") + pesos(Math.min(...precios)) : pesos(total);
  $("#ficha-cant").textContent = cantidad;
  $("#ficha-agregar").textContent = hayOpciones() && n ? `Agregar ${n} · ${pesos(total)}` : n > 1 ? `Agregar ${n} al pedido` : "Agregar al pedido";
  codigoSolo = nuevoCodigo();
  $("#ficha-solo").href = n ? enlaceWa(mensaje(lineas.map(([opcion, cant]) => ({ id: p.id, opcion, cant })), codigoSolo)) : "#";
}
$("#ficha-avisame").addEventListener("click", () => registrar({ t: "avisame", id: actual.id }));
$("#ficha-menos").addEventListener("click", () => { cantidad = Math.max(1, cantidad - 1); pintarFicha(); sonar("quitar"); });
$("#ficha-mas").addEventListener("click", () => { cantidad = Math.max(1, Math.min(libres(), cantidad + 1)); pintarFicha(); sonar("elegir"); });
function faltaOpcion() {
  if (!hayOpciones() || elegidas.size) return false;
  const fs = $("#ficha-opciones"); fs.classList.remove("falta"); void fs.offsetWidth; fs.classList.add("falta");
  if (buscaOpcion) { buscaOpcion = ""; $("#ficha-q").value = ""; pintarOpciones(); }
  fs.scrollIntoView({ block: "start", behavior: REDUCIR ? "auto" : "smooth" });
  $('[data-d="1"]:not(:disabled)', fs)?.focus({ preventScroll: true });
  return true;
}
$("#ficha-agregar").addEventListener("click", () => {
  if (faltaOpcion()) return;
  if (!agregar(actual.id, lineasFicha())) { pintarOpciones(); return pintarFicha(); }
  const origen = $("#ficha-foto"), n = elegidas.size;
  ficha.close();
  volar(origen.querySelector("img") ? origen : null);
  avisar(n > 1 ? `${n} opciones de ${actual.nombre} van en tu pedido` : `${actual.nombre} va en tu pedido`);
});
$("#ficha-solo").addEventListener("click", (e) => {
  if (faltaOpcion()) { e.preventDefault(); return; }
  sonar("enviar");
  registrarPedido(lineasFicha().map(([opcion, cant]) => ({ id: actual.id, opcion, cant })), codigoSolo);
});

/* ---------- abrir/cerrar diálogos ---------- */
const hojaPedido = $("#pedido");
const abrirPedido = () => { hojaPedido.showModal(); sonar("abrir"); };
bolsa.addEventListener("click", abrirPedido);
barra.addEventListener("click", abrirPedido);
$$("dialog").forEach((d) => {
  d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-cerrar]")) d.close(); });
  d.addEventListener("cancel", () => sonar("cerrar"));
  d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-cerrar]")) sonar("cerrar"); });
});
$("#pedido-enviar").addEventListener("click", () => {
  sonar("enviar");
  registrarPedido(pedido, codigo.c);
  guardarCodigo({ c: codigo.c, firma: firma(pedido) });
});
$("#pedido-vaciar").addEventListener("click", () => { pedido = []; guardar(); pintarPedido(); sonar("quitar"); });
$$("[data-grupo]").forEach((a) => a.addEventListener("click", () => registrar({ t: "grupo" })));

/* ---------- clics en tarjetas ---------- */
document.addEventListener("click", (e) => {
  const ver = e.target.closest("[data-ver]");
  if (ver && !ver.classList.contains("movido")) { abrirFicha(ver.dataset.ver); return; }
  const mas = e.target.closest("[data-agregar]");
  if (mas) {
    const p = porId.get(mas.dataset.agregar);
    if (p.opciones.length) { abrirFicha(p.id); return; }
    if (!agregar(p.id)) return;
    volar(mas.closest(".tarjeta, .estante__item, .foco__slide, .abanico__carta")?.querySelector(".tarjeta__foto, .estante__foto, .foco__foto"));
    mas.classList.add("listo"); setTimeout(() => mas.classList.remove("listo"), 900);
    avisar(`${p.nombre} va en tu pedido`);
  }
});

/* ---------- filtros ---------- */
const tarjetas = $$(".tarjeta"), rejilla = $("#rejilla");
const ordenOriginal = [...tarjetas];
let cat = "", q = "", orden = "";
// cuenta la búsqueda cuando la persona deja de escribir
let tBusca, ultimaBusca = "";
function contarBusqueda(n) {
  clearTimeout(tBusca);
  const t = q.toLowerCase();
  if (n < 0 || t.length < 3 || t === ultimaBusca) return; // con categoría elegida, "sin resultados" no es confiable
  tBusca = setTimeout(() => { ultimaBusca = t; registrar({ t: "buscar", q: t, n }); }, 1500);
}
const PAGINA = 24;
let tipo = "", hasta = PAGINA;
const base = new Map(), tonos = new Map(), textoOpc = new Map(); // se preparan una vez: con cientos de productos se nota al escribir
for (const p of productos) {
  base.set(p.id, sinTildes(`${p.nombre} ${p.categoria} ${p.descripcion}`));
  tonos.set(p.id, p.opciones.map((o) => sinTildes(o.nombre)));
}
for (const t of tarjetas) textoOpc.set(t.dataset.id, $(".tarjeta__opc", t)?.textContent);
/* "Lip gloss Kiss" y "Gloss sandía" son del mismo tipo: gloss */
const tipoDe = new Map(productos.map((p) => [p.id, p.nombre.split(/\s+/).find((w) => w.length > 2 && !/^(lip|body|mini|kit)$/i.test(w))?.toLowerCase() || ""]));
function pintarTipos() {
  const caja = $("#tipos"), cuenta = {};
  for (const p of productos) if (p.categoria === cat) cuenta[tipoDe.get(p.id)] = (cuenta[tipoDe.get(p.id)] || 0) + 1;
  const grupos = Object.entries(cuenta).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 12);
  caja.hidden = grupos.length < 2;
  if (caja.hidden) { tipo = ""; return; }
  caja.replaceChildren(...grupos.map(([t, n]) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "tipo"; b.setAttribute("aria-pressed", String(t === tipo));
    b.textContent = t[0].toUpperCase() + t.slice(1);
    b.append(Object.assign(document.createElement("span"), { className: "num", textContent: n }));
    b.addEventListener("click", () => { tipo = tipo === t ? "" : t; sonar("elegir"); $$(".tipo", caja).forEach((x) => x.setAttribute("aria-pressed", String(x === b && !!tipo))); filtrar(); });
    return b;
  }));
}
function filtrar(nuevo = true) {
  if (nuevo) hasta = PAGINA;
  const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
  let disp = 0;
  const pasan = new Set();
  for (const t of tarjetas) {
    const p = porId.get(t.dataset.id), sueltas = palabras.filter((w) => !base.get(p.id).includes(w)), ops = tonos.get(p.id);
    if ((cat && p.categoria !== cat) || (tipo && tipoDe.get(p.id) !== tipo) || !sueltas.every((w) => ops.some((o) => o.includes(w)))) continue;
    pasan.add(t); if (!p.agotado) disp++;
    const opc = $(".tarjeta__opc", t); // si la búsqueda dio con un tono, decir cuál
    if (opc) {
      const i = sueltas.length ? ops.findIndex((o) => sueltas.every((w) => o.includes(w))) : -1;
      opc.textContent = i < 0 ? textoOpc.get(p.id) : `${p.opciones[i].nombre}${ops.length > 1 ? ` y ${ops.length - 1} más` : ""}`;
    }
  }
  const visibles = pasan.size;
  let lista = [...ordenOriginal];
  const pr = (t) => (t.dataset.precio ? +t.dataset.precio : Infinity);
  if (orden === "menor") lista.sort((a, b) => pr(a) - pr(b));
  if (orden === "mayor") lista.sort((a, b) => (b.dataset.precio ? +b.dataset.precio : -1) - (a.dataset.precio ? +a.dataset.precio : -1));
  if (orden === "az") lista.sort((a, b) => a.dataset.nombre.localeCompare(b.dataset.nombre, "es"));
  // agotados siempre al final
  lista.sort((a, b) => (a.dataset.agotado ? 1 : 0) - (b.dataset.agotado ? 1 : 0));
  let puesto = 0;
  for (const t of lista) t.hidden = !pasan.has(t) || ++puesto > hasta;
  rejilla.append(...lista);
  contarBusqueda(cat ? -1 : visibles);
  $("#vacio").hidden = visibles > 0;
  const faltan = visibles - hasta;
  $("#ver-mas").hidden = faltan <= 0;
  $("#ver-mas").textContent = `Ver ${Math.min(PAGINA, faltan)} más`;
  $("#conteo").textContent = visibles === productos.length ? `${disp} disponibles de ${visibles}` : `${visibles} ${visibles === 1 ? "producto" : "productos"}${q ? ` para “${q}”` : ""}`;
}
$("#ver-mas").addEventListener("click", () => {
  const n = hasta; hasta += PAGINA; filtrar(false);
  $$(".tarjeta:not([hidden]) .tarjeta__foto", rejilla)[n]?.focus({ preventScroll: true });
});
filtrar();
$$(".pestana").forEach((b) => b.addEventListener("click", () => {
  cat = b.dataset.cat; sonar("elegir");
  $$(".pestana").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  tipo = ""; pintarTipos(); filtrar();
}));
const qInput = $("#q");
qInput.addEventListener("input", () => { q = qInput.value.trim(); filtrar(); });
$("#orden").addEventListener("change", (e) => { orden = e.target.value; filtrar(); });
$("#buscador-portada").addEventListener("submit", (e) => {
  e.preventDefault();
  q = $("#q-portada").value.trim(); qInput.value = q; filtrar();
  $("#catalogo").scrollIntoView({ behavior: REDUCIR ? "auto" : "smooth" });
});
$("#limpiar").addEventListener("click", () => {
  q = ""; cat = ""; qInput.value = ""; $("#q-portada").value = "";
  $$(".pestana").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.cat === "")));
  tipo = ""; pintarTipos(); filtrar();
});

/* ---------- inventario ---------- */
for (const p of productos) p.fijo = p.agotado; // marcado en el editor o sin precio
const preciosHtml = new Map();
function pintarAgotado(p) {
  $$(`[data-agregar="${p.id}"]`).forEach((b) => {
    b.disabled = p.agotado;
    const suelto = b.closest(".estante__item"); // los antojitos agotados no se muestran
    if (suelto) suelto.hidden = p.agotado;
  });
  const t = tarjetas.find((x) => x.dataset.id === p.id), precio = t?.querySelector(".precio");
  if (!t) return;
  if (!preciosHtml.has(p.id)) preciosHtml.set(p.id, precio.innerHTML);
  t.dataset.agotado = p.agotado ? "1" : "";
  precio.classList.toggle("precio--agotado", p.agotado);
  if (p.agotado) precio.textContent = "Agotado"; else precio.innerHTML = preciosHtml.get(p.id);
  const nuevo = t.querySelector(".holo");
  if (nuevo) nuevo.hidden = p.agotado;
}
/* quita del pedido lo que ya no hay y lo dice una sola vez */
function ajustarPedido() {
  if (codigo?.firma && codigo.firma === firma(pedido)) return; // ya lo envió: esas unidades son las suyas
  const fuera = [], menos = [];
  pedido = pedido.filter((l) => {
    const p = porId.get(l.id), max = p.agotado ? 0 : tope(l.id, l.opcion);
    const n = p.nombre + (l.opcion ? ` (${l.opcion})` : "");
    if (max < 1) { fuera.push(n); return false; }
    if (l.cant > max) { l.cant = max; menos.push(n); }
    return true;
  });
  if (fuera.length + menos.length) {
    guardar();
    const decir = (x) => x.slice(0, 2).join(", ") + (x.length > 2 ? ` y ${x.length - 2} más` : "");
    avisar([fuera.length && `Ya no hay ${decir(fuera)}. ${fuera.length === 1 ? "Lo quitamos" : "Los quitamos"} de tu pedido`, menos.length && `Ajustamos ${decir(menos)} a lo que queda`].filter(Boolean).join(". "), 6000);
  }
  pintarPedido();
}
let revisado = 0;
async function revisarInventario() {
  revisado = Date.now();
  try {
    const r = await fetch("/api/existencias");
    if (!r.ok) return;
    quedan = await r.json();
  } catch { return; } // sin respuesta la tienda funciona igual que siempre
  let cambio = false;
  for (const p of productos) {
    const ahora = p.fijo || estadoDeProducto(p.id, p.opciones.map((o) => o.nombre), quedan).cero;
    if (ahora !== p.agotado) { p.agotado = ahora; pintarAgotado(p); cambio = true; }
  }
  if (cambio) filtrar(false);
  if (ficha.open) { pintarOpciones(); pintarFicha(); }
  ajustarPedido();
}
revisarInventario();
// al volver a la pestaña después de un rato, mirar otra vez
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - revisado > 120000) revisarInventario(); });

/* ---------- cabecera sólida al bajar ---------- */
const cabecera = $("#cabecera"), portada = $(".portada");
new IntersectionObserver(([e]) => cabecera.classList.toggle("solida", !e.isIntersecting), { rootMargin: "-80px 0px 0px 0px" }).observe(portada);

/* ---------- categorías redondas ---------- */
$$("[data-ir-cat]").forEach((b) => b.addEventListener("click", () => {
  $(`.pestana[data-cat="${b.dataset.irCat}"]`)?.click();
  $("#catalogo").scrollIntoView({ behavior: REDUCIR ? "auto" : "smooth" });
}));

/* ---------- sorpréndeme ---------- */
const sorpresa = $("#sorpresa"), mazo = $("#sorpresa-mazo");
let elegido = null, recientes = [];
function sacarCarta() {
  const candidatos = productos.filter((p) => !p.agotado && p.foto);
  let opciones = candidatos.filter((p) => !recientes.includes(p.id));
  if (!opciones.length) { recientes = []; opciones = candidatos; }
  elegido = opciones[Math.floor(Math.random() * opciones.length)];
  recientes = [...recientes.slice(-8), elegido.id];
  const vieja = mazo.querySelector(".carta:not(.sale)");
  if (vieja) { vieja.classList.add("sale"); setTimeout(() => vieja.remove(), REDUCIR ? 0 : 450); }
  const carta = document.createElement("div");
  carta.className = "carta entra";
  carta.style.setProperty("--g", (Math.random() * 8 - 4).toFixed(1) + "deg");
  carta.innerHTML = `<img src="${elegido.foto}" alt="" style="object-position:${elegido.enfoque}" width="256" height="320"><p class="carta__nombre"></p><span class="precio num"></span>`;
  carta.querySelector("img").alt = elegido.nombre;
  carta.querySelector(".carta__nombre").textContent = elegido.nombre;
  const varios = new Set(elegido.opciones.map((o) => o.precio).filter(Boolean)).size > 1;
  carta.querySelector(".precio").textContent = (varios ? "desde " : "") + pesos(Math.min(elegido.precio, ...elegido.opciones.map((o) => o.precio || elegido.precio)));
  mazo.append(carta);
}
$("#abrir-sorpresa").addEventListener("click", () => {
  mazo.replaceChildren(); recientes = [];
  sorpresa.showModal(); sacarCarta(); sonar("dado");
  registrar({ t: "ver", id: elegido.id, u: primera("ver") });
});
$("#sorpresa-otro").addEventListener("click", () => { sacarCarta(); sonar("carta"); registrar({ t: "ver", id: elegido.id, u: primera("ver") }); });
$("#sorpresa-quiero").addEventListener("click", () => {
  const p = elegido;
  if (p.opciones.length) { sorpresa.close(); abrirFicha(p.id); return; }
  const va = agregar(p.id);
  if (va) volar(mazo.querySelector(".carta:not(.sale)"));
  sorpresa.close();
  if (va) avisar(`${p.nombre} va en tu pedido`);
});

/* ---------- carrusel destacado ---------- */
const foco = $("#foco");
if (foco) {
  const slides = $$(".foco__slide", foco), minis = $$(".foco__mini", foco);
  const tema = $("#tema");
  const INTERVALO = 4500;
  let actualI = 0, reloj = null, pausadoUsuario = REDUCIR, pausadoHover = false, focoActivo = false;
  foco.style.setProperty("--intervalo", INTERVALO + "ms");

  function pintarColor(i) {
    const f = slides[i].dataset.fondo;
    if (!focoActivo) return;
    document.documentElement.style.setProperty("--foco", f);
    if (tema && !cabecera.classList.contains("solida")) tema.content = getComputedStyle(portada).backgroundColor;
  }
  function ir(i, manual = false) {
    i = (i + slides.length) % slides.length;
    if (i === actualI && !manual) return;
    const viejo = slides[actualI];
    viejo.classList.remove("activo"); viejo.classList.add("sale"); viejo.setAttribute("aria-hidden", "true");
    $$("button", viejo).forEach((b) => (b.tabIndex = -1));
    setTimeout(() => viejo.classList.remove("sale"), 700);
    const nuevo = slides[i];
    nuevo.classList.remove("sale"); nuevo.classList.add("activo"); nuevo.removeAttribute("aria-hidden");
    $$("button", nuevo).forEach((b) => (b.tabIndex = 0));
    minis.forEach((m, k) => m.setAttribute("aria-selected", String(k === i)));
    // reinicia la barra de progreso
    const barra = $(".foco__barra", minis[i]); barra.style.display = "none"; void barra.offsetWidth; barra.style.display = "";
    minis[i].scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    actualI = i;
    pintarColor(i);
    programar();
  }
  function programar() {
    clearTimeout(reloj);
    if (!focoActivo) return;
    const pausado = pausadoUsuario || pausadoHover;
    foco.classList.toggle("pausado", pausado);
    if (!pausado) reloj = setTimeout(() => ir(actualI + 1), INTERVALO);
  }
  // pausar al pasar el mouse o con el teclado dentro
  foco.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { pausadoHover = true; programar(); } });
  foco.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { pausadoHover = false; programar(); } });
  foco.addEventListener("focusin", () => { pausadoHover = true; programar(); });
  foco.addEventListener("focusout", (e) => { if (!foco.contains(e.relatedTarget)) { pausadoHover = false; programar(); } });
  $("#foco-sig").addEventListener("click", () => ir(actualI + 1, true));
  $("#foco-ant").addEventListener("click", () => ir(actualI - 1, true));
  minis.forEach((m) => m.addEventListener("click", () => ir(+m.dataset.ir, true)));
  const pausa = $("#foco-pausa");
  pausa.setAttribute("aria-pressed", String(pausadoUsuario));
  pausa.setAttribute("aria-label", pausadoUsuario ? "Reproducir" : "Pausar");
  pausa.addEventListener("click", () => {
    pausadoUsuario = !pausadoUsuario;
    pausa.setAttribute("aria-pressed", String(pausadoUsuario));
    pausa.setAttribute("aria-label", pausadoUsuario ? "Reproducir" : "Pausar");
    programar();
  });
  // deslizar con el dedo
  const escena = $("#foco-escena");
  let x0 = null, y0 = 0;
  escena.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  escena.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) ir(actualI + (dx < 0 ? 1 : -1), true);
    x0 = null;
  });
  // no gastar batería cuando no se ve
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) clearTimeout(reloj); else programar(); }).observe(foco);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearTimeout(reloj); else programar(); });
  window.iniciarFoco = () => { focoActivo = true; pintarColor(actualI); programar(); };
  window.pararFoco = () => { focoActivo = false; clearTimeout(reloj); };
}

/* ---------- estilos de portada: abanico + selector ---------- */
const portadaEl = $("#portada");
const abanicoEl = $("#abanico");
let relojAbanico = null;
if (abanicoEl) {
  const cartas = $$(".abanico__carta", abanicoEl);
  const n = cartas.length;
  let orden = cartas.map((_, i) => i); // orden[pos] = índice de carta
  function ubicar() {
    orden.forEach((ci, pos) => {
      const c = cartas[ci];
      const lado = pos === 0 ? 0 : pos % 2 ? -1 : 1;
      c.style.setProperty("--lado", lado);
      c.style.setProperty("--paso", Math.ceil(pos / 2));
      c.style.zIndex = String(20 - pos);
      c.tabIndex = pos === 0 ? 0 : -1;
    });
  }
  function barajar() {
    const frente = cartas[orden[0]];
    frente.classList.remove("barajar"); void frente.offsetWidth; frente.classList.add("barajar");
    setTimeout(() => { orden = [...orden.slice(1), orden[0]]; ubicar(); }, REDUCIR ? 0 : 280);
  }
  let encima = false;
  abanicoEl.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { encima = true; sonar("carta"); } });
  abanicoEl.addEventListener("pointerleave", () => { encima = false; });
  window.iniciarAbanico = () => {
    clearInterval(relojAbanico);
    if (!REDUCIR) relojAbanico = setInterval(() => { if (!encima && !document.hidden) barajar(); }, 3000);
  };
  window.pararAbanico = () => clearInterval(relojAbanico);
  ubicar();
}

function aplicarEstilo(v) {
  portadaEl.dataset.hero = v;
  $$("#selector [data-estilo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.estilo === v)));
  if (v === "foco") { window.iniciarFoco?.(); } else { window.pararFoco?.(); document.documentElement.style.removeProperty("--foco"); }
  if (v === "abanico") window.iniciarAbanico?.(); else window.pararAbanico?.();
  $("#burbujas").querySelectorAll(".burbuja").forEach((b) => (b.tabIndex = v === "burbujas" ? 0 : -1));
}
// vista previa: /?opciones muestra el selector para comparar estilos
const params = new URLSearchParams(location.search);
if (params.has("opciones") || params.has("portada")) {
  const sel = $("#selector"); sel.hidden = false;
  $$("[data-estilo]", sel).forEach((b) => b.addEventListener("click", () => {
    aplicarEstilo(b.dataset.estilo);
    try { sessionStorage.setItem("glousi_portada", b.dataset.estilo); } catch {}
  }));
  let guardado = params.get("portada");
  try { guardado ||= sessionStorage.getItem("glousi_portada"); } catch {}
  if (guardado && $(`[data-estilo="${guardado}"]`, sel)) aplicarEstilo(guardado);
  else aplicarEstilo(portadaEl.dataset.hero);
} else {
  aplicarEstilo(portadaEl.dataset.hero);
}

/* ---------- botón de sonido ---------- */
const botonSonido = $("#sonido");
function pintarSonido() {
  const on = sonidoActivo();
  botonSonido.setAttribute("aria-pressed", String(on));
  botonSonido.setAttribute("aria-label", on ? "Silenciar sonidos" : "Activar sonidos");
  botonSonido.title = on ? "Silenciar sonidos" : "Activar sonidos";
}
botonSonido.addEventListener("click", () => { alternarSonido(); pintarSonido(); });
pintarSonido();

pintarPedido();
filtrar();

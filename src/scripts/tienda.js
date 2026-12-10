/* Glousi: catálogo, pedido y envío por WhatsApp. */
const { tienda, productos } = JSON.parse(document.getElementById("datos").textContent);
const porId = new Map(productos.map((p) => [p.id, p]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const REDUCIR = matchMedia("(prefers-reduced-motion: reduce)").matches;
const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO").replace(/,/g, ".");
const sinTildes = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* ---------- estadísticas (anónimas) ---------- */
function registrar(evento) {
  try {
    const cuerpo = JSON.stringify(evento);
    if (!navigator.sendBeacon?.("/api/registrar", new Blob([cuerpo], { type: "application/json" }))) {
      fetch("/api/registrar", { method: "POST", body: cuerpo, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
    }
  } catch {}
}

/* ---------- pedido guardado ---------- */
const CLAVE = "glousi_pedido_v1";
let pedido = [];
try { pedido = JSON.parse(localStorage.getItem(CLAVE)) || []; } catch {}
pedido = pedido.filter((l) => porId.has(l.id) && !porId.get(l.id).agotado && l.cant > 0);

const precioDe = (p, opcion) => p.opciones.find((o) => o.nombre === opcion)?.precio ?? p.precio;
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(pedido)); } catch {} };

function agregar(id, opcion = "", cant = 1) {
  const l = pedido.find((x) => x.id === id && x.opcion === opcion);
  if (l) l.cant = Math.min(99, l.cant + cant);
  else pedido.push({ id, opcion, cant });
  guardar(); pintarPedido();
  registrar({ t: "agregar", id, cant });
}
function cambiar(i, delta) {
  pedido[i].cant += delta;
  if (pedido[i].cant <= 0) pedido.splice(i, 1);
  guardar(); pintarPedido();
}
const totalPedido = () => pedido.reduce((s, l) => s + precioDe(porId.get(l.id), l.opcion) * l.cant, 0);
const unidades = () => pedido.reduce((s, l) => s + l.cant, 0);

function mensaje(lineas) {
  let total = 0;
  const filas = lineas.map((l) => {
    const p = porId.get(l.id);
    const sub = precioDe(p, l.opcion) * l.cant;
    total += sub;
    return `• ${l.cant} × ${p.nombre}${l.opcion ? ` (${l.opcion})` : ""}: ${pesos(sub)}`;
  });
  return `¡Hola Glousi! Quiero hacer este pedido:\n\n${filas.join("\n")}\n\nTotal: ${pesos(total)} (sin envío)\n\n¿Me confirman disponibilidad y envío?`;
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
  $("#pedido-enviar").href = n ? enlaceWa(mensaje(pedido)) : "#";

  const lista = $("#pedido-lista");
  lista.replaceChildren(...pedido.map((l, i) => {
    const p = porId.get(l.id);
    const li = document.createElement("li");
    li.className = "linea";
    li.innerHTML = `
      ${p.foto ? `<img src="${p.foto}" alt="" width="64" height="80">` : `<span class="mini">${(p.nombre.match(/\d+/) || ["K"])[0]}</span>`}
      <div><p class="linea__nombre"></p>${l.opcion ? `<p class="linea__opc"></p>` : ""}<span class="linea__precio num">${pesos(precioDe(p, l.opcion) * l.cant)}</span></div>
      <div class="contador">
        <button type="button" data-d="-1" aria-label="Quitar uno">${icono(l.cant === 1 ? "basura" : "menos")}</button>
        <output class="num">${l.cant}</output>
        <button type="button" data-d="1" aria-label="Agregar uno">${icono("mas")}</button>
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
function avisar(t) {
  const a = $("#aviso"); a.textContent = t; a.classList.add("ver");
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove("ver"), 2200);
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
let actual = null, opcionElegida = "", cantidad = 1;
function abrirFicha(id) {
  const p = porId.get(id); if (!p) return;
  actual = p; opcionElegida = ""; cantidad = 1;
  $("#ficha-foto").innerHTML = p.foto
    ? `<img src="${p.foto}" alt="" class="${p.ajuste === "contener" ? "foto--contener" : ""}" style="--enfoque:${p.enfoque}" width="256" height="320">`
    : `<span class="sinfoto"><span class="sinfoto__n">${(p.nombre.match(/(\d+) productos/) || [, "Kit"])[1]}</span><span class="sinfoto__t">productos<br>en un kit</span></span>`;
  $("#ficha-foto img")?.setAttribute("alt", p.nombre);
  $("#ficha-cat").textContent = p.categoria;
  $("#ficha-nombre").textContent = p.nombre;
  $("#ficha-desc").textContent = p.descripcion;
  const fs = $("#ficha-opciones"); fs.classList.remove("falta");
  fs.hidden = p.opciones.length === 0 || p.agotado;
  $("#ficha-chips").replaceChildren(...p.opciones.map((o) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.setAttribute("aria-pressed", "false");
    b.textContent = o.nombre;
    if (o.precio && new Set(p.opciones.map((x) => x.precio)).size > 1) {
      const s = document.createElement("small"); s.textContent = pesos(o.precio); b.append(s);
    }
    b.addEventListener("click", () => {
      opcionElegida = o.nombre; fs.classList.remove("falta");
      $$(".chip", fs).forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
      pintarFicha();
    });
    return b;
  }));
  $(".ficha__acciones").hidden = p.agotado;
  $("#ficha-solo").hidden = p.agotado;
  const aviso = $("#ficha-aviso");
  aviso.hidden = !p.agotado;
  aviso.textContent = "Por ahora está agotado. Escríbenos y te avisamos cuando vuelva.";
  pintarFicha();
  ficha.showModal();
  registrar({ t: "ver", id });
}
function pintarFicha() {
  const p = actual;
  const precio = p.agotado ? null : precioDe(p, opcionElegida);
  const el = $("#ficha-precio");
  el.classList.toggle("agotado", p.agotado);
  const varios = new Set(p.opciones.map((o) => o.precio).filter(Boolean)).size > 1;
  el.textContent = p.agotado ? "Agotado" : (varios && !opcionElegida ? "desde " + pesos(Math.min(...p.opciones.map((o) => o.precio || p.precio))) : pesos(precio * cantidad));
  $("#ficha-cant").textContent = cantidad;
  $("#ficha-agregar").textContent = cantidad > 1 ? `Agregar ${cantidad} al pedido` : "Agregar al pedido";
  $("#ficha-solo").href = enlaceWa(mensaje([{ id: p.id, opcion: opcionElegida, cant: cantidad }]));
}
$("#ficha-menos").addEventListener("click", () => { cantidad = Math.max(1, cantidad - 1); pintarFicha(); });
$("#ficha-mas").addEventListener("click", () => { cantidad = Math.min(99, cantidad + 1); pintarFicha(); });
function faltaOpcion() {
  if (actual.opciones.length && !opcionElegida) {
    const fs = $("#ficha-opciones"); fs.classList.remove("falta"); void fs.offsetWidth; fs.classList.add("falta");
    $(".chip", fs)?.focus();
    return true;
  }
  return false;
}
$("#ficha-agregar").addEventListener("click", () => {
  if (faltaOpcion()) return;
  agregar(actual.id, opcionElegida, cantidad);
  const origen = $("#ficha-foto");
  ficha.close();
  volar(origen.querySelector("img") ? origen : null);
  avisar(`${actual.nombre} va en tu pedido`);
});
$("#ficha-solo").addEventListener("click", (e) => {
  if (faltaOpcion()) { e.preventDefault(); return; }
  registrar({ t: "pedido", total: precioDe(actual, opcionElegida) * cantidad, items: [{ id: actual.id, cant: cantidad }] });
});

/* ---------- abrir/cerrar diálogos ---------- */
const hojaPedido = $("#pedido");
const abrirPedido = () => hojaPedido.showModal();
bolsa.addEventListener("click", abrirPedido);
barra.addEventListener("click", abrirPedido);
$$("dialog").forEach((d) => {
  d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-cerrar]")) d.close(); });
});
$("#pedido-enviar").addEventListener("click", () => {
  registrar({ t: "pedido", total: totalPedido(), items: pedido.map((l) => ({ id: l.id, cant: l.cant })) });
});
$("#pedido-vaciar").addEventListener("click", () => { pedido = []; guardar(); pintarPedido(); });
$$("[data-grupo]").forEach((a) => a.addEventListener("click", () => registrar({ t: "grupo" })));

/* ---------- clics en tarjetas ---------- */
document.addEventListener("click", (e) => {
  const ver = e.target.closest("[data-ver]");
  if (ver && !ver.classList.contains("movido")) { abrirFicha(ver.dataset.ver); return; }
  const mas = e.target.closest("[data-agregar]");
  if (mas) {
    const p = porId.get(mas.dataset.agregar);
    if (p.opciones.length) { abrirFicha(p.id); return; }
    agregar(p.id);
    volar(mas.closest(".tarjeta").querySelector(".tarjeta__foto"));
    mas.classList.add("listo"); setTimeout(() => mas.classList.remove("listo"), 900);
    avisar(`${p.nombre} va en tu pedido`);
  }
});

/* ---------- filtros ---------- */
const tarjetas = $$(".tarjeta"), rejilla = $("#rejilla");
const ordenOriginal = [...tarjetas];
let cat = "", q = "", orden = "";
function filtrar() {
  const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
  let visibles = 0, disp = 0;
  tarjetas.forEach((t) => {
    const p = porId.get(t.dataset.id);
    const texto = sinTildes(`${p.nombre} ${p.categoria} ${p.descripcion} ${p.opciones.map((o) => o.nombre).join(" ")}`);
    const ok = (!cat || p.categoria === cat) && palabras.every((w) => texto.includes(w));
    t.hidden = !ok;
    if (ok) { visibles++; if (!p.agotado) disp++; }
  });
  let lista = [...ordenOriginal];
  const pr = (t) => (t.dataset.precio ? +t.dataset.precio : Infinity);
  if (orden === "menor") lista.sort((a, b) => pr(a) - pr(b));
  if (orden === "mayor") lista.sort((a, b) => (b.dataset.precio ? +b.dataset.precio : -1) - (a.dataset.precio ? +a.dataset.precio : -1));
  if (orden === "az") lista.sort((a, b) => a.dataset.nombre.localeCompare(b.dataset.nombre, "es"));
  // agotados siempre al final
  lista.sort((a, b) => (a.dataset.agotado ? 1 : 0) - (b.dataset.agotado ? 1 : 0));
  rejilla.append(...lista);
  $("#vacio").hidden = visibles > 0;
  $("#conteo").textContent = visibles === productos.length ? `${disp} disponibles de ${visibles}` : `${visibles} ${visibles === 1 ? "producto" : "productos"}${q ? ` para “${q}”` : ""}`;
}
$$(".pestana").forEach((b) => b.addEventListener("click", () => {
  cat = b.dataset.cat;
  $$(".pestana").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  filtrar();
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
  filtrar();
});

/* ---------- cabecera sólida al bajar ---------- */
const cabecera = $("#cabecera"), portada = $(".portada");
new IntersectionObserver(([e]) => cabecera.classList.toggle("solida", !e.isIntersecting), { rootMargin: "-80px 0px 0px 0px" }).observe(portada);

/* ---------- calcomanías arrastrables de la portada ---------- */
let capa = 10;
$$(".calco").forEach((c) => {
  let x0 = 0, y0 = 0, px = 0, py = 0, movio = false, id = null;
  c.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    id = e.pointerId; movio = false; c.classList.remove("movido");
    x0 = e.clientX - px; y0 = e.clientY - py;
    c.setPointerCapture(id);
  });
  c.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    const nx = e.clientX - x0, ny = e.clientY - y0;
    if (!movio && Math.hypot(nx - px, ny - py) < 6) return;
    if (!movio) { movio = true; c.classList.add("arrastrando"); c.style.zIndex = ++capa; }
    px = nx; py = ny;
    c.style.setProperty("--x", px + "px"); c.style.setProperty("--y", py + "px");
  });
  const soltar = (e) => {
    if (e.pointerId !== id) return;
    id = null; c.classList.remove("arrastrando");
    if (movio) { c.classList.add("movido"); setTimeout(() => c.classList.remove("movido"), 0); }
  };
  c.addEventListener("pointerup", soltar);
  c.addEventListener("pointercancel", soltar);
});

pintarPedido();
filtrar();

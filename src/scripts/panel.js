const nombres = JSON.parse(document.getElementById("nombres").textContent);
const $ = (s) => document.querySelector(s);
const pesos = (n) => "$" + Math.round(n || 0).toLocaleString("es-CO").replace(/,/g, ".");
const CLAVE = "glousi_panel";
let clave = localStorage.getItem(CLAVE) || "";

async function cargar(mes = "") {
  const r = await fetch("/api/estadisticas" + (mes ? "?mes=" + mes : ""), { headers: { "x-panel-clave": clave } });
  const j = await r.json().catch(() => ({ error: "El panel no respondió. Intenta de nuevo." }));
  if (!r.ok) throw new Error(j.error || "Error");
  return j;
}

function mostrarAcceso(msg = "") {
  $("#tablero").hidden = true; $("#acceso").hidden = false;
  $("#acceso-error").textContent = msg; $("#clave").focus();
}

function ranking(el, pares, unidad) {
  el.replaceChildren();
  if (!pares.length) { el.innerHTML = '<li><span class="vacio-r">Sin datos todavía.</span></li>'; return; }
  for (const [id, v] of pares.slice(0, 8)) {
    const p = nombres[id] || { n: id, f: "" };
    const li = document.createElement("li");
    li.innerHTML = `${p.f ? `<img src="${p.f}" alt="" width="40" height="50">` : '<span class="mini"></span>'}<span class="n"></span><span class="v num">${v}<small> ${unidad}</small></span>`;
    li.querySelector(".n").textContent = p.n;
    el.append(li);
  }
}

function pintar({ mes, meses, datos: d }) {
  $("#acceso").hidden = true; $("#tablero").hidden = false;
  const sel = $("#mes");
  const lista = [...new Set([mes, ...meses])].sort().reverse();
  sel.replaceChildren(...lista.map((m) => {
    const o = document.createElement("option"); o.value = m;
    o.textContent = new Date(m + "-15").toLocaleDateString("es-CO", { month: "long", year: "numeric" });
    o.selected = m === mes; return o;
  }));
  const pedidos = d.pedidos || 0;
  $("#c-pedidos").textContent = pedidos;
  $("#c-valor").textContent = pesos(d.valor);
  $("#c-prom").textContent = pedidos ? pesos(d.valor / pedidos) : "—";
  $("#c-grupo").textContent = d.grupo || 0;

  const [a, m] = mes.split("-").map(Number);
  const nDias = new Date(a, m, 0).getDate();
  const dias = d.dias || {};
  const max = Math.max(1, ...Object.values(dias).map((x) => x.pedidos));
  $("#dias").replaceChildren(...Array.from({ length: nDias }, (_, i) => {
    const k = `${mes}-${String(i + 1).padStart(2, "0")}`;
    const v = dias[k]?.pedidos || 0;
    const li = document.createElement("li");
    li.title = `${i + 1}: ${v} pedidos, ${pesos(dias[k]?.valor)}`;
    li.innerHTML = `<div class="barra ${v ? "" : "cero"}" style="height:${(v / max) * 100}%"></div><span>${i + 1}</span>`;
    return li;
  }));
  $("#dias-vacio").hidden = pedidos > 0;

  const orden = (o) => Object.entries(o || {}).sort((x, y) => y[1] - x[1]);
  ranking($("#r-pedidos"), orden(d.pedidos_por_producto), "u.");
  ranking($("#r-vistos"), orden(d.vistas), "vistas");
  const pp = d.pedidos_por_producto || {};
  const opp = Object.entries(d.vistas || {}).filter(([id, v]) => v >= 5).map(([id, v]) => [id, v, (pp[id] || 0) / v]).sort((x, y) => x[2] - y[2] || y[1] - x[1]).map(([id, v]) => [id, v]);
  ranking($("#r-oportunidad"), opp, "vistas");
}

async function iniciar(mes) {
  if (!clave) return mostrarAcceso();
  try { pintar(await cargar(mes)); }
  catch (e) { if (/Clave/.test(e.message)) { localStorage.removeItem(CLAVE); clave = ""; } mostrarAcceso(e.message); }
}
$("#acceso").addEventListener("submit", (e) => { e.preventDefault(); clave = $("#clave").value; localStorage.setItem(CLAVE, clave); iniciar(); });
$("#mes").addEventListener("change", (e) => iniciar(e.target.value));
$("#salir").addEventListener("click", () => { localStorage.removeItem(CLAVE); clave = ""; mostrarAcceso(); });
iniciar();

/* Sonidos de Glousi: sintetizados con Web Audio, sin archivos que descargar.
   Suenan solo después de que la persona toca algo (regla de los navegadores)
   y se pueden silenciar con el botón de la cabecera. */
const CLAVE = "glousi_sonido";
let activo = true;
try { activo = localStorage.getItem(CLAVE) !== "off"; } catch {}
let ctx = null, salida = null, ruido = null;

function iniciar() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 4;
  salida = ctx.createGain(); salida.gain.value = 0.42;
  salida.connect(comp); comp.connect(ctx.destination);
  ruido = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = ruido.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

// nota con envolvente suave
function nota(frec, inicio, dur, { tipo = "sine", vol = 0.5, hasta = null, ataque = 0.006 } = {}) {
  const t = ctx.currentTime + inicio;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo; o.frequency.setValueAtTime(frec, t);
  if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(salida);
  o.start(t); o.stop(t + dur + 0.05);
}
// soplo de ruido filtrado (cartas, telas)
function soplo(inicio, dur, { desde = 2500, hasta = 900, vol = 0.25, q = 0.8 } = {}) {
  const t = ctx.currentTime + inicio;
  const s = ctx.createBufferSource(); s.buffer = ruido;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = q;
  f.frequency.setValueAtTime(desde, t); f.frequency.exponentialRampToValueAtTime(hasta, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(salida);
  s.start(t); s.stop(t + dur + 0.05);
}

const SONIDOS = {
  // burbuja que se pega en la bolsa + destello
  agregar() {
    nota(420, 0, 0.12, { tipo: "sine", vol: 0.5, hasta: 880 });
    nota(1318.5, 0.09, 0.22, { tipo: "triangle", vol: 0.22 });
    nota(1975.5, 0.15, 0.3, { tipo: "sine", vol: 0.14 });
  },
  quitar() { nota(520, 0, 0.14, { tipo: "sine", vol: 0.35, hasta: 260 }); },
  abrir() { nota(660, 0, 0.1, { vol: 0.22, hasta: 990 }); soplo(0, 0.18, { desde: 1800, hasta: 3800, vol: 0.08 }); },
  cerrar() { soplo(0, 0.16, { desde: 3200, hasta: 1200, vol: 0.07 }); },
  carta() { soplo(0, 0.12, { desde: 5200, hasta: 1800, vol: 0.12, q: 1.4 }); nota(240, 0.02, 0.05, { tipo: "triangle", vol: 0.06 }); },
  elegir() { nota(988, 0, 0.08, { tipo: "triangle", vol: 0.18 }); },
  dado() {
    for (let i = 0; i < 5; i++) nota(700 + Math.random() * 500, i * 0.055, 0.04, { tipo: "square", vol: 0.04 });
    nota(1046.5, 0.3, 0.18, { tipo: "triangle", vol: 0.22 });
    nota(1568, 0.38, 0.3, { tipo: "sine", vol: 0.16 });
  },
  enviar() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => nota(f, i * 0.08, 0.28, { tipo: "triangle", vol: 0.22 }));
    nota(2093, 0.34, 0.45, { tipo: "sine", vol: 0.1 });
  },
  activar() { nota(784, 0, 0.1, { tipo: "triangle", vol: 0.2 }); nota(1175, 0.08, 0.16, { tipo: "triangle", vol: 0.18 }); },
};

export function sonar(nombre) {
  if (!activo || !SONIDOS[nombre]) return;
  if (!iniciar()) return;
  if (ctx.state === "suspended") ctx.resume();
  try { SONIDOS[nombre](); } catch {}
}
export const sonidoActivo = () => activo;
export function alternarSonido() {
  activo = !activo;
  try { localStorage.setItem(CLAVE, activo ? "on" : "off"); } catch {}
  if (activo) sonar("activar");
  return activo;
}

// Calcula, al construir la página, un color de fondo a partir de cada foto destacada.
import sharp from "sharp";
import path from "node:path";

function rgbAHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

const cache = new Map();

/** Devuelve { fondo, hondo } en HSL. Si algo falla, el rosa de la marca. */
export async function colorDe(foto) {
  const porDefecto = { fondo: "hsl(330 100% 66%)", hondo: "hsl(330 80% 40%)" };
  if (!foto) return porDefecto;
  if (cache.has(foto)) return cache.get(foto);
  try {
    const ruta = path.join(process.cwd(), "public", foto.replace(/^\//, ""));
    const { data, info } = await sharp(ruta).resize(16, 16, { fit: "cover" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // promedio de tono ponderado por saturación (ignora blancos y grises)
    let x = 0, y = 0, peso = 0, sat = 0;
    for (let i = 0; i < info.width * info.height; i++) {
      const [h, s, l] = rgbAHsl(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
      const w = s * (1 - Math.abs(l - 0.5) * 1.6);
      if (w <= 0) continue;
      x += Math.cos((h * Math.PI) / 180) * w;
      y += Math.sin((h * Math.PI) / 180) * w;
      peso += w; sat += s * w;
    }
    if (peso < 1) { cache.set(foto, porDefecto); return porDefecto; }
    const h = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
    const s = Math.round(Math.min(92, Math.max(55, (sat / peso) * 100)));
    const res = { fondo: `hsl(${h} ${s}% 72%)`, hondo: `hsl(${h} ${Math.min(s, 75)}% 32%)` };
    cache.set(foto, res);
    return res;
  } catch {
    return porDefecto;
  }
}

import tienda from "../data/tienda.json";

const archivos = import.meta.glob("../content/productos/*.json", { eager: true });

export const CATEGORIAS = ["Labios", "Rostro", "Cuerpo", "Cabello", "Espejos", "Kits"];

export function productos({ sinFoto = false } = {}) {
  return Object.entries(archivos)
    .map(([ruta, mod]) => {
      const d = mod.default ?? mod;
      const id = ruta.split("/").pop().replace(/\.json$/, "");
      return {
        id,
        nombre: d.nombre,
        categoria: d.categoria,
        precio: typeof d.precio === "number" && d.precio > 0 ? d.precio : null,
        foto: d.foto || "",
        ajuste: d.ajuste === "contener" ? "contener" : "cubrir",
        enfoque: /^\d{1,3}% \d{1,3}%$/.test(d.enfoque || "") ? d.enfoque : "50% 50%",
        descripcion: d.descripcion || "",
        opciones: (d.opciones || []).filter((o) => o && o.nombre).map((o) => ({
          nombre: o.nombre,
          precio: typeof o.precio === "number" && o.precio > 0 ? o.precio : null,
        })),
        agotado: !!d.agotado || !(typeof d.precio === "number" && d.precio > 0),
        nuevo: !!d.nuevo,
        destacado: !!d.destacado,
        orden: typeof d.orden === "number" ? d.orden : 999,
        // precioMayorista se queda fuera a propósito: el sitio vende al detal.
      };
    })
    .filter((p) => p.foto || sinFoto) // sin foto no se muestra en la tienda; el panel sí los pide para avisar
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es"));
}

export { tienda };

export const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO").replace(/,/g, ".");

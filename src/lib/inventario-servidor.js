// Lectura y escritura del inventario en Netlify Blobs. Solo para netlify/functions.
import { getStore } from "@netlify/blobs";

const almacen = () => getStore({ name: "inventario", consistency: "strong" });
export const leerInventario = async () => (await almacen().get("actual", { type: "json" }))?.n || {};

// aplica el cambio sobre la versión más reciente; si alguien guardó a la vez, vuelve a intentar
export async function cambiarInventario(cambio) {
  const store = almacen();
  for (let intento = 0; intento < 6; intento++) {
    const actual = await store.getWithMetadata("actual", { type: "json" });
    const inv = actual?.data || {};
    if (cambio(inv) === false) return inv.n || {};
    const res = await store.setJSON("actual", inv, actual ? { onlyIfMatch: actual.etag } : { onlyIfNew: true });
    if (res.modified) return inv.n;
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
  }
  throw new Error("ocupado");
}

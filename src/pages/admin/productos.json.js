// Fotos para la lista del editor (/admin). Solo datos que ya se ven en la tienda.
import { productos } from "../../lib/catalogo.js";

export const GET = () =>
  new Response(JSON.stringify(Object.fromEntries(productos({ sinFoto: true }).map((p) => [p.id, p.foto]))), {
    headers: { "content-type": "application/json" },
  });

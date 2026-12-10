/* Editor de Glousi: textos en español, fotos en la lista y vista previa como en la tienda. */
(() => {
  const { CMS, h, createClass } = window;

  /* ---------- textos ---------- */
  const mezclar = (a, b) => {
    const r = { ...a };
    for (const [k, v] of Object.entries(b)) r[k] = v && typeof v === "object" ? mezclar(r[k] || {}, v) : v;
    return r;
  };
  CMS.registerLocale("es", mezclar(CMS.getLocale("es"), {
    auth: { login: "Entrar", loginWithNetlifyIdentity: "Entrar con mi correo", loggingIn: "Entrando…" },
    app: { header: { content: "Productos", media: "Fotos", quickAdd: "Agregar" } },
    collection: {
      sidebar: { collections: "Editar", allCollections: "Todo", searchAll: "Buscar", searchIn: "Buscar en" },
      collectionTop: {
        newButton: "Agregar %{collectionLabel}", newButtonAriaLabel: "Agregar %{collectionLabel}", viewAsList: "Ver en lista", viewAsGrid: "Ver en cuadrícula",
        filterBy: "Filtrar", groupBy: "Agrupar", sortBy: "Ordenar",
        searchResults: "Resultados de “%{searchTerm}”", searchResultsInCollection: "Resultados de “%{searchTerm}” en %{collection}",
      },
      entries: { loadingEntries: "Cargando…", cachingEntries: "Preparando la lista…", longerLoading: "La primera vez puede tardar un poco", noEntries: "No hay nada por aquí" },
      groups: { other: "Otros", negateLabel: "Sin %{label}" },
    },
    editor: {
      editorControl: { field: { optional: "opcional" } },
      editorControlPane: { widget: { required: "Falta este dato." } },
      editorInterface: { togglePreview: "Mostrar u ocultar la vista previa", toggleScrollSync: "Mover las dos partes a la vez" },
      editor: {
        onLeavePage: "Tienes cambios sin guardar. ¿Quieres salir?",
        onDeletePublishedEntry: "¿Eliminar este producto de la tienda? Si solo se acabó, mejor márcalo como agotado.",
        onDeleteWithUnsavedChanges: "¿Eliminar este producto de la tienda? También se pierden los cambios sin guardar.",
        confirmLoadBackup: "Encontramos cambios que no alcanzaste a guardar. ¿Quieres recuperarlos?",
        loadingEntry: "Cargando…",
      },
      editorToolbar: {
        backCollection: "%{collectionLabel}", publish: "Guardar", published: "Guardado", publishing: "Guardando…", publishNow: "Guardar y publicar",
        publishAndCreateNew: "Guardar y agregar otro", publishAndDuplicate: "Guardar y duplicar", duplicate: "Duplicar", deleteEntry: "Eliminar",
        unsavedChanges: "Sin guardar", changesSaved: "Todo guardado", deployButtonLabel: "Ver la tienda",
      },
      editorWidgets: {
        image: {
          choose: "Elegir foto", chooseUrl: "Usar un enlace", chooseDifferent: "Cambiar foto", replaceUrl: "Usar un enlace", remove: "Quitar foto", promptUrl: "Pega el enlace de la foto",
        },
        list: { add: "Agregar %{item}", addType: "Agregar %{item}" },
        object: { expand: "Abrir", collapse: "Cerrar" },
      },
    },
    mediaLibrary: {
      mediaLibraryCard: { draft: "Sin guardar", copy: "Copiar", copyUrl: "Copiar enlace", copyPath: "Copiar ruta", copyName: "Copiar nombre", copied: "Copiado" },
      mediaLibraryModal: {
        close: "Cerrar", images: "Fotos", mediaAssets: "Fotos", noResults: "No encontramos esa foto.", noAssetsFound: "Todavía no hay fotos.", noImagesFound: "Todavía no hay fotos.",
        loading: "Cargando…", search: "Buscar foto", upload: "Subir foto", uploadNew: "Subir foto", uploading: "Subiendo…", deleteSelected: "Eliminar", deleting: "Eliminando…", chooseSelected: "Usar esta foto",
      },
    },
    ui: {
      settingsDropdown: { account: "Tu cuenta", logOut: "Salir" },
      toast: {
        entrySaved: "Guardado", entryPublished: "Guardado. La tienda se actualiza en 1 o 2 minutos.", entryPublishing: "Guardado. Publicando…", entryLive: "“%{entry}” ya está en la tienda",
        entriesLive: "%{count} cambios ya están en la tienda", entryDeployFailed: "No se pudo publicar el cambio. Avísale a quien publicó la página.", viewSite: "Ver", viewEntry: "Abrir", viewBuildLog: "Ver detalle",
        missingRequiredField: "Falta un dato obligatorio. Está marcado en rojo.", onLoggedOut: "Tu sesión se cerró. Entra de nuevo.",
        onBackendDown: "El servicio para guardar está fallando. Intenta más tarde.",
      },
    },
  }));
  window.netlifyIdentity?.setLocale?.("es");

  /* ---------- varias opciones de una vez ---------- */
  const igual = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  // las nuevas de la caja de texto, sin repetir las que ya están
  function opcionesNuevas(texto, yaEstan) {
    const vistas = new Set(yaEstan.map(igual)), nuevas = [];
    for (const linea of String(texto || "").split(/\r?\n/)) {
      const [, nombre, precio] = linea.trim().replace(/^[-•*]\s+/, "").match(/^(.*?)(?:(?:\s*\$\s*|\t+|\s*;\s*)(\d[\d.]*))?$/) || [];
      const n = (nombre || "").replace(/\s+/g, " ").trim().slice(0, 60);
      if (!n || vistas.has(igual(n))) continue;
      vistas.add(igual(n));
      nuevas.push({ nombre: n, precio: Number((precio || "").replace(/\./g, "")) || 0 });
    }
    return nuevas;
  }
  let pasaron = false;
  CMS.registerEventListener({
    name: "preSave",
    handler: ({ entry }) => {
      const datos = entry.get("data");
      pasaron = !!datos.get("variasOpciones");
      if (!datos.has("variasOpciones")) return datos;
      const vacio = datos.clear(); // un mapa vacío del mismo tipo que usa el editor
      let lista = datos.get("opciones") || vacio.toList();
      for (const o of opcionesNuevas(datos.get("variasOpciones"), lista.toJS().map((x) => x?.nombre))) {
        const m = vacio.set("nombre", o.nombre);
        lista = lista.push(o.precio ? m.set("precio", o.precio) : m);
      }
      const limpio = datos.delete("variasOpciones");
      return lista.size ? limpio.set("opciones", lista) : limpio;
    },
  });

  // Tras guardar, volver a abrir el producto: así las nuevas se ven en Opciones y la caja queda vacía.
  // Si el formulario siguiera como estaba, borrar la caja y guardar otra vez las quitaría.
  CMS.registerEventListener({
    name: "postSave",
    handler: () => {
      if (!pasaron) return;
      pasaron = false;
      setTimeout(() => {
        const aqui = location.hash;
        if (!/\/entries\//.test(aqui)) return; // "Guardar y agregar otro" ya abrió uno nuevo
        location.hash = "#/collections/productos";
        setTimeout(() => { if (location.hash === "#/collections/productos") location.hash = aqui; }, 150);
      }, 400);
    },
  });

  /* ---------- vista previa ---------- */
  const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO").replace(/,/g, ".");
  const dato = (props, k) => props.entry.getIn(["data", k]);
  const Producto = createClass({
    render() {
      const d = (k) => dato(this.props, k);
      const opciones = (d("opciones")?.toJS?.() || []).filter((o) => o?.nombre);
      opciones.push(...opcionesNuevas(d("variasOpciones"), opciones.map((o) => o.nombre)));
      const precio = Number(d("precio")) || 0;
      const precios = [precio, ...opciones.map((o) => Number(o.precio) || 0)].filter(Boolean);
      const varios = new Set(opciones.map((o) => Number(o.precio) || 0).filter(Boolean)).size > 1;
      const agotado = d("agotado") || !precio;
      const foto = d("foto") && this.props.getAsset(d("foto"));
      const avisos = [
        !d("foto") && "Sin foto no aparece en la tienda.",
        !precio && "Sin precio aparece como agotado.",
      ].filter(Boolean);
      return h("div", { className: "vista" },
        h("p", { className: "vista__t" }, "Así se ve en la tienda"),
        h("article", { className: "carta" + (agotado ? " carta--agotado" : "") },
          h("div", { className: "carta__foto" },
            foto
              ? h("img", { src: String(foto), alt: "", className: d("ajuste") === "contener" ? "completa" : "", style: { objectPosition: d("enfoque") || "50% 50%" } })
              : h("span", { className: "carta__falta" }, "Falta la foto"),
            d("nuevo") && !agotado && h("span", { className: "carta__nuevo" }, "Nuevo")),
          h("p", { className: "carta__cat" }, d("categoria") || "Categoría"),
          h("h1", null, d("nombre") || "Nombre del producto"),
          h("span", { className: "carta__precio" }, agotado ? "Agotado" : (varios ? "desde " : "") + pesos(Math.min(...precios))),
          d("descripcion") && h("p", { className: "carta__desc" }, d("descripcion")),
          opciones.length > 0 && h("ul", null, opciones.map((o, i) => h("li", { key: i }, o.nombre, o.precio ? h("small", null, pesos(o.precio)) : null)))),
        d("destacado") && h("p", { className: "vista__nota" }, "También sale en la portada."),
        avisos.map((t) => h("p", { key: t, className: "vista__nota vista__nota--falta" }, t)));
    },
  });
  const Tienda = createClass({
    render() {
      const d = (k) => dato(this.props, k);
      return h("div", { className: "vista" },
        h("p", { className: "vista__t" }, "Datos de la tienda"),
        h("dl", null,
          h("dt", null, "Pedidos por WhatsApp"), h("dd", null, d("whatsappVisible") || "Falta"),
          h("dt", null, "Compra mínima al por mayor"), h("dd", null, `${d("minimoMayorista") || "?"} unidades`),
          h("dt", null, "Ciudad o país"), h("dd", null, d("ciudad") || "Falta")),
        h("p", { className: "vista__nota" }, "Para comparar los estilos de portada, agrega /?opciones a la dirección de la tienda."));
    },
  });
  CMS.registerPreviewStyle("/admin/vista.css");
  CMS.registerPreviewTemplate("productos", Producto);
  CMS.registerPreviewTemplate("tienda", Tienda);

  /* ---------- fotos en la lista y enlace al panel ---------- */
  // en celular se ve el formulario o la vista previa (botón del ojo), no los dos a la vez
  if (matchMedia("(max-width: 799px)").matches) { try { localStorage.setItem("cms.right-pane", "none"); } catch {} }

  let fotos = {}, faltaban = 0;
  function completar() {
    document.querySelectorAll('a[class*="ListCardLink"], a[class*="GridCardLink"]').forEach((a) => {
      const id = decodeURIComponent(a.getAttribute("href")?.match(/productos\/entries\/([^/?]+)/)?.[1] || "");
      const foto = id && fotos[id] ? `url("${encodeURI(fotos[id])}")` : "";
      if (id && a.dataset.producto !== id + foto) {
        a.dataset.producto = id + foto;
        if (foto) a.style.setProperty("--foto", foto); else a.style.removeProperty("--foto");
      }
      // $38000 se lee mejor como $38.000
      const texto = a.querySelector("h2")?.firstChild;
      const listo = texto?.nodeValue?.replace(/\$(\d{4,})/, (_, n) => pesos(+n));
      if (listo && listo !== texto.nodeValue) texto.nodeValue = listo;
    });
    // al guardar con datos faltantes, llevar la vista al primero
    const faltan = document.querySelectorAll('[class*="ControlErrorsList"]');
    if (faltan.length && !faltaban) faltan[0].scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    faltaban = faltan.length;
    // Decap deja estos botones sin nombre para quien usa lector de pantalla
    document.querySelectorAll('[class*="ListItemTopBar"]').forEach((b) => {
      const t = [...b.querySelectorAll(":scope > button")];
      t[0]?.setAttribute("aria-label", "Abrir o cerrar esta opción");
      if (t[1]) { t[1].setAttribute("aria-label", "Quitar esta opción"); t[1].title = "Quitar"; }
      b.querySelector('[role="button"]')?.setAttribute("aria-label", "Mover esta opción");
    });
    document.querySelectorAll('button[class*="ViewControlsButton"]').forEach((b, i) => b.setAttribute("aria-label", i ? "Ver en cuadrícula" : "Ver en lista"));
    const nav = document.querySelector('ul[class*="AppHeaderNavList"]');
    if (nav && !nav.querySelector(".al-panel")) {
      const li = document.createElement("li");
      li.className = "al-panel";
      li.innerHTML = '<a href="/panel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 20h16M7 16v-4M12 16V6M17 16v-7"/></svg><span>Ventas</span></a>';
      nav.append(li);
    }
  }
  let pendiente = 0;
  new MutationObserver(() => { pendiente ||= requestAnimationFrame(() => { pendiente = 0; completar(); }); }).observe(document.body, { childList: true, characterData: true, subtree: true });
  fetch("/admin/productos.json").then((r) => (r.ok ? r.json() : {})).then((x) => { fotos = x; completar(); }).catch(() => {});
})();

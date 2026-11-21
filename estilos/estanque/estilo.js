// Estilo "estanque". Detrás del contenido hay un estanque pastel en 3D, en vivo: cielo durazno y
// lila, dunas lavanda, pasto rosa, agua espejo, burbujas de vidrio y un koi que nada. Al bajar, la
// cámara recorre el estanque con el desplazamiento: cada sección tiene su vista y quien vive ahí
// (nenúfares y libélulas, un cardumen en la poza somera, lotos, juncos, luciérnagas al anochecer).
// Subir el scroll la regresa por el mismo camino. El koi se zambulle al dejar la portada y vuelve
// en contacto.
//
// La escena es un módulo aparte (recursos/escena.min.js, con su modelo recursos/koi.glb) que se
// pide en cuanto se monta el estilo, junto con el koi, y solo si el equipo la sostiene. Su calidad
// (alto, medio, bajo) se elige al arrancar con las señales del equipo y la ajusta en vivo un
// gobernador; si ni el nivel bajo se sostiene, queda el paisaje. Sin GPU, con ahorro de datos o red
// 2G, o con movimiento reducido, queda el fondo pastel de la hoja, fijo, y no se descarga nada más.
// ?calidad=alto|medio|bajo|fija fuerza el nivel; ?diag=1 muestra el panel de diagnóstico (con
// &carga=<ms>, además, cada cuadro tarda esos milisegundos más: para probar el paso a la imagen fija).
// El contenido no se toca: lo agregado lleva data-estanque y aria-hidden.

const RECURSOS = new URL('./recursos/', import.meta.url);
// La rana de investigación vive en recursos/rana.glb. Si se quita el archivo, esto va en false y la
// hoja se queda con los lotos (así no se pide un archivo que no existe).
const HAY_RANA = true;
// El orden de las vistas de la escena.
const ORDEN = ['presentacion', 'proyectos', 'experiencia', 'investigacion', 'habilidades', 'contacto'];

const acotar = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// La página va en modo teléfono (koi de 512 px, lienzo a densidad 1, cardumen de cuerpo más grande) con
// una ventana angosta o con un puntero grueso: una tableta también. Las pruebas de la escena importan
// esta misma regla.
export const CONSULTA_MOVIL = '(max-width: 767px), (pointer: coarse)';
export function esMovil(ventana = window) {
  return !!ventana.matchMedia && ventana.matchMedia(CONSULTA_MOVIL).matches;
}

// El lienzo de la escena y su contexto WebGL 2, creados una sola vez: sirven para saber si hay una GPU
// que la sostenga (sin el aviso de "rendimiento muy bajo", que el navegador da cuando dibujaría por
// software) y qué tarjeta es, y después la escena dibuja en ellos. Los atributos son los que la escena
// pediría por su cuenta.
const ATRIBUTOS_GL = {
  alpha: true, depth: true, stencil: false, antialias: false, premultipliedAlpha: true,
  preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true,
};
function crearContexto(doc) {
  const lienzo = doc.createElement('canvas');
  let gl = null;
  try {
    gl = lienzo.getContext('webgl2', ATRIBUTOS_GL);
  } catch (e) {
    // Algunos navegadores lanzan en lugar de devolver null: es la misma respuesta.
    gl = null;
  }
  return gl ? { lienzo, gl } : null;
}
function soltarContexto(contexto) {
  if (!contexto) return;
  const perder = contexto.gl.isContextLost() ? null : contexto.gl.getExtension('WEBGL_lose_context');
  if (perder) perder.loseContext();
  contexto.lienzo.width = 0;
  contexto.lienzo.height = 0;
  contexto.lienzo.remove();
}
// El nombre de la tarjeta gráfica. Chrome da un nombre genérico en RENDERER y el real en la extensión;
// Firefox y Safari dan uno resumido en RENDERER. Si no hay forma de saberlo, undefined (no se castiga).
function nombreGpu(gl) {
  const generico = (n) => typeof n !== 'string' || !n || /^webkit webgl$/i.test(n);
  const nombre = gl.getParameter(gl.RENDERER);
  if (!generico(nombre)) return nombre;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const real = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
  return generico(real) ? undefined : real;
}

// ---------- el nivel de calidad con que arranca la escena ----------
// alto: computadora con densidad hasta 1.5 y todos los efectos; medio: densidad 1 (en teléfono es su
// mejor nivel); bajo: densidad 0.75, solo tono y viñeta; fija: el paisaje, sin descargar la escena.
export const NIVELES = ['alto', 'medio', 'bajo', 'fija'];
const RED_LENTA = ['slow-2g', '2g'];
const GPU_SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;
// Tarjetas de teléfono de hace años (Mali T y 400, Adreno 500 o anteriores, PowerVR SGX y G6xxx).
const GPU_TELEFONO_DEBIL = /mali-(t|4|3)\d*|adreno\D*[1-5]\d\d\b|powervr sgx|powervr rogue g6/i;
// Gráficos integrados de Intel de antes de 2015 (HD 2000 a 5xxx) y los GMA.
const GPU_COMPUTADORA_DEBIL = /hd graphics [2-5]\d{3}\b|\bgma\b/i;
// Pixeles por cuadro a partir de los cuales una computadora arranca en medio.
const PIXELES_ALTO = 6e6;

// Decide con las señales del equipo, antes de pedir nada. Las que el navegador no da (memoria y
// núcleos en Safari y Firefox, la tarjeta si la oculta) no cuentan en contra.
export function nivelInicial(s) {
  if (s.ahorro) return { nivel: 'fija', causa: 'ahorro de datos activado' };
  if (s.red && RED_LENTA.includes(s.red)) return { nivel: 'fija', causa: `red ${s.red}` };
  if (s.gpu === null) return { nivel: 'fija', causa: 'sin WebGL 2 con aceleración' };
  if (s.gpu && GPU_SOFTWARE.test(s.gpu)) return { nivel: 'fija', causa: `gráficos por software: ${s.gpu}` };
  const mem = typeof s.memoria === 'number' ? s.memoria : null;
  const nuc = typeof s.nucleos === 'number' ? s.nucleos : null;
  if (s.movil) {
    if (mem !== null && mem <= 2) return { nivel: 'bajo', causa: `teléfono con ${mem} GB de memoria` };
    if (nuc !== null && nuc < 4) return { nivel: 'bajo', causa: `teléfono con ${nuc} núcleos` };
    if (s.gpu && GPU_TELEFONO_DEBIL.test(s.gpu)) return { nivel: 'bajo', causa: `tarjeta modesta: ${s.gpu}` };
    return { nivel: 'medio', causa: 'teléfono o tableta, su mejor nivel' };
  }
  if (mem !== null && mem <= 2) return { nivel: 'bajo', causa: `computadora con ${mem} GB de memoria` };
  if (s.gpu && GPU_COMPUTADORA_DEBIL.test(s.gpu)) return { nivel: 'bajo', causa: `tarjeta modesta: ${s.gpu}` };
  if (mem !== null && mem <= 4) return { nivel: 'medio', causa: `computadora con ${mem} GB de memoria` };
  if (nuc !== null && nuc <= 4) return { nivel: 'medio', causa: `computadora con ${nuc} núcleos` };
  const pixeles = s.ancho * s.alto * Math.min(s.densidad || 1, 1.5) ** 2;
  if (pixeles > PIXELES_ALTO) return { nivel: 'medio', causa: `${(pixeles / 1e6).toFixed(1)} millones de pixeles por cuadro` };
  return { nivel: 'alto', causa: `computadora${mem !== null ? ` con ${mem} GB` : ''}${nuc !== null ? ` y ${nuc} núcleos` : ''}` };
}

// Las señales de este navegador. `gl` es el contexto de prueba (null si no se pudo crear).
export function leerSenales(ventana, gl) {
  const nav = ventana.navigator || {};
  const red = nav.connection || null;
  return {
    movil: esMovil(ventana),
    ancho: ventana.innerWidth,
    alto: ventana.innerHeight,
    densidad: ventana.devicePixelRatio || 1,
    memoria: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    nucleos: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
    gpu: gl ? nombreGpu(gl) : null,
    ahorro: !!(red && red.saveData),
    red: red && typeof red.effectiveType === 'string' ? red.effectiveType : undefined,
  };
}

// El panel de diagnóstico (?diag=1). Va anclado arriba, bajo la cabecera: al crecer su texto no se
// mueve su borde (anclado abajo, cada renglón nuevo contaba como un salto de maquetación).
const ESTILO_PANEL = 'position:fixed;left:8px;top:64px;z-index:60;max-width:calc(100% - 16px);'
  + 'padding:6px 8px;border-radius:8px;background:rgba(20,10,28,.82);color:#fff;'
  + 'font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;pointer-events:none';
// La escena tiene este tiempo con la pestaña a la vista, desde que se monta el estilo, para verse viva;
// si no, queda el paisaje.
const TOPE_VIVA = 20000;
// Lo que dura el fundido del lienzo al pasar a la imagen fija (la transición de la hoja es de 600 ms).
const FUNDIDO = 700;

// Si en esta sesión la escena ya terminó en la imagen fija (el equipo no la sostuvo), no se vuelve a
// pedir hasta cerrar la pestaña.
const CLAVE_FIJA = 'estanque:fija';
const CLAVE_SIN_PRECARGA = 'sin-precarga:estanque';
function recordarFija(ventana, causa) {
  try {
    ventana.sessionStorage.setItem(CLAVE_FIJA, causa);
    // La página tampoco adelanta la descarga de la escena (registro.js, precargas) en esta sesión.
    ventana.sessionStorage.setItem(CLAVE_SIN_PRECARGA, '1');
  } catch (e) {
    // Sin almacenamiento (modo privado estricto): la próxima visita lo vuelve a intentar.
    console.warn('El estanque no pudo recordar la imagen fija:', e && e.message ? e.message : e);
  }
}
function fijaRecordada(ventana) {
  try {
    return ventana.sessionStorage.getItem(CLAVE_FIJA);
  } catch (e) {
    return null;
  }
}

// La zona de la primera pantalla que no tapa la página: donde la escena encuadra al koi. Se mide
// con la página arriba (los paneles de la portada en su lugar) y en pixeles CSS de la ventana.
// Se prueban dos huecos, a la derecha del panel de presentación y encima de él, y gana el mayor.
const HOLGURA = 12;
export function zonaLibre(doc = document) {
  const v = doc.defaultView || window;
  const ancho = doc.documentElement.clientWidth;
  const alto = v.innerHeight;
  const caja = (el, fija) => {
    const r = el.getBoundingClientRect();
    const dy = fija ? 0 : v.scrollY;
    return { x0: r.left, y0: r.top + dy, x1: r.right, y1: r.bottom + dy };
  };
  const cabecera = doc.querySelector('.cabecera .envoltura');
  const panel = doc.querySelector('[data-seccion="presentacion"] .inicio-reja');
  if (!panel) return null;
  const p = caja(panel, false);
  const techo = cabecera ? caja(cabecera, true).y1 + HOLGURA : 0;
  // Las piezas de datos que quedan dentro de la primera pantalla y fuera del panel bajan el piso.
  let piso = alto;
  for (const d of doc.querySelectorAll('[data-seccion="presentacion"] .dato')) {
    const c = caja(d, false);
    const dentroDelPanel = c.x0 >= p.x0 && c.x1 <= p.x1 && c.y0 >= p.y0 && c.y1 <= p.y1;
    if (!dentroDelPanel && c.y0 < alto) piso = Math.min(piso, c.y0 - HOLGURA);
  }
  const derecha = { x0: Math.min(ancho, p.x1 + HOLGURA), y0: techo, x1: ancho, y1: Math.min(piso, alto) };
  const encima = { x0: 0, y0: techo, x1: ancho, y1: Math.min(piso, p.y0 - HOLGURA) };
  const area = (z) => Math.max(0, z.x1 - z.x0) * Math.max(0, z.y1 - z.y0);
  const mejor = area(derecha) >= area(encima) ? derecha : encima;
  if (mejor.x1 - mejor.x0 < 120 || mejor.y1 - mejor.y0 < 120) return null;
  return {
    x0: Math.round(mejor.x0), y0: Math.round(mejor.y0), x1: Math.round(mejor.x1), y1: Math.round(mejor.y1),
  };
}

// La zona libre del resto de las secciones: en escritorio, la franja a la derecha de la columna de
// contenido. En pantallas angostas el contenido va de orilla a orilla y la escena se asoma en los
// respiros entre paneles: lo que vive en cada sección se encuadra en la mitad de arriba, que es por
// donde pasan esos respiros al bajar.
export function zonaSecciones(doc = document) {
  const v = doc.defaultView || window;
  if (doc.documentElement.clientWidth < 1024) {
    const cabecera = doc.querySelector('.cabecera .envoltura');
    const y0 = cabecera ? Math.round(cabecera.getBoundingClientRect().bottom + HOLGURA) : 0;
    return { x0: 0, y0, x1: doc.documentElement.clientWidth, y1: Math.round(v.innerHeight * 0.52) };
  }
  const columna = doc.querySelector('[data-seccion="proyectos"] > .envoltura');
  const cabecera = doc.querySelector('.cabecera .envoltura');
  if (!columna) return null;
  const x0 = Math.round(columna.getBoundingClientRect().right + HOLGURA);
  const y0 = cabecera ? Math.round(cabecera.getBoundingClientRect().bottom + HOLGURA) : 0;
  if (doc.documentElement.clientWidth - x0 < 160) return null;
  return { x0, y0, x1: doc.documentElement.clientWidth, y1: v.innerHeight };
}

// Qué tanto de su zona ocupa el recorrido del koi en la portada. En teléfono puede rozar las orillas
// para verse grande; en escritorio se busca que mida un 30 % del ancho, con la misma cuenta de la
// cámara que trae el módulo de la escena.
export function margenPortada(doc, modulo, zona) {
  const v = doc.defaultView || window;
  if (doc.documentElement.clientWidth < 1024 || !zona) return doc.documentElement.clientWidth < 768 ? modulo.MARGEN_ANGOSTO : modulo.MARGEN_ESCRITORIO;
  const ancho = doc.documentElement.clientWidth;
  const alto = v.innerHeight;
  const largo = Math.max(...modulo.largosPez(ancho, alto, modulo.encuadrePara(ancho, alto, zona, 1), 36)) / ancho;
  return Math.min(1.5, Math.max(0.8, 0.3 / largo));
}

// Zonas propias de algunas secciones en pantallas angostas: en investigación la tesis va en una
// columna a la izquierda y la rana vive en la franja de la derecha, siempre a la vista; en contacto
// el koi nada a lo alto de toda la pantalla y las tarjetas dejan respiros amplios entre ellas.
export function zonasPorSeccion(doc = document) {
  const v = doc.defaultView || window;
  const ancho = doc.documentElement.clientWidth;
  if (ancho >= 768) return undefined;
  const cabecera = doc.querySelector('.cabecera .envoltura');
  const y0 = cabecera ? Math.round(cabecera.getBoundingClientRect().bottom + HOLGURA) : 0;
  const alto = v.innerHeight;
  const tesis = doc.querySelector('.tesis-texto');
  const derechaTesis = tesis ? tesis.getBoundingClientRect().right : ancho * 0.67;
  return {
    // La rana, arriba, en la columna libre a la derecha de las tarjetas de la tesis: entre su borde
    // derecho + 8 px y el borde de la pantalla - 16 px (la hoja sí puede salirse). Arriba, porque al
    // llegar por el menú el título queda a media pantalla.
    3: { x0: Math.round(derechaTesis + 8), y0: Math.max(y0, Math.round(alto * 0.14)), x1: ancho - 16, y1: Math.round(alto * 0.4) },
    // El koi de contacto nada arriba: al llegar por el menú la tarjeta de Escríbeme queda abajo, y al final de la
    // página (donde se detiene el scroll) la última tarjeta también queda abajo.
    5: { x0: 0, y0: Math.max(y0, Math.round(alto * 0.14)), x1: ancho, y1: Math.round(alto * 0.54) },
  };
}

// Todas las zonas libres que la escena necesita, una por sección.
export function zonasDe(doc = document, modulo = null) {
  const portada = zonaLibre(doc);
  return {
    portada,
    secciones: zonaSecciones(doc),
    porSeccion: zonasPorSeccion(doc),
    margenPortada: modulo ? margenPortada(doc, modulo, portada) : undefined,
  };
}

// Dónde empieza cada sección, en el orden de las vistas de la escena (en pixeles de la página).
export function cimasDe(doc = document) {
  const v = doc.defaultView || window;
  return ORDEN.map((id) => {
    const s = doc.querySelector('[data-seccion="' + id + '"]');
    return s ? s.getBoundingClientRect().top + v.scrollY : Infinity;
  });
}

// Avance por las secciones: 0 en la portada y 5 en contacto. Cada cambio de sección ocurre mientras
// el borde de arriba de la sección nueva cruza la pantalla, de abajo hacia arriba; dentro de una
// sección el valor se queda quieto. Es continuo y depende solo de la posición del scroll.
export function recorridoDe(cimas, scrollY, alto) {
  let r = 0;
  for (let i = 1; i < cimas.length; i++) r += acotar((scrollY - (cimas[i] - alto)) / alto);
  return r;
}

export default {
  id: 'estanque',
  nombre: 'Estanque',

  async montar(ctx = {}) {
    const doc = ctx.raiz && ctx.raiz.documentElement ? ctx.raiz : document;
    const ventana = doc.defaultView || window;
    // Desde aquí se mide cuánto tarda en pedirse la escena.
    if (ventana.performance && ventana.performance.mark) ventana.performance.mark('estanque:montar');
    const raiz = doc.documentElement;
    const reducido = typeof ctx.reducido === 'boolean'
      ? ctx.reducido
      : !!ventana.matchMedia && ventana.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const limpiezas = [];
    let vivo = true;

    function escuchar(objeto, tipo, f, opciones) {
      objeto.addEventListener(tipo, f, opciones);
      limpiezas.push(() => objeto.removeEventListener(tipo, f, opciones));
    }
    function crear(etiqueta, clase, padre) {
      const n = doc.createElement(etiqueta);
      n.className = clase;
      n.setAttribute('data-estanque', '');
      n.setAttribute('aria-hidden', 'true');
      padre.insertBefore(n, padre.firstChild);
      limpiezas.push(() => n.remove());
      return n;
    }

    // La entrada del panel de la portada dura menos de medio segundo; cuando termina su última pieza se
    // quita la marca, para que nada quede a medio camino. `entradaLista` avisa ese momento (sin
    // animaciones, como con movimiento reducido, ya llegó).
    let entradaLista = Promise.resolve();
    if (raiz.classList.contains('entrada-completa') || raiz.classList.contains('entrada-corta')) {
      const reja = doc.querySelector('.inicio-reja');
      const piezas = reja && reja.getAnimations ? reja.getAnimations({ subtree: true }) : [];
      // Una animación cancelada (el estilo se quitó, la marca cambió) también cuenta como terminada.
      entradaLista = Promise.all(piezas.map((a) => a.finished.then(null, () => null))).then(() => {
        if (vivo) raiz.classList.remove('entrada-completa', 'entrada-corta');
      });
    }

    function soloLimpiar() {
      return function desmontar() {
        vivo = false;
        for (let i = limpiezas.length - 1; i >= 0; i--) limpiezas[i]();
        limpiezas.length = 0;
      };
    }
    // Con movimiento reducido no hay escena ni oyentes: el fondo pastel de la hoja queda fijo.
    if (reducido) return soloLimpiar();

    // El nivel de calidad: ?calidad= lo fuerza (y apaga el gobernador); si en esta sesión la escena ya
    // terminó en la imagen fija, se queda así; si no, lo deciden las señales del equipo.
    const consulta = new URLSearchParams(ventana.location.search);
    const DIAG = consulta.get('diag') === '1';
    const forzada = NIVELES.includes(consulta.get('calidad')) ? consulta.get('calidad') : null;
    const recordada = forzada ? null : fijaRecordada(ventana);
    let contexto = null;
    let decision;
    // La escena se pide antes que nada (crear el contexto WebGL y medir la página tardan): con las señales
    // que no necesitan contexto (ahorro de datos, red 2G) ya se sabe si hace falta. El koi se pide cuando
    // se sabe que hay una tarjeta gráfica que la sostenga (abajo, unos milisegundos después). Si la página
    // ya los adelantó (registro.js, precargas), estas peticiones usan esas mismas descargas.
    const movil = esMovil(ventana);
    const rutaKoi = new URL('koi.glb', RECURSOS).href;
    const rutaKoiMovil = new URL('koi-movil.glb', RECURSOS).href;
    // Sin AbortController (navegadores viejos) se monta igual: la descarga propia del koi no se puede
    // cancelar, pero las que adelantó la página sí (traen su propio `cancelar`).
    const corte = typeof AbortController === 'function' ? new AbortController() : null;
    let cortado = false;
    const alCortar = [];
    function cortar() {
      if (cortado) return;
      cortado = true;
      if (corte) corte.abort();
      for (const f of alCortar.splice(0)) f();
    }
    limpiezas.push(cortar);
    let escenaBajada = null;
    let datosKoi = null;
    const sinContexto = nivelInicial({ ...leerSenales(ventana, null), gpu: undefined });
    // Un nivel forzado con ?calidad= manda sobre las señales (es para pruebas).
    if (forzada ? forzada !== 'fija' : !recordada && sinContexto.nivel !== 'fija') {
      escenaBajada = precargar(new URL('escena.min.js', RECURSOS).href);
    }
    if (forzada === 'fija') decision = { nivel: 'fija', causa: 'forzada con ?calidad=fija' };
    else if (recordada) decision = { nivel: 'fija', causa: `ya pasó en esta sesión: ${recordada}` };
    else {
      // Leer el tamaño de la ventana (arriba) obliga a acomodar la página si la fuente acaba de llegar;
      // crear el contexto también tarda: se cede el hilo entre las dos para no juntarlas en una tarea.
      await new Promise((listo) => ventana.setTimeout(listo, 0));
      contexto = crearContexto(doc);
      decision = nivelInicial(leerSenales(ventana, contexto ? contexto.gl : null));
      if (forzada && contexto) decision = { nivel: forzada, causa: `forzada con ?calidad=${forzada}` };
    }
    const historial = [];
    const textoHistorial = () => (historial.length
      ? historial.map((c) => `${c.de} a ${c.a}: ${c.causa}`).join('; ')
      : 'sin cambios');
    // Sin GPU o con imagen fija: sin escena ni descargas. Con diagnóstico, la capa y el panel dicen por qué.
    if (decision.nivel === 'fija') {
      soltarContexto(contexto);
      // Sin GPU que la sostenga: el koi no se pide y, si la página ya lo adelantó, esa descarga se corta;
      // el módulo, si ya bajó, no se lee.
      tomarPrecarga(rutaKoi);
      tomarPrecarga(rutaKoiMovil);
      cortar();
      if (DIAG || forzada || recordada) {
        const capa = crear('div', 'estanque-fondo sin-escena', doc.body);
        capa.dataset.calidad = 'fija';
        if (DIAG) {
          const panel = crear('div', 'estanque-diag', doc.body);
          panel.style.cssText = ESTILO_PANEL;
          panel.textContent = `sin escena (imagen fija)\ncalidad fija (${forzada ? decision.causa : 'al arrancar: ' + decision.causa}) · gobernador apagado · historial ${textoHistorial()}`;
        }
      }
      return soloLimpiar();
    }
    datosKoi = pedirKoi();

    // ---------- la capa de la escena ----------
    let fondo = null;
    let escena = null;
    let montando = null;
    let recorrido = 0;
    let cimas = [];
    let zonas = { portada: null, secciones: null };
    let modulo = null;
    // Posiciones de las secciones y zonas libres: cambian con el tamaño de la ventana y del contenido
    // (por ejemplo, al llegar la fuente), no con el scroll.
    function medir() {
      cimas = cimasDe(doc);
      zonas = zonasDe(doc, modulo);
      leerAvance();
    }
    function leerAvance() {
      recorrido = recorridoDe(cimas, ventana.scrollY, Math.max(1, ventana.innerHeight));
    }
    // Si algo de esta parte falla, se deshace lo que alcanzó a montarse antes de avisar del error.
    try {
      fondo = crear('div', 'estanque-fondo', doc.body);
      escuchar(ventana, 'scroll', leerAvance, { passive: true });
      escuchar(ventana, 'resize', medir, { passive: true });
      if ('ResizeObserver' in ventana) {
        const vigia = new ventana.ResizeObserver(medir);
        const principal = doc.querySelector('main');
        if (principal) vigia.observe(principal);
        limpiezas.push(() => vigia.disconnect());
      }
      medir();
      // Con la pestaña oculta no se dibuja nada (el navegador ya frena los cuadros; esto lo asegura).
      escuchar(doc, 'visibilitychange', () => { if (escena) escena.pausar(doc.hidden); });
    } catch (e) {
      vivo = false;
      soltarContexto(contexto);
      for (let i = limpiezas.length - 1; i >= 0; i--) limpiezas[i]();
      limpiezas.length = 0;
      throw e;
    }
    // El contexto de prueba se suelta al desmontar si la escena no llegó a tomarlo.
    limpiezas.push(() => { if (!escena) soltarContexto(contexto); });

    let nivel = decision.nivel;
    fondo.dataset.calidad = nivel;
    fondo.dataset.historial = textoHistorial();
    // Cuando ya no hay escena (no cargó, se perdió o el equipo no la sostuvo) no se vuelve a pedir.
    let rendida = false;

    function avisar(e) {
      // Si la escena no carga, la página se queda con el fondo pastel de la hoja.
      rendida = true;
      if (vivo) {
        fondo.classList.add('sin-escena');
        fondo.classList.remove('viva');
      }
      if (!escena) soltarContexto(contexto);
      console.warn('El estanque se queda sin escena 3D:', e && e.message ? e.message : e);
    }
    // Otros estilos traen su propia copia de three y la anotan en window.__THREE__; la escena trae la
    // suya, cerrada en su módulo. Al importarla se aparta esa marca para que three no avise de varias
    // copias (no se comparten objetos entre ellas) y después se deja como estaba. Si mientras bajaba
    // el módulo otro estilo escribió su propia marca, esa se respeta: solo se quita la de la escena.
    async function importarEscena() {
      const marca = Object.getOwnPropertyDescriptor(ventana, '__THREE__');
      if (marca) delete ventana.__THREE__;
      let propia = null;
      try {
        const m = await import(new URL('escena.min.js', RECURSOS).href);
        propia = m.REVISION;
        return m;
      } finally {
        const ahora = ventana.__THREE__;
        if (ahora === undefined || ahora === propia) {
          if (marca) Object.defineProperty(ventana, '__THREE__', marca);
          else delete ventana.__THREE__;
        }
      }
    }
    // El módulo primero solo se descarga (modulepreload, sin ejecutarse). Así, si se cambia de estilo
    // mientras baja, nunca llega a correr y no deja su copia de three anotada junto a la de otro.
    // Resuelve en true si llegó y en false si no (nunca se rechaza: puede quedar sin esperarse).
    function precargar(url) {
      // Si el arranque de la página ya lo pidió (registro.js, precargar), vale esa descarga: llegue o
      // falle, no se vuelve a pedir.
      const previa = ventana.PrecargasEstilo && ventana.PrecargasEstilo[url];
      if (previa && previa.listo) return previa.listo;
      return new Promise((listo) => {
        const l = doc.createElement('link');
        l.rel = 'modulepreload';
        l.href = url;
        l.onload = () => { l.remove(); listo(true); };
        l.onerror = () => { l.remove(); listo(false); };
        doc.head.appendChild(l);
        limpiezas.push(() => l.remove());
      });
    }
    // El koi se pide aparte y sus bytes se le pasan a la escena, que los lee. En teléfono se pide el
    // koi con texturas de 512 px (el lienzo va a densidad 1 y el koi mide unos 190 px); si ese archivo
    // no está, se pide una vez el de escritorio. Resuelve en null si no llega ninguno o si el estilo se
    // desmonta a media descarga (la descarga se cancela y no se vuelve a pedir).
    function pedirKoi() {
      // Sin fetch, la escena lee el koi por su cuenta (rutaKoi).
      const descargar = (url) => (typeof fetch === 'function'
        ? fetch(url, corte ? { signal: corte.signal } : undefined)
        : Promise.resolve(null));
      const pedir = (url) => (tomarPrecarga(url) || descargar(url)).then((r) => {
        if (!r) throw new Error('Sin red para el koi');
        return r.ok ? r.arrayBuffer() : null;
      });
      return (movil ? pedir(rutaKoiMovil).then((datos) => datos || (vivo ? pedir(rutaKoi) : null)) : pedir(rutaKoi))
        .then((datos) => (vivo ? datos : null), () => null);
    }
    // El koi que el arranque de la página ya pidió (registro.js, precargar): se toma una sola vez (su
    // respuesta solo se lee una vez) y, si el estilo se quita antes, esa descarga también se corta.
    function tomarPrecarga(url) {
      const hechas = ventana.PrecargasEstilo;
      const previa = hechas && hechas[url];
      if (!previa || !previa.respuesta) return null;
      delete hechas[url];
      if (cortado) previa.cancelar();
      else alCortar.push(previa.cancelar);
      return previa.respuesta;
    }
    async function cargarEscena() {
      // El módulo y el koi ya se pidieron al montar (arriba): aquí se espera el módulo.
      if (!(await escenaBajada)) throw new Error('No se pudo descargar la escena');
      if (!vivo || rendida) return;
      // Leer y armar la escena ocupa el hilo varios cientos de milisegundos en un teléfono: se espera a
      // que termine la entrada del panel y a que este se pinte entero, para que el texto de la portada
      // salga antes que la escena. Si la escena llega después de la entrada, arranca al llegar.
      await entradaLista;
      await new Promise((listo) => ventana.requestAnimationFrame(() => ventana.setTimeout(listo, 0)));
      if (!vivo || rendida) return;
      modulo = await importarEscena();
      if (!vivo || rendida) return;
      // Leer el módulo ya es una tarea larga en un teléfono: se cede el hilo antes de armar la escena
      // (si no, las dos van en una sola tarea y el desplazamiento se detiene más).
      await new Promise((listo) => ventana.setTimeout(listo, 0));
      if (!vivo || rendida) return;
      // Con el módulo a mano ya se puede medir el tamaño del koi de la portada.
      medir();
      // Desde aquí hasta tener la escena pasan unas cuantas microtareas; si en medio se desmonta el
      // estilo, desmontar espera a que esto termine y la escena se quita en cuanto existe.
      montando = (async () => {
        const quitar = await modulo.montarEscena(fondo, {
          rutaKoi: movil ? rutaKoiMovil : rutaKoi,
          datosKoi,
          rutaRana: HAY_RANA ? new URL('rana.glb', RECURSOS).href : null,
          movil,
          recorrido: () => recorrido,
          zonas: () => zonas,
          // En una pantalla angosta el panel tapa casi toda el agua: el espejo no se nota y cuesta
          // dibujar la escena una vez más por cuadro.
          reflejo: ventana.innerWidth >= 768,
          alListo: () => {
            if (!vivo || rendida) return;
            viva = true;
            pausarTope();
            fondo.classList.add('viva');
          },
          alPerderse: soltarEscena,
          diagnostico: DIAG,
          // Solo con diagnóstico: capas que se apagan por nombre (?diag=1&sin=entorno,efectos).
          sin: DIAG ? (consulta.get('sin') || '').split(',').filter(Boolean) : undefined,
          lienzo: contexto.lienzo,
          calidad: nivel,
          gobernar: !forzada,
          alCambiarCalidad: anotarCambio,
          alFijar: fijar,
        });
        if (!vivo || perdida || rendida) {
          await quitar();
          return;
        }
        escena = quitar;
        if (doc.hidden) escena.pausar(true);
        if (DIAG) {
          // Gancho para probar los cambios de nivel a mano: fondo.cambiarCalidad('bajo').
          fondo.cambiarCalidad = (n) => {
            if (n === 'fija') fijar({ de: nivel, a: 'fija', causa: 'pedida por la página' });
            else if (escena) escena.calidad(n);
          };
          mostrarDiagnostico();
          simularCarga(Number(consulta.get('carga')));
        }
      })().catch(avisar);
      await montando;
      montando = null;
    }
    function arrancar() {
      if (vivo) cargarEscena().catch(avisar);
    }
    function anotarCambio(cambio) {
      historial.push(cambio);
      nivel = cambio.a;
      if (!vivo) return;
      fondo.dataset.calidad = nivel;
      fondo.dataset.historial = textoHistorial();
    }
    // El equipo no sostiene ni el nivel bajo: el lienzo se funde con el paisaje de la hoja, después se
    // suelta la escena (y su contexto) y la sesión lo recuerda.
    let fundido = null;
    function fijar(cambio) {
      if (!vivo || rendida) return;
      rendida = true;
      anotarCambio(cambio);
      recordarFija(ventana, cambio.causa);
      fondo.classList.remove('viva');
      fundido = ventana.setTimeout(() => {
        fundido = null;
        if (!vivo) return;
        fondo.classList.add('sin-escena');
        const quitar = escena;
        escena = null;
        if (quitar) quitar().catch(avisar);
      }, FUNDIDO);
      limpiezas.push(() => { if (fundido !== null) ventana.clearTimeout(fundido); });
    }
    // Si tras 20 s con la pestaña a la vista la portada no está viva (red muy lenta, un modelo que no
    // termina de llegar), se cancela lo que falte, se suelta lo que haya y queda el paisaje; no se vuelve a
    // intentar. Con la pestaña oculta el reloj se detiene: abierta en segundo plano, el navegador no da
    // cuadros y la escena espera a que se vea, sin gastar su plazo.
    let viva = false;
    let tope = null;
    let restante = TOPE_VIVA;
    let topeDesde = 0;
    const ahora = () => ventana.performance.now();
    const pestanaOculta = () => doc.visibilityState === 'hidden' || doc.hidden === true;
    function rendirse() {
      tope = null;
      if (!vivo || viva || rendida) return;
      rendida = true;
      cortar();
      fondo.classList.add('sin-escena');
      const quitar = escena;
      escena = null;
      if (quitar) quitar().catch(avisar);
      else soltarContexto(contexto);
      console.warn('El estanque se queda sin escena 3D: no estuvo lista en 20 s');
    }
    function seguirTope() {
      if (tope !== null || !vivo || viva || rendida) return;
      topeDesde = ahora();
      tope = ventana.setTimeout(rendirse, restante);
    }
    function pausarTope() {
      if (tope === null) return;
      ventana.clearTimeout(tope);
      tope = null;
      restante = Math.max(0, restante - (ahora() - topeDesde));
    }
    escuchar(doc, 'visibilitychange', () => (pestanaOculta() ? pausarTope() : seguirTope()));
    limpiezas.push(pausarTope);
    if (!pestanaOculta()) seguirTope();
    // El navegador tiró el contexto WebGL dos veces (o no lo devolvió): queda la imagen fija del
    // estanque y se suelta la escena, en lugar de un bucle de verse y irse a negro.
    let perdida = false;
    let perdidas = 0;
    function soltarEscena() {
      perdida = true;
      rendida = true;
      if (!vivo) return;
      if (escena) perdidas = escena.diagnostico().perdidas;
      fondo.classList.add('sin-escena');
      fondo.classList.remove('viva');
      const quitar = escena;
      escena = null;
      if (quitar) quitar().catch(avisar);
    }
    // Solo con diagnóstico (?diag=1&carga=<ms>): cada cuadro tarda además esos milisegundos de trabajo
    // mientras la escena corre, como un equipo que no la sostiene; sirve para probar el paso a la imagen
    // fija. Se detiene en cuanto se suelta la escena.
    function simularCarga(ms) {
      if (!(ms > 0)) return;
      let cuadro = 0;
      const ocupar = () => {
        if (!vivo || !escena) return;
        const fin = ventana.performance.now() + ms;
        while (ventana.performance.now() < fin) {
          // Espera ocupada: el hilo no hace otra cosa en este rato, como en un equipo lento.
        }
        cuadro = ventana.requestAnimationFrame(ocupar);
      };
      cuadro = ventana.requestAnimationFrame(ocupar);
      limpiezas.push(() => ventana.cancelAnimationFrame(cuadro));
    }
    // Panel de diagnóstico (?diag=1): cuadros por segundo, triángulos y llamadas por cuadro, tamaño y
    // densidad del lienzo, pérdidas de contexto, la tarjeta gráfica y los tiempos de la carga de la
    // portada en segundos desde el inicio de la navegación: fin de las descargas de la escena y del koi
    // (del registro de recursos del navegador) y los pasos que anota la escena (PASOS_CARGA en el
    // módulo). Sin el parámetro, este panel no existe.
    function finDescarga(nombre) {
      const r = ventana.performance.getEntriesByType('resource').filter((e) => nombre.test(e.name));
      return r.length ? r[0].responseEnd / 1000 : null;
    }
    function tiemposCarga() {
      const t = escena && escena.tiempos ? escena.tiempos() || {} : {};
      const s = (x) => (typeof x === 'number' ? x.toFixed(2) + ' s' : '…');
      const koiListo = typeof t.koiDecodificado === 'number' && typeof t.compilado === 'number' ? Math.max(t.koiDecodificado, t.compilado) : null;
      return `
carga: escena.min.js ${s(finDescarga(/\/escena\.min\.js$/))} · koi ${s(finDescarga(/\/koi(-movil)?\.glb$/))}`
        + ` · escena lista ${s(t.primerCuadro)} · koi listo ${s(koiListo)} · koi visible ${s(t.koiVisible)}`
        + `
pasos: módulo ${s(t.modulo)} · bytes del koi ${s(t.koiDatos)} · contexto ${s(t.contexto)}`
        + ` · koi leído ${s(t.koiDecodificado)} · compilado ${s(t.compilado)} · marcada viva ${s(t.lista)}`;
    }
    function mostrarDiagnostico() {
      const panel = crear('div', 'estanque-diag', doc.body);
      panel.style.cssText = ESTILO_PANEL;
      // El nivel de calidad, por qué se eligió y los cambios que hizo el gobernador.
      const calidad = () => `
calidad ${nivel} (${forzada ? decision.causa : `al arrancar: ${decision.nivel}, ${decision.causa}`})`
        + ` · gobernador ${forzada ? 'apagado' : 'encendido'} · historial ${textoHistorial()}`;
      const pintar = () => {
        const d = escena ? escena.diagnostico() : null;
        panel.textContent = (d
          ? `${d.fps} cuadros/s · ${d.triangulos.toLocaleString('es-MX')} triángulos · ${d.llamadas} llamadas
`
            + `lienzo ${d.lienzo} (densidad ${d.densidad}, pantalla ${ventana.devicePixelRatio}) · pérdidas ${d.perdidas}
${d.tarjeta}`
          : `sin escena (imagen fija) · pérdidas ${perdidas}`) + calidad() + tiemposCarga();
      };
      pintar();
      const reloj = ventana.setInterval(pintar, 500);
      limpiezas.push(() => ventana.clearInterval(reloj));
    }
    // La escena se pide en cuanto se monta el estilo: el paisaje de la hoja ya está pedido (va en la
    // hoja, que bloquea el pintado) y la escena baja al mismo tiempo que el resto de la página.
    arrancar();

    return async function desmontar() {
      vivo = false;
      for (let i = limpiezas.length - 1; i >= 0; i--) limpiezas[i]();
      limpiezas.length = 0;
      if (montando) await montando;
      if (escena) {
        const quitar = escena;
        escena = null;
        await quitar();
      }
    };
  },
};

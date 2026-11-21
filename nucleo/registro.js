// Registro de estilos del sitio. Es la única lista: la leen el arranque de la página (antes del
// primer pintado) y el núcleo (nucleo/nucleo.js).
//
// Cada estilo vive en estilos/<id>/ con estilo.css y estilo.js. Para publicarlo en el selector
// se cambia su "disponible" a true. Con ?estilo=<id> en la URL se carga cualquiera de esta
// lista aunque todavía no esté disponible: sirve para probarlo antes de publicarlo.
//
// Un estilo pesado puede traer `precargar`: lo que index.html pide desde el arranque (ver ahí).
window.RegistroEstilos = [
  { id: 'cursores', nombre: 'Cursores', porDefecto: true, disponible: true },
  { id: 'gafete', nombre: 'Gafete', disponible: true },
  { id: 'escenario', nombre: 'Escenario', disponible: true },
  { id: 'pausa', nombre: 'Pausa', disponible: true },
  { id: 'collage', nombre: 'Collage', disponible: true },
  { id: 'descenso', nombre: 'Descenso', disponible: true },
  {
    id: 'estanque',
    nombre: 'Estanque',
    disponible: true,
    // Su paisaje fijo (una imagen), su escena 3D (un módulo) y el koi (un archivo) se piden desde el
    // arranque de la página (index.html), junto con su guion: así no esperan a que este se ejecute. El
    // koi chico es para teléfono (la misma consulta que CONSULTA_MOVIL en estilos/estanque/estilo.js).
    precargar: {
      requiere: 'WebGL2RenderingContext',
      omitirSi: '[?&]calidad=fija',
      recursos: [
        // Primero el paisaje fijo de la portada, con prioridad alta: el mismo que elige estilo.css según
        // la forma de la pantalla (si cambian ahí, cambian aquí).
        { ruta: 'recursos/paisaje-horizontal.webp', imagen: true, grupo: 'paisaje', prioridad: 'high' },
        { ruta: 'recursos/paisaje-horizontal-4x3.webp', imagen: true, grupo: 'paisaje', prioridad: 'high', media: '(max-aspect-ratio: 29/20) and (min-aspect-ratio: 1/1)' },
        { ruta: 'recursos/paisaje-vertical-3x4.webp', imagen: true, grupo: 'paisaje', prioridad: 'high', media: '(max-aspect-ratio: 1/1) and (min-aspect-ratio: 31/50)' },
        { ruta: 'recursos/paisaje-vertical.webp', imagen: true, grupo: 'paisaje', prioridad: 'high', media: '(max-aspect-ratio: 31/50)' },
        // La fuente del texto (la de @font-face en estilo.css), también antes que la escena.
        { ruta: 'recursos/plus-jakarta-sans.woff2', fuente: true, prioridad: 'high' },
        // Después la escena y el koi, con prioridad baja para no quitarle red al contenido.
        { ruta: 'recursos/escena.min.js', prioridad: 'low' },
        { ruta: 'recursos/koi-movil.glb', archivo: true, prioridad: 'low', media: '(max-width: 767px), (pointer: coarse)' },
        { ruta: 'recursos/koi.glb', archivo: true, prioridad: 'low', media: '(max-width: 767px), (pointer: coarse)', cumple: false },
      ],
    },
  },
];

/*!
 * i18n.js — Sitio bilingüe ES/EN del portafolio AAMF
 * ─────────────────────────────────────────────────────────────────────
 * Sin dependencias ni build. Se carga en el <head> de las páginas y
 * expone window.AAMF_I18N (en Node exporta el diccionario y catálogos
 * para que scripts/validar-datos.js pueda validarlos).
 *
 * Responsabilidades:
 *   - Idioma de la página según la URL: raíz = español, /en/ = inglés
 *     (<html lang> coincide con la carpeta). Los enlaces antiguos
 *     ?lang=es|en redirigen a la URL equivalente.
 *   - Traducir el DOM estático con data-i18n / data-i18n-html /
 *     data-i18n-placeholder / data-i18n-aria-label / data-i18n-content /
 *     data-i18n-title.
 *   - Traducir datos con pick() y catálogos fijos con catalogo().
 *   - Navegar entre la URL española y su pareja inglesa /en/ al pulsar
 *     ES/EN, conservando query y hash.
 * ─────────────────────────────────────────────────────────────────────
 */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.AAMF_I18N = api;
    if (typeof document !== 'undefined') api._iniciarNavegador();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const CLAVE_STORAGE = 'aamf-lang';
  const IDIOMA_DEFECTO = 'es';

  const DICCIONARIO = {
    es: {
      'nav.proyectos': 'Proyectos',
      'nav.contacto': 'Contacto',
      'nav.perfil': 'Perfil',

      'indice.titulo': 'Índice',
      'indice.header': 'índice',
      'indice.anio': 'Año',
      'indice.vista': 'Vista',

      'vista.grid': 'Red',
      'vista.lista': 'Lista',

      'filtros.anio': 'Año',
      'filtros.tipo': 'Tipo',
      'filtros.todos': 'Todos',
      'filtros.limpiar': 'Limpiar',
      'filtros.filtros': 'Filtros',
      'filtros.cerrar': 'Cerrar',

      'tipo.residencial': 'Residencial',
      'tipo.comercial': 'Comercial',
      'tipo.gastronomia': 'Gastronomía',

      'index.buscar': 'Buscar...',
      'index.cargando': 'Cargando proyectos...',
      'index.contador': 'Mostrando <span>{visible}</span> de <span>{total}</span> proyectos',

      'tema.oscuro': '● oscuro',
      'tema.claro': '○ claro',
      'tema.cambiar': 'Cambiar modo',

      'idioma.cambiar': 'Cambiar a inglés',

      'footer.copy': 'Alberto Manzano · Arquitecto · Veracruz, México · © 2026',

      'whatsapp.contacto': 'Contacto',
      'whatsapp.mensaje': 'Hola, me interesa conocer más sobre sus servicios.',

      'modal.indice': 'indice ○',
      'modal.anio': 'Año',
      'modal.programa': 'Programa',
      'modal.superficie': 'Superficie',
      'modal.estado': 'Estado',
      'modal.rol': 'Rol',

      'galeria.obraTerminada': '— OBRA TERMINADA',
      'galeria.procesoObra': '— PROCESO DE OBRA',
      'galeria.proyectoRender': '— PROYECTO Y RENDER',

      'perfil.tituloGrande': 'PER<br>FIL',
      'perfil.areas': '— Áreas de práctica',
      'perfil.trayectoria': '— Trayectoria',
      'perfil.formacion': '— Formación',
      'perfil.herramientas': '— Herramientas',
      'perfil.ubicacion': 'Veracruz, México',
      'perfil.rolDefault': 'Arquitecto',
      'perfil.error': 'No se pudo cargar la información de perfil.',

      'contacto.tituloGrande': 'CON<br>TAC<br>TO',
      'contacto.telefono': 'Teléfono',
      'contacto.correo': 'Correo',
      'contacto.ubicacion': '— Ubicación',
      'contacto.redes': '— Redes sociales',
      'contacto.cta': 'Iniciar conversación',
      'contacto.sinRedes': 'No hay redes sociales activas.',
      'contacto.cargando': 'Cargando...',
      'contacto.error': 'No se pudo cargar la información de contacto.',
      'contacto.rolDefault': 'Arquitecto',

      'meta.index.titulo': 'AAMF — Proyectos',
      'meta.index.descripcion': 'AAMF — Estudio de arquitectura con proyectos residenciales, comerciales y gastronómicos en Veracruz, México.',
      'meta.index.ogTitulo': 'AAMF — Estudio de Arquitectura',
      'meta.index.ogDescripcion': 'Portafolio de arquitectura: proyectos residenciales, comerciales y gastronómicos en Veracruz, México.',
      'meta.perfil.titulo': 'AAMF — Perfil',
      'meta.perfil.descripcion': 'Perfil — Alberto Antonio Manzano Fonseca, Arquitecto. Veracruz, México.',
      'meta.contacto.titulo': 'AAMF — Contacto',
      'meta.contacto.descripcion': 'Contacto — AAMF Estudio de Arquitectura, Veracruz México.',
    },

    en: {
      'nav.proyectos': 'Projects',
      'nav.contacto': 'Contact',
      'nav.perfil': 'Profile',

      'indice.titulo': 'Index',
      'indice.header': 'index',
      'indice.anio': 'Year',
      'indice.vista': 'View',

      'vista.grid': 'Grid',
      'vista.lista': 'List',

      'filtros.anio': 'Year',
      'filtros.tipo': 'Type',
      'filtros.todos': 'All',
      'filtros.limpiar': 'Clear',
      'filtros.filtros': 'Filters',
      'filtros.cerrar': 'Close',

      'tipo.residencial': 'Residential',
      'tipo.comercial': 'Commercial',
      'tipo.gastronomia': 'Hospitality',

      'index.buscar': 'Search...',
      'index.cargando': 'Loading projects...',
      'index.contador': 'Showing <span>{visible}</span> of <span>{total}</span> projects',

      'tema.oscuro': '● dark',
      'tema.claro': '○ light',
      'tema.cambiar': 'Toggle theme',

      'idioma.cambiar': 'Switch to Spanish',

      'footer.copy': 'Alberto Manzano · Architect · Veracruz, Mexico · © 2026',

      'whatsapp.contacto': 'Contact',
      'whatsapp.mensaje': "Hello, I'm interested in learning more about your services.",

      'modal.indice': 'index ○',
      'modal.anio': 'Year',
      'modal.programa': 'Program',
      'modal.superficie': 'Area',
      'modal.estado': 'Status',
      'modal.rol': 'Role',

      'galeria.obraTerminada': '— COMPLETED WORK',
      'galeria.procesoObra': '— CONSTRUCTION PROCESS',
      'galeria.proyectoRender': '— DESIGN AND RENDER',

      'perfil.tituloGrande': 'PRO<br>FILE',
      'perfil.areas': '— Areas of Practice',
      'perfil.trayectoria': '— Experience',
      'perfil.formacion': '— Education',
      'perfil.herramientas': '— Tools',
      'perfil.ubicacion': 'Veracruz, Mexico',
      'perfil.rolDefault': 'Architect',
      'perfil.error': 'Could not load profile information.',

      'contacto.tituloGrande': 'CON<br>TACT',
      'contacto.telefono': 'Phone',
      'contacto.correo': 'Email',
      'contacto.ubicacion': '— Location',
      'contacto.redes': '— Social Media',
      'contacto.cta': 'Start a conversation',
      'contacto.sinRedes': 'No active social networks.',
      'contacto.cargando': 'Loading...',
      'contacto.error': 'Could not load contact information.',
      'contacto.rolDefault': 'Architect',

      'meta.index.titulo': 'AAMF — Projects',
      'meta.index.descripcion': 'AAMF — Architecture studio with residential, commercial and hospitality projects in Veracruz, Mexico.',
      'meta.index.ogTitulo': 'AAMF — Architecture Studio',
      'meta.index.ogDescripcion': 'Architecture portfolio: residential, commercial and hospitality projects in Veracruz, Mexico.',
      'meta.perfil.titulo': 'AAMF — Profile',
      'meta.perfil.descripcion': 'Profile — Alberto Antonio Manzano Fonseca, Architect. Veracruz, Mexico.',
      'meta.contacto.titulo': 'AAMF — Contact',
      'meta.contacto.descripcion': 'Contact — AAMF Architecture Studio, Veracruz, Mexico.',
    },
  };

  // Catálogos fijos: en español se muestra el valor original del JSON;
  // en inglés se usa el mapa. Si un valor no está aquí, cae al español
  // (y validar-datos.js avisa del valor sin traducir).
  const CATALOGOS = {
    estados: {
      'Construido': 'Built',
      'En construcción': 'Under Construction',
      'Proyecto': 'Design',
    },
    roles: {
      'Diseño': 'Design',
      'Supervisión': 'Supervision',
      'Residente de Obra': 'Site Supervisor',
      'Residente Técnico': 'Technical Site Supervisor',
      'Superintendente de Obra': 'Construction Superintendent',
      'Project Manager': 'Project Manager',
    },
    areas: {
      'Residencial': 'Residential',
      'Comercial': 'Commercial',
      'Gastronomía': 'Hospitality',
      'Corporativo': 'Corporate',
      'Interiorismo': 'Interior Design',
      'Paisajismo': 'Landscape Design',
      'Cultural': 'Cultural',
      'Educativo': 'Educational',
      'Hotelero': 'Hospitality',
      'Salud': 'Healthcare',
      'Industrial': 'Industrial',
      'Uso Mixto': 'Mixed Use',
      'Espacio Público': 'Public Space',
      'Diseño Urbano': 'Urban Design',
      'Arquitectura Sustentable': 'Sustainable Architecture',
      'Remodelación': 'Renovation',
      'Diseño Conceptual': 'Conceptual Design',
    },
    tipos: {
      'residencial': 'Residential',
      'multifamiliar': 'Multifamily',
      'vivienda-vertical': 'Vertical Housing',
      'hospitality': 'Hospitality',
      'hotelero': 'Hotel',
      'gastronomia': 'Hospitality',
      'bars-lounge': 'Bars & Lounge',
      'comercial': 'Commercial',
      'retail': 'Retail',
      'corporativo': 'Corporate / Offices',
      'interiorismo': 'Interior Design',
      'interior-design': 'Interior Design',
      'paisajismo': 'Landscape Design',
      'landscape-design': 'Landscape Design',
      'uso-mixto': 'Mixed Use',
      'mixed-use': 'Mixed Use',
      'cultural': 'Cultural',
      'educativo': 'Educational',
      'wellness': 'Wellness',
      'espacio-publico': 'Public Space',
      'master-planning': 'Master Planning',
      'diseno-urbano': 'Urban Design',
      'salud': 'Health / Clinics',
      'industrial': 'Industrial',
      'remodelacion': 'Renovation & Restoration',
      'sustentable': 'Sustainable Architecture',
      'recreativo': 'Recreational Spaces',
      'rooftops': 'Rooftops & Beach Clubs',
      'diseno-conceptual': 'Conceptual Design',
    },
  };

  let idiomaActual = IDIOMA_DEFECTO;
  let langPagina = IDIOMA_DEFECTO;
  let inicializado = false;

  function normalizarIdioma(valor) {
    const v = String(valor || '').trim().toLowerCase();
    if (v === 'en' || v.startsWith('en-')) return 'en';
    if (v === 'es' || v.startsWith('es-')) return 'es';
    return null;
  }

  function leerStorage() {
    try { return normalizarIdioma(localStorage.getItem(CLAVE_STORAGE)); } catch (e) { return null; }
  }

  function guardarStorage(lang) {
    try { localStorage.setItem(CLAVE_STORAGE, lang); } catch (e) { /* silencioso */ }
  }

  function leerQuery() {
    try {
      if (typeof window === 'undefined') return null;
      return normalizarIdioma(new URLSearchParams(window.location.search).get('lang'));
    } catch (e) { return null; }
  }

  function idioma() {
    return idiomaActual;
  }

  function t(clave, vars) {
    let texto = DICCIONARIO[idiomaActual] && DICCIONARIO[idiomaActual][clave];
    if (texto == null) texto = DICCIONARIO.es[clave];
    if (texto == null) return clave;
    if (vars) {
      texto = texto.replace(/\{(\w+)\}/g, (m, k) =>
        Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m
      );
    }
    return texto;
  }

  /** Devuelve campo_en si el idioma es inglés y tiene texto; si no, campo. */
  function pick(obj, campo) {
    if (!obj) return '';
    if (idiomaActual === 'en') {
      const en = obj[campo + '_en'];
      if (typeof en === 'string' && en.trim() !== '') return en;
    }
    const es = obj[campo];
    return es == null ? '' : es;
  }

  /** Traduce un valor de catálogo fijo (estados, roles, areas, tipos). */
  function catalogo(categoria, valor) {
    if (idiomaActual !== 'en') return valor;
    const mapa = CATALOGOS[categoria];
    return (mapa && Object.prototype.hasOwnProperty.call(mapa, valor)) ? mapa[valor] : valor;
  }

  /** En inglés convierte "Actualidad" en "Present" dentro de períodos. */
  function periodo(texto) {
    if (idiomaActual !== 'en') return texto;
    return String(texto == null ? '' : texto).replace(/\bActualidad\b/g, 'Present');
  }

  /** Prefijo de rutas para recursos compartidos (las páginas /en/ usan data-base="../"). */
  function url(ruta) {
    const base = (typeof document !== 'undefined' && document.documentElement.dataset.base) || '';
    return base + ruta;
  }

  // ── URLs por idioma (Fase 2) ───────────────────────────────────────
  // Las páginas en español viven en la raíz y su pareja en inglés en /en/.
  // Se conserva la ruta base de GitHub Pages (/portafolio-aamf/...).
  function esRutaEn(pathname) {
    return /\/en(?=\/|$)/.test(String(pathname || ''));
  }

  function quitarPrefijoEn(pathname) {
    let ruta = String(pathname || '/').replace(/\/en(?=\/|$)/, '');
    if (!ruta) ruta = '/';
    if (ruta === '/index.html') return '/';
    return ruta;
  }

  function ponerPrefijoEn(pathname) {
    const ruta = String(pathname || '/');
    if (esRutaEn(ruta)) return ruta;
    if (ruta.endsWith('/')) return ruta + 'en/';
    const i = ruta.lastIndexOf('/');
    const dir = i >= 0 ? ruta.slice(0, i) : '';
    const archivo = i >= 0 ? ruta.slice(i + 1) : ruta;
    if (archivo === 'index.html') return (dir || '') + '/en/';
    return dir + '/en/' + archivo;
  }

  /** Ruta relativa (con query y hash) de la misma página en otro idioma. */
  function urlIdioma(destino) {
    const lang = normalizarIdioma(destino) || IDIOMA_DEFECTO;
    if (typeof window === 'undefined') return '/';
    try {
      const u = new URL(window.location.href);
      const ruta = lang === 'en' ? ponerPrefijoEn(u.pathname) : quitarPrefijoEn(u.pathname);
      u.searchParams.delete('lang');
      return ruta + (u.search ? u.search : '') + u.hash;
    } catch (e) {
      return lang === 'en' ? '/en/' : '/';
    }
  }

  function urlWhatsApp(telefono) {
    return `https://wa.me/52${telefono}?text=${encodeURIComponent(t('whatsapp.mensaje'))}`;
  }

  function aplicarEstaticos() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-html]').forEach(el => {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria-label')));
    });
    document.querySelectorAll('[data-i18n-content]').forEach(el => {
      el.setAttribute('content', t(el.getAttribute('data-i18n-content')));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
    });
  }

  function actualizarBotonIdioma() {
    const btn = document.getElementById('langToggle');
    if (!btn) return;
    btn.setAttribute('aria-label', t('idioma.cambiar'));
    btn.setAttribute('title', t('idioma.cambiar'));
  }

  function quitarQueryIdioma() {
    if (typeof window === 'undefined' || !window.history || !window.history.replaceState) return;
    try {
      const u = new URL(window.location.href);
      if (!u.searchParams.has('lang')) return;
      u.searchParams.delete('lang');
      window.history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash);
    } catch (e) { /* file:// u otro entorno sin history */ }
  }

  function mostrarIdioma() {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('lang', idiomaActual);
    document.documentElement.setAttribute('data-lang', idiomaActual);
    aplicarEstaticos();
    actualizarBotonIdioma();
  }

  function setIdioma(lang, opciones) {
    const nuevo = normalizarIdioma(lang) || IDIOMA_DEFECTO;
    guardarStorage(nuevo);

    // Fase 2: cada idioma tiene su URL. Si se pide el otro idioma, se
    // navega a la página equivalente en lugar de traducir en el mismo sitio.
    if (typeof window !== 'undefined' && window.location && !(opciones && opciones.sinNavegar)) {
      if (nuevo !== langPagina) window.location.href = urlIdioma(nuevo);
      return;
    }

    // Modo sin navegación (pruebas o vistas previas).
    const anterior = idiomaActual;
    idiomaActual = nuevo;
    mostrarIdioma();
    if (opciones && opciones.silencioso) return;
    if (typeof document !== 'undefined' && anterior !== nuevo) {
      document.dispatchEvent(new CustomEvent('aamf:langchange', {
        detail: { lang: nuevo, anterior },
      }));
    }
  }

  function alternarIdioma() {
    setIdioma(langPagina === 'es' ? 'en' : 'es');
  }

  function iniciarNavegador() {
    if (inicializado || typeof document === 'undefined') return;
    inicializado = true;

    // Idioma de la página según <html lang> (en /en/ es "en").
    langPagina = normalizarIdioma(document.documentElement.getAttribute('lang')) || IDIOMA_DEFECTO;

    // Compatibilidad con enlaces de Fase 1: ?lang=en|es redirige a la URL
    // equivalente (/en/... o raíz) conservando query y hash.
    const porQuery = leerQuery();
    if (porQuery && porQuery !== langPagina) {
      guardarStorage(porQuery);
      const destino = urlIdioma(porQuery);
      try { window.location.replace(destino); } catch (e) { window.location.href = destino; }
      return;
    }

    // En Fase 2 la URL manda: /en/ siempre es inglés y la raíz español.
    idiomaActual = langPagina;
    guardarStorage(idiomaActual);
    mostrarIdioma();
    if (porQuery === langPagina) quitarQueryIdioma();

    const alListo = () => {
      // El DOM completo ya existe: traduce textos estáticos del body.
      mostrarIdioma();
      const btn = document.getElementById('langToggle');
      if (btn) btn.addEventListener('click', alternarIdioma);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', alListo);
    } else {
      alListo();
    }
  }

  return {
    CLAVE_STORAGE,
    DICCIONARIO,
    CATALOGOS,
    idioma,
    t,
    pick,
    catalogo,
    periodo,
    url,
    urlIdioma,
    urlWhatsApp,
    setIdioma,
    alternarIdioma,
    aplicarEstaticos,
    _iniciarNavegador: iniciarNavegador,
  };
});

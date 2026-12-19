/*!
 * i18n.js — Sitio bilingüe ES/EN del portafolio AAMF
 * ─────────────────────────────────────────────────────────────────────
 * Sin dependencias ni build. Se carga en el <head> de las páginas y
 * expone window.AAMF_I18N (en Node exporta el diccionario y catálogos
 * para que scripts/validar-datos.js pueda validarlos).
 *
 * Responsabilidades:
 *   - Idioma inicial: ?lang=es|en → localStorage → <html lang> → es.
 *   - Traducir el DOM estático con data-i18n / data-i18n-html /
 *     data-i18n-placeholder / data-i18n-aria-label / data-i18n-content /
 *     data-i18n-title.
 *   - Traducir datos con pick() y catálogos fijos con catalogo().
 *   - Mantener ?lang=en en la URL (Fase 1) y emitir "aamf:langchange"
 *     para que cada página vuelva a renderizar su contenido dinámico.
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

  /** Prefijo de rutas para Fase 2 (/en/ usará data-base="../"). */
  function url(ruta) {
    const base = (typeof document !== 'undefined' && document.documentElement.dataset.base) || '';
    return base + ruta;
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

  function sincronizarUrl() {
    if (typeof window === 'undefined' || !window.history || !window.history.replaceState) return;
    // En Fase 1 las páginas base son lang="es": se conserva ?lang=en en la URL
    // para que copiar el enlace mantenga el idioma. En Fase 2 (/en/) no se toca.
    if (langPagina !== 'es') return;
    try {
      const u = new URL(window.location.href);
      if (idiomaActual === 'en') u.searchParams.set('lang', 'en');
      else u.searchParams.delete('lang');
      const destino = u.pathname + (u.search ? u.search : '') + u.hash;
      const actual = window.location.pathname + window.location.search + window.location.hash;
      if (destino !== actual) window.history.replaceState(null, '', destino);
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
    const anterior = idiomaActual;
    idiomaActual = nuevo;
    guardarStorage(nuevo);
    mostrarIdioma();
    sincronizarUrl();
    if (opciones && opciones.silencioso) return;
    if (typeof document !== 'undefined' && anterior !== nuevo) {
      document.dispatchEvent(new CustomEvent('aamf:langchange', {
        detail: { lang: nuevo, anterior },
      }));
    }
  }

  function alternarIdioma() {
    setIdioma(idiomaActual === 'es' ? 'en' : 'es');
  }

  function iniciarNavegador() {
    if (inicializado || typeof document === 'undefined') return;
    inicializado = true;

    // Idioma por defecto de la página ANTES de aplicar la preferencia.
    langPagina = normalizarIdioma(document.documentElement.getAttribute('lang')) || IDIOMA_DEFECTO;

    // Prioridad: ?lang= → localStorage → <html lang> → es.
    const porQuery = leerQuery();
    const porStorage = leerStorage();
    const porHtml = normalizarIdioma(document.documentElement.getAttribute('lang'));
    idiomaActual = porQuery || porStorage || porHtml || IDIOMA_DEFECTO;

    guardarStorage(idiomaActual);
    mostrarIdioma();
    if (langPagina === 'es') sincronizarUrl();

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
    urlWhatsApp,
    setIdioma,
    alternarIdioma,
    aplicarEstaticos,
    _iniciarNavegador: iniciarNavegador,
  };
});

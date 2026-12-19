/**
 * validar-datos.js
 * ─────────────────────────────────────────────────────────────────────
 * Validación de contenido del portafolio. Se ejecuta en:
 *   - GitHub Actions (.github/workflows/validar-datos.yml) en cada push
 *   - Local: npm run validar-datos
 *
 * Contexto: el build de Netlify es un no-op (echo) y siempre "pasa",
 * así que un JSON roto o un index.json desincronizado llegaría a
 * producción sin que nadie lo detecte. Este script no bloquea el push
 * directo de server.js; solo deja constancia en la pestaña Actions.
 *
 * Comprueba:
 *   1. Todos los .json bajo data/ son JSON válido.
 *   2. data/proyectos/index.json tiene slugs únicos y coincide con los
 *      archivos reales de data/proyectos/ (sin faltantes ni huérfanos).
 *   3. Cada proyecto tiene los campos esperados, del tipo correcto y
 *      su versión en inglés (_en) cuando el texto en español existe.
 *   4. data/perfil.json y data/contacto.json tienen estructura válida
 *      y sus campos en inglés completos.
 *   5. Los catálogos fijos (estado, tipo, roles, áreas) usados en los
 *      datos tienen traducción en i18n.js, y los diccionarios es/en
 *      tienen las mismas claves.
 *   6. Las páginas /en/ generadas por scripts/generar-en.js están al día.
 *   7. El vendor de Decap CMS está completo y coincide con package.json.
 */

const fs   = require('fs');
const path = require('path');
const { verificarVendor } = require('./verificar-vendor');
const { construirPaginasEn } = require('./generar-en');
const i18n = require('../i18n.js');

const ROOT          = path.join(__dirname, '..');
const DATA_DIR      = path.join(ROOT, 'data');
const PROYECTOS_DIR = path.join(DATA_DIR, 'proyectos');
const INDEX_FILE    = path.join(PROYECTOS_DIR, 'index.json');

const errores = [];

function esTextoNoVacio(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

/** Recorre data/ y valida que cada .json sea parseable. Devuelve los parseados. */
function validarJsonData(dir = DATA_DIR, encontrados = {}) {
  if (!fs.existsSync(dir)) {
    errores.push(`No existe la carpeta ${path.relative(ROOT, dir)}`);
    return encontrados;
  }
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    const ruta = path.join(dir, entrada.name);
    const rel  = path.relative(ROOT, ruta).split(path.sep).join('/');
    if (entrada.isDirectory()) {
      validarJsonData(ruta, encontrados);
    } else if (entrada.name.endsWith('.json')) {
      try {
        encontrados[rel] = JSON.parse(fs.readFileSync(ruta, 'utf8'));
      } catch (e) {
        errores.push(`${rel}: JSON inválido (${e.message})`);
      }
    }
  }
  return encontrados;
}

/** Valida que el par campo / campo_en sea coherente. */
function validarBilingue(donde, obj, campo, opciones = {}) {
  const {
    obligatorioEs = false,
    obligatorioEn = true,
    campoEn = campo + '_en',
  } = opciones;
  const es = obj[campo];
  const en = obj[campoEn];

  if (obligatorioEs && !esTextoNoVacio(es)) {
    errores.push(`${donde}: falta "${campo}" o está vacío`);
  }

  if (en !== undefined && en !== null && typeof en !== 'string') {
    errores.push(`${donde}: "${campoEn}" debe ser texto`);
    return;
  }

  const hayEs = esTextoNoVacio(es);
  if (obligatorioEn && hayEs && !esTextoNoVacio(en)) {
    errores.push(`${donde}: falta "${campoEn}" o está vacío (el texto en español sí existe)`);
  }
}

/** Valida que un valor de catálogo tenga traducción en i18n.js. */
function validarCatalogo(donde, categoria, valor) {
  if (!esTextoNoVacio(valor)) return;
  const mapa = i18n.CATALOGOS && i18n.CATALOGOS[categoria];
  if (!mapa || !Object.prototype.hasOwnProperty.call(mapa, valor) || !esTextoNoVacio(mapa[valor])) {
    errores.push(`${donde}: "${valor}" no tiene traducción en CATALOGOS.${categoria} de i18n.js`);
  }
}

/** Valida los diccionarios de interfaz y catálogos de i18n.js. */
function validarDiccionario() {
  const es = i18n.DICCIONARIO && i18n.DICCIONARIO.es;
  const en = i18n.DICCIONARIO && i18n.DICCIONARIO.en;
  if (!es || !en) {
    errores.push('i18n.js: falta DICCIONARIO.es o DICCIONARIO.en');
    return;
  }
  const clavesEs = Object.keys(es);
  const clavesEn = Object.keys(en);
  const faltanEn = clavesEs.filter(k => !(k in en));
  const faltanEs = clavesEn.filter(k => !(k in es));
  if (faltanEn.length) {
    errores.push(`i18n.js: faltan traducciones en inglés para: ${faltanEn.join(', ')}`);
  }
  if (faltanEs.length) {
    errores.push(`i18n.js: faltan textos en español para: ${faltanEs.join(', ')}`);
  }
  for (const [idioma, dict] of [['es', es], ['en', en]]) {
    for (const [clave, valor] of Object.entries(dict)) {
      if (!esTextoNoVacio(valor)) {
        errores.push(`i18n.js: DICCIONARIO.${idioma}["${clave}"] está vacío`);
      }
    }
  }
  for (const [categoria, mapa] of Object.entries(i18n.CATALOGOS || {})) {
    for (const [valor, traduccion] of Object.entries(mapa || {})) {
      if (!esTextoNoVacio(traduccion)) {
        errores.push(`i18n.js: CATALOGOS.${categoria}["${valor}"] sin traducción`);
      }
    }
  }
}

/** Valida los campos de un proyecto individual. */
function validarProyecto(slug, p) {
  const donde = `data/proyectos/${slug}.json`;

  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    errores.push(`${donde}: el contenido debe ser un objeto JSON`);
    return;
  }

  const textosObligatorios = [
    'nombre', 'ubicacion', 'tipo', 'programa', 'area', 'estado', 'portada',
  ];
  for (const campo of textosObligatorios) {
    if (!esTextoNoVacio(p[campo])) {
      errores.push(`${donde}: falta "${campo}" o está vacío`);
    }
  }

  validarBilingue(donde, p, 'nombre', { obligatorioEn: false });
  validarBilingue(donde, p, 'ubicacion', { obligatorioEs: true, obligatorioEn: true });
  validarBilingue(donde, p, 'programa', { obligatorioEs: true, obligatorioEn: true });

  for (const campo of ['descripcion_1', 'descripcion_2']) {
    if (typeof p[campo] !== 'string') {
      errores.push(`${donde}: falta "${campo}" o no es texto`);
    }
    validarBilingue(donde, p, campo, { obligatorioEn: true });
  }

  validarCatalogo(donde, 'tipos', p.tipo);
  validarCatalogo(donde, 'estados', p.estado);

  if (typeof p.year !== 'number' || !Number.isFinite(p.year)) {
    errores.push(`${donde}: "year" debe ser un número`);
  }

  if (!Array.isArray(p.galeria)) {
    errores.push(`${donde}: "galeria" debe ser una lista`);
  } else {
    p.galeria.forEach((url, i) => {
      if (!esTextoNoVacio(url)) {
        errores.push(`${donde}: galeria[${i}] está vacío o no es texto`);
      }
    });
  }

  if (!p.colaboracion || typeof p.colaboracion !== 'object' || Array.isArray(p.colaboracion)) {
    errores.push(`${donde}: falta "colaboracion" o no es un objeto`);
  } else {
    if (typeof p.colaboracion.activa !== 'boolean') {
      errores.push(`${donde}: "colaboracion.activa" debe ser true/false`);
    }
    if (Array.isArray(p.colaboracion.roles)) {
      p.colaboracion.roles.forEach((rol, i) => {
        if (!esTextoNoVacio(rol)) {
          errores.push(`${donde}: colaboracion.roles[${i}] está vacío o no es texto`);
        } else {
          validarCatalogo(`${donde} colaboracion.roles[${i}]`, 'roles', rol);
        }
      });
    } else if (p.colaboracion.roles != null) {
      errores.push(`${donde}: "colaboracion.roles" debe ser una lista`);
    }
  }
}

/** Valida data/perfil.json. */
function validarPerfil(perfil, donde = 'data/perfil.json') {
  if (!perfil || typeof perfil !== 'object' || Array.isArray(perfil)) {
    errores.push(`${donde}: el contenido debe ser un objeto JSON`);
    return;
  }

  for (const campo of ['nombre', 'titulo', 'sintesis']) {
    if (!esTextoNoVacio(perfil[campo])) {
      errores.push(`${donde}: falta "${campo}" o está vacío`);
    }
  }
  validarBilingue(donde, perfil, 'titulo', { obligatorioEn: true });
  validarBilingue(donde, perfil, 'sintesis', { obligatorioEn: true });

  if (!Array.isArray(perfil.areas)) {
    errores.push(`${donde}: "areas" debe ser una lista`);
  } else {
    perfil.areas.forEach((area, i) => {
      if (!esTextoNoVacio(area)) {
        errores.push(`${donde}: areas[${i}] está vacío o no es texto`);
      } else {
        validarCatalogo(`${donde} areas[${i}]`, 'areas', area);
      }
    });
  }

  if (!Array.isArray(perfil.experiencia)) {
    errores.push(`${donde}: "experiencia" debe ser una lista`);
  } else {
    perfil.experiencia.forEach((item, i) => {
      const d = `${donde} experiencia[${i}]`;
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errores.push(`${d}: debe ser un objeto`);
        return;
      }
      for (const campo of ['empresa', 'periodo']) {
        if (!esTextoNoVacio(item[campo])) errores.push(`${d}: falta "${campo}" o está vacío`);
      }
      validarBilingue(d, item, 'rol', { obligatorioEs: true, obligatorioEn: true });
    });
  }

  if (!Array.isArray(perfil.formacion)) {
    errores.push(`${donde}: "formacion" debe ser una lista`);
  } else {
    perfil.formacion.forEach((item, i) => {
      const d = `${donde} formacion[${i}]`;
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errores.push(`${d}: debe ser un objeto`);
        return;
      }
      for (const campo of ['institucion', 'periodo']) {
        if (!esTextoNoVacio(item[campo])) errores.push(`${d}: falta "${campo}" o está vacío`);
      }
      validarBilingue(d, item, 'titulo', { obligatorioEs: true, obligatorioEn: true });
      validarBilingue(d, item, 'ubicacion', { obligatorioEn: true });
    });
  }

  if (!Array.isArray(perfil.herramientas)) {
    errores.push(`${donde}: "herramientas" debe ser una lista`);
  } else {
    perfil.herramientas.forEach((h, i) => {
      if (!esTextoNoVacio(h)) errores.push(`${donde}: herramientas[${i}] está vacío o no es texto`);
    });
  }
}

/** Valida data/contacto.json. */
function validarContacto(contacto, donde = 'data/contacto.json') {
  if (!contacto || typeof contacto !== 'object' || Array.isArray(contacto)) {
    errores.push(`${donde}: el contenido debe ser un objeto JSON`);
    return;
  }

  for (const campo of ['nombre', 'titulo', 'telefono', 'correo', 'ubicacion', 'descripcion']) {
    if (!esTextoNoVacio(contacto[campo])) {
      errores.push(`${donde}: falta "${campo}" o está vacío`);
    }
  }
  validarBilingue(donde, contacto, 'titulo', { obligatorioEn: true });
  validarBilingue(donde, contacto, 'ubicacion', { obligatorioEn: true });
  validarBilingue(donde, contacto, 'descripcion', { obligatorioEn: true });

  if (!Array.isArray(contacto.redes)) {
    errores.push(`${donde}: "redes" debe ser una lista`);
  } else {
    contacto.redes.forEach((red, i) => {
      const d = `${donde} redes[${i}]`;
      if (!red || typeof red !== 'object' || Array.isArray(red)) {
        errores.push(`${d}: debe ser un objeto`);
        return;
      }
      if (!esTextoNoVacio(red.nombre)) errores.push(`${d}: falta "nombre" o está vacío`);
      if (!esTextoNoVacio(red.url)) errores.push(`${d}: falta "url" o está vacío`);
    });
  }
}

// ── 1. Diccionario i18n ───────────────────────────────────────────────
validarDiccionario();

// ── 2. JSON válidos bajo data/ ────────────────────────────────────────
const jsons = validarJsonData();

// ── 3. index.json ↔ archivos reales ───────────────────────────────────
let slugsIndex = null;
const indexPath = 'data/proyectos/index.json';
if (!jsons[indexPath]) {
  errores.push(`${indexPath}: no existe o no es JSON válido`);
} else {
  const idx = jsons[indexPath];
  if (!Array.isArray(idx.slugs)) {
    errores.push(`${indexPath}: "slugs" debe ser una lista`);
  } else {
    slugsIndex = idx.slugs;
    const vistos = new Set();
    for (const s of slugsIndex) {
      if (!esTextoNoVacio(s)) {
        errores.push(`${indexPath}: hay un slug vacío o no textual`);
      } else if (vistos.has(s)) {
        errores.push(`${indexPath}: slug duplicado "${s}"`);
      }
      vistos.add(s);
    }
  }
}

const archivosProyectos = fs.existsSync(PROYECTOS_DIR)
  ? fs.readdirSync(PROYECTOS_DIR)
      .filter(f => f.endsWith('.json') && f !== 'index.json')
      .map(f => f.replace(/\.json$/, ''))
      .sort()
  : [];

if (Array.isArray(slugsIndex)) {
  const enIndex = [...slugsIndex].sort();
  const faltanEnIndex = archivosProyectos.filter(s => !slugsIndex.includes(s));
  const sinArchivo   = slugsIndex.filter(s => !archivosProyectos.includes(s));
  if (faltanEnIndex.length) {
    errores.push(`${indexPath}: faltan slugs de archivos existentes: ${faltanEnIndex.join(', ')}`);
  }
  if (sinArchivo.length) {
    errores.push(`${indexPath}: slugs sin archivo .json: ${sinArchivo.join(', ')}`);
  }

  // ── 4. Validar cada proyecto listado ────────────────────────────────
  for (const slug of enIndex) {
    const rel = `data/proyectos/${slug}.json`;
    if (jsons[rel]) validarProyecto(slug, jsons[rel]);
  }
}

// ── 5. Perfil y contacto ──────────────────────────────────────────────
if (!jsons['data/perfil.json']) {
  errores.push('data/perfil.json: no existe o no es JSON válido');
} else {
  validarPerfil(jsons['data/perfil.json']);
}

if (!jsons['data/contacto.json']) {
  errores.push('data/contacto.json: no existe o no es JSON válido');
} else {
  validarContacto(jsons['data/contacto.json']);
}

// ── 6. Páginas /en/ generadas ─────────────────────────────────────────
function validarPaginasEn() {
  let paginas;
  try {
    paginas = construirPaginasEn();
  } catch (e) {
    errores.push(`en/: no se pudieron generar las páginas (${e.message})`);
    return;
  }
  for (const [rel, esperado] of Object.entries(paginas)) {
    const ruta = path.join(ROOT, rel);
    if (!fs.existsSync(ruta)) {
      errores.push(`${rel}: no existe; ejecuta "npm run generar-en"`);
      continue;
    }
    const actual = fs.readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
    if (actual !== esperado.replace(/\r\n/g, '\n')) {
      errores.push(`${rel}: está desactualizado; ejecuta "npm run generar-en"`);
    }
  }
}
validarPaginasEn();

// ── 7. Vendor del CMS ─────────────────────────────────────────────────
const vendor = verificarVendor();
if (!vendor.ok) {
  for (const e of vendor.errores) errores.push(`vendor CMS: ${e}`);
}

// ── Resultado ─────────────────────────────────────────────────────────
if (errores.length) {
  console.error(`[validar-datos] ${errores.length} error(es):`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `[validar-datos] OK - ${archivosProyectos.length} proyectos bilingües válidos, ` +
  `perfil y contacto bilingües válidos, index.json sincronizado, ` +
  `diccionario i18n coherente, páginas /en/ actualizadas y decap-cms ${vendor.versionVendor}`
);

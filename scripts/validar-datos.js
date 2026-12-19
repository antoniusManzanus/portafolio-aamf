/**
 * validar-datos.js
 * ─────────────────────────────────────────────────────────────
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
 *   3. Cada proyecto tiene los campos esperados y del tipo correcto.
 *   4. El vendor de Decap CMS está completo y coincide con package.json.
 */

const fs   = require('fs');
const path = require('path');
const { verificarVendor } = require('./verificar-vendor');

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

  for (const campo of ['descripcion_1', 'descripcion_2']) {
    if (typeof p[campo] !== 'string') {
      errores.push(`${donde}: falta "${campo}" o no es texto`);
    }
  }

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
        }
      });
    } else if (p.colaboracion.roles != null) {
      errores.push(`${donde}: "colaboracion.roles" debe ser una lista`);
    }
  }
}

// ─── 1. JSON válidos bajo data/ ──────────────────────────────────────────────
const jsons = validarJsonData();

// ─── 2. index.json ↔ archivos reales ─────────────────────────────────────────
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

  // ─── 3. Validar cada proyecto listado ──────────────────────────────────────
  for (const slug of enIndex) {
    const rel = `data/proyectos/${slug}.json`;
    if (jsons[rel]) validarProyecto(slug, jsons[rel]);
  }
}

// ─── 4. Vendor del CMS ───────────────────────────────────────────────────────
const vendor = verificarVendor();
if (!vendor.ok) {
  for (const e of vendor.errores) errores.push(`vendor CMS: ${e}`);
}

// ─── Resultado ───────────────────────────────────────────────────────────────
if (errores.length) {
  console.error(`[validar-datos] ${errores.length} error(es):`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `[validar-datos] OK — ${archivosProyectos.length} proyectos válidos, ` +
  `index.json sincronizado, JSON de data/ válidos y decap-cms ${vendor.versionVendor}`
);

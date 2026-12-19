#!/usr/bin/env node
/**
 * generar-en.js
 * ─────────────────────────────────────────────────────────────────────
 * Genera las páginas estáticas en inglés bajo /en/ a partir de las
 * plantillas españolas de la raíz y del diccionario de i18n.js.
 *
 * Por qué existe: el sitio se publica tal cual (Netlify no ejecuta build
 * y GitHub Pages sirve archivos estáticos). Las páginas /en/ deben tener
 * su propio HTML con lang="en", título, descripción, canonical y
 * hreflang en inglés para que los buscadores indexen ambas versiones.
 *
 * Uso:
 *   npm run generar-en
 *
 * Las páginas generadas se comitean. `scripts/validar-datos.js` avisa si
 * quedaron desactualizadas después de cambiar una plantilla o i18n.js.
 * Los datos (proyectos, perfil, contacto) NO se copian aquí: siguen
 * cargándose desde data/*.json con los campos _en.
 * ─────────────────────────────────────────────────────────────────────
 */

const fs   = require('fs');
const path = require('path');
const i18n = require('../i18n.js');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://iridescent-malasada-2c59e5.netlify.app';

// Ruta pública de cada página en ambos idiomas. La raíz usa "/" para
// index.html y "/en/" para en/index.html (canonical sin archivo).
const PAGINAS = [
  { archivo: 'index.html',    rutaEs: '/',             rutaEn: '/en/' },
  { archivo: 'perfil.html',   rutaEs: '/perfil.html',  rutaEn: '/en/perfil.html' },
  { archivo: 'contacto.html', rutaEs: '/contacto.html', rutaEn: '/en/contacto.html' },
];

function escaparHtml(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escaparAtributo(texto) {
  return escaparHtml(texto).replace(/"/g, '&quot;');
}

function reemplazar(html, regex, reemplazo, descripcion, archivo) {
  let encontrado = false;
  const resultado = html.replace(regex, (...args) => {
    encontrado = true;
    return typeof reemplazo === 'function' ? reemplazo(...args) : reemplazo;
  });
  if (!encontrado) {
    throw new Error(`${archivo}: no se encontró ${descripcion}`);
  }
  return resultado;
}

function traducirAtributo(html, atributo, dataAttr, en, archivo) {
  const regexTag = new RegExp(`<[a-zA-Z][^>]*\\b${dataAttr}="([^"]+)"[^>]*>`, 'g');
  const regexData = new RegExp(`\\b${dataAttr}="([^"]+)"`);
  const regexAttr = new RegExp(`\\b${atributo}="[^"]*"`);

  return html.replace(regexTag, (tag) => {
    const key = tag.match(regexData)[1];
    const valor = en[key];
    if (typeof valor !== 'string') {
      throw new Error(`${archivo}: falta DICCIONARIO.en["${key}"]`);
    }
    if (!regexAttr.test(tag)) {
      throw new Error(`${archivo}: ${dataAttr} sin atributo ${atributo}`);
    }
    return tag.replace(regexAttr, `${atributo}="${escaparAtributo(valor)}"`);
  });
}

function construirHtml(pagina) {
  const { archivo, rutaEs, rutaEn } = pagina;
  const en = i18n.DICCIONARIO && i18n.DICCIONARIO.en;
  if (!en) throw new Error('i18n.js: falta DICCIONARIO.en');

  const fuente = path.join(ROOT, archivo);
  if (!fs.existsSync(fuente)) {
    throw new Error(`${archivo}: no existe la plantilla española`);
  }

  let html = fs.readFileSync(fuente, 'utf8').replace(/\r\n/g, '\n');

  // 1. <html lang="es"> → inglés y base relativa para /en/
  html = reemplazar(html, /<html\b([^>]*)>/, (m, attrs) => {
    if (!/\blang="es"/.test(attrs)) {
      throw new Error(`${archivo}: <html> no tiene lang="es"`);
    }
    let nuevos = attrs.replace(/\blang="[^"]*"/, 'lang="en"');
    if (!/\bdata-base=/.test(nuevos)) nuevos += ' data-base="../"';
    return `<html${nuevos}>`;
  }, '<html lang="es">', archivo);

  // 2. Dependencias compartidas: /en/ carga ../i18n.js
  html = reemplazar(
    html,
    /(<script\b[^>]*\bsrc=")i18n\.js(")/,
    (m, antes, despues) => `${antes}../i18n.js${despues}`,
    '<script src="i18n.js">',
    archivo
  );

  // 3. Textos estáticos con data-i18n (contenido como texto)
  html = html.replace(
    /<([a-zA-Z][\w:-]*)([^>]*?)\bdata-i18n="([^"]+)"([^>]*)>([\s\S]*?)<\/\1>/g,
    (m, tag, antes, key, despues) => {
      const valor = en[key];
      if (typeof valor !== 'string') {
        throw new Error(`${archivo}: falta DICCIONARIO.en["${key}"]`);
      }
      return `<${tag}${antes}data-i18n="${key}"${despues}>${escaparHtml(valor)}</${tag}>`;
    }
  );

  // 4. Textos estáticos con data-i18n-html (contenido como HTML)
  html = html.replace(
    /<([a-zA-Z][\w:-]*)([^>]*?)\bdata-i18n-html="([^"]+)"([^>]*)>([\s\S]*?)<\/\1>/g,
    (m, tag, antes, key, despues) => {
      const valor = en[key];
      if (typeof valor !== 'string') {
        throw new Error(`${archivo}: falta DICCIONARIO.en["${key}"]`);
      }
      return `<${tag}${antes}data-i18n-html="${key}"${despues}>${valor}</${tag}>`;
    }
  );

  // 5. Metadatos: <meta ... content="..." data-i18n-content="clave">
  html = html.replace(/<meta\b[^>]*>/g, (tag) => {
    const m = tag.match(/\bdata-i18n-content="([^"]+)"/);
    if (!m) return tag;
    const valor = en[m[1]];
    if (typeof valor !== 'string') {
      throw new Error(`${archivo}: falta DICCIONARIO.en["${m[1]}"]`);
    }
    if (!/\bcontent="[^"]*"/.test(tag)) {
      throw new Error(`${archivo}: data-i18n-content sin content en <meta>`);
    }
    return tag.replace(/\bcontent="[^"]*"/, `content="${escaparAtributo(valor)}"`);
  });

  // 6. Atributos traducibles
  html = traducirAtributo(html, 'placeholder', 'data-i18n-placeholder', en, archivo);
  html = traducirAtributo(html, 'aria-label', 'data-i18n-aria-label', en, archivo);
  html = traducirAtributo(html, 'title', 'data-i18n-title', en, archivo);

  // 7. SEO: canonical, hreflang, og:url y locales
  const canonEs = `${SITE}${rutaEs}`;
  const canonEn = `${SITE}${rutaEn}`;

  html = reemplazar(
    html,
    /(<link rel="canonical" href=")[^"]*(")/,
    (m, antes, despues) => `${antes}${canonEn}${despues}`,
    '<link rel="canonical">',
    archivo
  );

  const hreflangs = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]*)">/g)]
    .map(m => m[1]);
  for (const hl of ['es', 'en', 'x-default']) {
    if (!hreflangs.includes(hl)) {
      throw new Error(`${archivo}: falta <link rel="alternate" hreflang="${hl}">`);
    }
  }
  html = html.replace(
    /<link rel="alternate" hreflang="([^"]+)" href="[^"]*">/g,
    (m, hl) => `<link rel="alternate" hreflang="${hl}" href="${hl === 'en' ? canonEn : canonEs}">`
  );

  html = reemplazar(
    html,
    /(<meta property="og:url" content=")[^"]*(")/,
    (m, antes, despues) => `${antes}${canonEn}${despues}`,
    '<meta property="og:url">',
    archivo
  );
  html = reemplazar(
    html,
    /(<meta property="og:locale" content=")[^"]*(")/,
    (m, antes, despues) => `${antes}en_US${despues}`,
    '<meta property="og:locale">',
    archivo
  );
  html = reemplazar(
    html,
    /(<meta property="og:locale:alternate" content=")[^"]*(")/,
    (m, antes, despues) => `${antes}es_MX${despues}`,
    '<meta property="og:locale:alternate">',
    archivo
  );

  // 8. Marca de archivo generado
  html = reemplazar(
    html,
    /^<!DOCTYPE html>/i,
    `<!DOCTYPE html>\n<!-- Archivo generado por scripts/generar-en.js desde ${archivo}. No editar a mano. -->`,
    '<!DOCTYPE html>',
    archivo
  );

  return html;
}

function construirPaginasEn() {
  const paginas = {};
  for (const pagina of PAGINAS) {
    paginas[`en/${pagina.archivo}`] = construirHtml(pagina);
  }
  return paginas;
}

function generar() {
  const paginas = construirPaginasEn();
  const dirEn = path.join(ROOT, 'en');
  fs.mkdirSync(dirEn, { recursive: true });
  for (const [rel, contenido] of Object.entries(paginas)) {
    fs.writeFileSync(path.join(ROOT, rel), contenido, 'utf8');
  }
  return Object.keys(paginas);
}

if (require.main === module) {
  try {
    const archivos = generar();
    console.log(`[generar-en] OK - generadas ${archivos.length} páginas: ${archivos.join(', ')}`);
  } catch (e) {
    console.error(`[generar-en] ERROR: ${e.message}`);
    process.exit(1);
  }
}

module.exports = { SITE, PAGINAS, construirPaginasEn, generar };

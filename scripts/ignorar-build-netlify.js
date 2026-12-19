#!/usr/bin/env node
/**
 * ignorar-build-netlify.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Netlify ejecuta este script ANTES de cada build (configurado con
 * `ignore` en netlify.toml). Códigos de salida:
 *   - 0: omitir el build (no se gasta un deploy).
 *   - 1: continuar con el build.
 *
 * Objetivo: evitar builds de Netlify por commits intermedios o internos:
 *   1. Commits con `[skip netlify]` (solo actualizan el estado interno de
 *      traducción; no cambian el sitio).
 *   2. Pushes que traen campos _en pendientes de traducir: el build
 *      intermedio se omite y solo se construye el commit final que genera
 *      GitHub Actions con la traducción.
 *   3. Pushes que solo tocan archivos internos (scripts, documentación,
 *      herramientas locales o configuración de desarrollo).
 *
 * Todo lo demás se construye normalmente (exit 1). Ante cualquier error
 * inesperado se permite el build para no dejar el sitio sin publicar.
 *
 * Nota: Netlify ejecuta los comandos `ignore` con Node.js 18 y sin las
 * dependencias de package.json; este script solo usa módulos nativos y
 * scripts locales del repositorio.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const path = require('path');
const { execFileSync } = require('child_process');
const { analizarPendientes } = require('./traducir-en.js');

const ROOT = path.join(__dirname, '..');

// Rutas que no forman parte del sitio publicado en Netlify. Cualquier archivo
// fuera de esta lista (HTML, CSS, JS del sitio, data/, admin/, en/, imágenes,
// netlify.toml, etc.) obliga a construir.
const PATRONES_INTERNOS = [
  /^\.github\//,
  /^scripts\//,
  /^\.gitignore$/,
  /^package(-lock)?\.json$/,
  /^iniciar\.bat$/,
  /^server\.js$/,
  /^publicar\.html$/,
  /^[^/]+\.md$/,
];

function esArchivoInterno(rel) {
  return PATRONES_INTERNOS.some(re => re.test(rel));
}

function obtenerMensajeCommit() {
  try {
    return execFileSync('git', ['log', '-1', '--pretty=%B'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch (e) {
    return '';
  }
}

function obtenerArchivosCambiados() {
  const desde = process.env.CACHED_COMMIT_REF;
  const hasta = process.env.COMMIT_REF || 'HEAD';
  if (!desde) return null;
  try {
    const salida = execFileSync('git', ['diff', '--name-only', desde, hasta], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return salida.split(/\r?\n/).map(linea => linea.trim()).filter(Boolean);
  } catch (e) {
    return null;
  }
}

function decidir(opciones = {}) {
  const root = opciones.root || ROOT;
  const mensaje = opciones.mensaje !== undefined
    ? opciones.mensaje
    : obtenerMensajeCommit();

  if (mensaje.includes('[skip netlify]')) {
    return { ignorar: true, motivo: 'el commit pide omitir Netlify ([skip netlify])' };
  }

  let pendientes;
  try {
    const resultado = opciones.pendientes !== undefined
      ? opciones.pendientes
      : analizarPendientes({ root }).pendientes;
    pendientes = resultado;
  } catch (e) {
    return {
      ignorar: false,
      motivo: `no se pudo comprobar el estado de traducción (${e.message}); se permite el build`,
    };
  }

  if (pendientes.length) {
    return {
      ignorar: true,
      motivo: `hay ${pendientes.length} campo(s) EN pendientes de traducir; se omite el build intermedio`,
      pendientes,
    };
  }

  let archivos = opciones.archivosCambiados;
  if (archivos === undefined) {
    archivos = obtenerArchivosCambiados();
    if (archivos === null) {
      return {
        ignorar: false,
        motivo: 'no se pudo comparar con el último commit desplegado; se permite el build',
      };
    }
  }

  if (!archivos.length) {
    return { ignorar: true, motivo: 'no hay archivos modificados que publicar' };
  }
  if (archivos.every(esArchivoInterno)) {
    return {
      ignorar: true,
      motivo: 'solo cambiaron archivos internos (scripts, documentación o herramientas locales)',
    };
  }
  return { ignorar: false, motivo: 'hay cambios publicables sin traducciones pendientes' };
}

function main() {
  try {
    const resultado = decidir();
    const accion = resultado.ignorar ? 'OMITIR build' : 'HACER build';
    console.log(`[netlify-ignore] ${accion}: ${resultado.motivo}`);
    if (resultado.pendientes && resultado.pendientes.length) {
      for (const pendiente of resultado.pendientes.slice(0, 10)) {
        console.log(`  - ${pendiente.clave} (${pendiente.motivo})`);
      }
      if (resultado.pendientes.length > 10) {
        console.log(`  ... y ${resultado.pendientes.length - 10} más`);
      }
    }
    return resultado.ignorar ? 0 : 1;
  } catch (e) {
    console.error(`[netlify-ignore] Error inesperado (${e.message}); se permite el build.`);
    return 1;
  }
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  PATRONES_INTERNOS,
  decidir,
  esArchivoInterno,
  obtenerArchivosCambiados,
  obtenerMensajeCommit,
};

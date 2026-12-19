/**
 * verificar-vendor.js
 * ─────────────────────────────────────────────────────────────
 * Comprueba que el bundle vendorizado de Decap CMS esté completo y
 * corresponda a la versión declarada en package.json.
 *
 * Contexto: Netlify ya no ejecuta `npm install` (ver netlify.toml y
 * correcciones.md, Punto 8), así que el panel /admin/ depende por
 * completo de los archivos comiteados en admin/vendor/decap-cms/.
 * Si se actualiza package.json sin volver a vendorizar y comitear,
 * el editor en producción se rompería sin que el build lo detecte.
 *
 * Uso:  npm run verificar-vendor
 * También lo usa scripts/validar-datos.js (CI de GitHub Actions).
 */

const fs   = require('fs');
const path = require('path');

const ROOT       = path.join(__dirname, '..');
const VENDOR_DIR = path.join(ROOT, 'admin', 'vendor', 'decap-cms');
const BUNDLES    = ['cms.js', 'decap-cms.js'];   // bundles principales

function verificarVendor() {
  const errores = [];

  // Versión declarada en package.json
  let versionEsperada = null;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    versionEsperada = pkg.devDependencies && pkg.devDependencies['decap-cms'];
    if (!versionEsperada) {
      errores.push('package.json no declara devDependencies["decap-cms"]');
    }
  } catch (e) {
    errores.push(`No se pudo leer package.json: ${e.message}`);
  }

  // Bundles principales presentes
  for (const bundle of BUNDLES) {
    if (!fs.existsSync(path.join(VENDOR_DIR, bundle))) {
      errores.push(`Falta admin/vendor/decap-cms/${bundle}`);
    }
  }

  // Versión vendorizada (archivo VERSION que escribe vendorizar-cms.js)
  let versionVendor = null;
  const versionFile = path.join(VENDOR_DIR, 'VERSION');
  if (!fs.existsSync(versionFile)) {
    errores.push(
      'Falta admin/vendor/decap-cms/VERSION (ejecuta "npm run vendorizar-cms" y comitea el resultado)'
    );
  } else {
    versionVendor = fs.readFileSync(versionFile, 'utf8').trim();
    if (versionEsperada && versionVendor !== versionEsperada) {
      errores.push(
        `La versión del vendor (${versionVendor}) no coincide con package.json ` +
        `(${versionEsperada}); ejecuta "npm run vendorizar-cms" y comitea ` +
        'admin/vendor/decap-cms/'
      );
    }
  }

  return { ok: errores.length === 0, versionEsperada, versionVendor, errores };
}

module.exports = { verificarVendor };

if (require.main === module) {
  const r = verificarVendor();
  if (r.ok) {
    console.log(
      `[verificar-vendor] OK — decap-cms ${r.versionVendor} ` +
      `(${BUNDLES.join(', ')} presentes)`
    );
  } else {
    console.error('[verificar-vendor] ERROR:');
    for (const e of r.errores) console.error(`  - ${e}`);
    process.exit(1);
  }
}

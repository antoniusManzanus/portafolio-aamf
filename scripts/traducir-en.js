#!/usr/bin/env node
/**
 * traducir-en.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Rellena los campos `_en` vacíos de data/proyectos/*.json, data/perfil.json
 * y data/contacto.json usando el motor local Argos Translate (vía
 * scripts/motor-traduccion.py).
 *
 * Se ejecuta en GitHub Actions al publicar cambios en data/ o manualmente
 * con `npm run traducir-en`. El sitio publicado NO ejecuta este script: las
 * traducciones quedan guardadas en los mismos JSON que carga el navegador.
 *
 * Reglas:
 *   - Un campo `_en` vacío se traduce.
 *   - Un campo traducido automáticamente se actualiza si cambia su español,
 *     salvo que alguien haya editado el EN a mano.
 *   - Cualquier EN existente sin seguimiento automático se considera curado
 *     y nunca se sobrescribe.
 *   - Si se vacía un campo EN, vuelve a entrar al flujo automático.
 *
 * Uso:
 *   node scripts/traducir-en.js [--dry-run]
 *
 * El estado de los campos traducidos automáticamente vive en
 * scripts/estado-traduccion.json y debe comitearse junto con los datos.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT          = path.join(__dirname, '..');
const ESTADO_REL    = 'scripts/estado-traduccion.json';
const GLOSARIO_REL  = 'scripts/glosario-en.json';
const MOTOR_PY      = path.join(__dirname, 'motor-traduccion.py');
const PREFIJO_TOKEN = 'ZQXTERM';
const SUFIJO_TOKEN  = 'QXZ';
const RE_TOKEN      = /ZQXTERM[A-Z]+QXZ/g;

// Campos bilingües editables desde Decap CMS. `nombre` (proyecto/persona) no
// se incluye a propósito: los nombres propios se conservan y su _en es
// opcional y manual.
const REGLAS = [
  {
    tipo: 'proyectos',
    seleccionar: rel => /^data\/proyectos\/(?!index\.json$)[^/]+\.json$/.test(rel),
    campos: ['ubicacion', 'programa', 'descripcion_1', 'descripcion_2'],
  },
  {
    tipo: 'perfil',
    archivo: 'data/perfil.json',
    campos: [
      'titulo',
      'sintesis',
      'experiencia[].rol',
      'formacion[].titulo',
      'formacion[].ubicacion',
    ],
  },
  {
    tipo: 'contacto',
    archivo: 'data/contacto.json',
    campos: ['titulo', 'ubicacion', 'descripcion'],
  },
];

// ── Utilidades de texto ──────────────────────────────────────────────────────

function esTextoNoVacio(valor) {
  return typeof valor === 'string' && valor.trim().length > 0;
}

function normalizarTexto(texto) {
  return String(texto).replace(/\r\n?/g, '\n');
}

function normalizarClave(texto) {
  return normalizarTexto(texto).trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
}

function hashTexto(texto) {
  return crypto.createHash('sha256').update(normalizarTexto(texto)).digest('hex');
}

function escaparRegex(texto) {
  return String(texto).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function esMayusculas(texto) {
  const letras = [...String(texto)].filter(c => /\p{L}/u.test(c));
  if (!letras.length) return false;
  return letras.every(c => c === c.toUpperCase()) && letras.some(c => c !== c.toLowerCase());
}

function aplicarEstilo(origen, traduccion) {
  const limpio = String(traduccion).trim();
  return esMayusculas(origen) ? limpio.toUpperCase() : limpio;
}

function letrasIndice(indice) {
  let n = indice;
  let resultado = '';
  do {
    resultado = String.fromCharCode(65 + (n % 26)) + resultado;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return resultado;
}

function crearToken(indice) {
  return `${PREFIJO_TOKEN}${letrasIndice(indice)}${SUFIJO_TOKEN}`;
}

// ── Glosario y protección de términos ────────────────────────────────────────

function leerJson(ruta) {
  return JSON.parse(fs.readFileSync(ruta, 'utf8').replace(/^\uFEFF/, ''));
}

function leerJsonOpcional(ruta, porDefecto) {
  if (!fs.existsSync(ruta)) return porDefecto;
  return leerJson(ruta);
}

function crearGlosario(datos) {
  const terminos = datos && datos.terminos && typeof datos.terminos === 'object'
    ? datos.terminos
    : {};
  const noTraducir = Array.isArray(datos && datos.noTraducir) ? datos.noTraducir : [];

  const entradas = [];
  for (const [es, en] of Object.entries(terminos)) {
    if (esTextoNoVacio(es) && esTextoNoVacio(en)) {
      entradas.push({
        es: es.trim(),
        clave: normalizarClave(es),
        reemplazo: en.trim(),
        traducir: true,
      });
    }
  }
  for (const nombre of noTraducir) {
    if (esTextoNoVacio(nombre)) {
      entradas.push({
        es: nombre.trim(),
        clave: normalizarClave(nombre),
        reemplazo: null,
        traducir: false,
      });
    }
  }

  // Los términos preferidos tienen prioridad si una palabra aparece en ambas listas.
  const porClave = new Map();
  for (const entrada of entradas) {
    if (!porClave.has(entrada.clave)) porClave.set(entrada.clave, entrada);
  }
  const lista = [...porClave.values()].sort((a, b) => b.es.length - a.es.length);

  let regexFrases = null;
  if (lista.length) {
    const alternativas = lista.map(e => escaparRegex(e.es)).join('|');
    regexFrases = new RegExp(
      `(?<![\\p{L}\\p{N}])(${alternativas})(?![\\p{L}\\p{N}])`,
      'giu'
    );
  }
  return { porClave, lista, regexFrases };
}

function traduccionExacta(texto, glosario) {
  const entrada = glosario.porClave.get(normalizarClave(texto));
  if (!entrada) return null;
  return entrada.traducir ? aplicarEstilo(texto, entrada.reemplazo) : texto;
}

function protegerTexto(texto, glosario) {
  if (!glosario.regexFrases) return { protegido: texto, mapa: [] };

  const regex = glosario.regexFrases;
  regex.lastIndex = 0;
  const partes = [];
  const mapa = [];
  let ultimo = 0;
  let encontrado;

  while ((encontrado = regex.exec(texto)) !== null) {
    const original = encontrado[0];
    if (!original.length) {
      regex.lastIndex++;
      continue;
    }
    const entrada = glosario.porClave.get(normalizarClave(original));
    if (!entrada) continue;

    partes.push(texto.slice(ultimo, encontrado.index));
    let reemplazo = entrada.traducir
      ? aplicarEstilo(original, entrada.reemplazo)
      : original;
    let token = crearToken(mapa.length);
    while (texto.includes(token) || mapa.some(m => m.token === token)) {
      token = `${token}X`;
    }
    mapa.push({ token, reemplazo });
    partes.push(token);
    ultimo = encontrado.index + original.length;
  }

  if (!mapa.length) return { protegido: texto, mapa: [] };
  partes.push(texto.slice(ultimo));
  return { protegido: partes.join(''), mapa };
}

function restaurarPlaceholders(texto, mapa) {
  let resultado = texto;
  for (const { token, reemplazo } of mapa) {
    const regex = new RegExp(escaparRegex(token), 'gi');
    if (!regex.test(resultado)) {
      throw new Error(`El motor alteró el término protegido "${token}"; se cancela para no guardar una traducción incompleta.`);
    }
    regex.lastIndex = 0;
    resultado = resultado.replace(regex, reemplazo);
  }
  return resultado;
}

// ── Segmentación y solicitudes al motor ──────────────────────────────────────

function crearRegistro() {
  const textos = [];
  const indices = new Map();
  return {
    textos,
    solicitar(texto) {
      if (indices.has(texto)) return indices.get(texto);
      const indice = textos.length;
      textos.push(texto);
      indices.set(texto, indice);
      return indice;
    },
  };
}

function construirSegmentos(texto, glosario, registro) {
  const normalizado = normalizarTexto(texto);
  const partes = normalizado.split(/(\n+)/);
  const segmentos = [];

  for (const parte of partes) {
    if (!parte) continue;
    if (/^\n+$/.test(parte)) {
      segmentos.push({ tipo: 'literal', valor: parte });
      continue;
    }

    const coincidencia = parte.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const prefijo = coincidencia[1];
    const centro = coincidencia[2];
    const sufijo = coincidencia[3];

    if (prefijo) segmentos.push({ tipo: 'literal', valor: prefijo });
    if (centro) {
      if (!/\p{L}/u.test(centro)) {
        segmentos.push({ tipo: 'literal', valor: centro });
      } else {
        const exacta = traduccionExacta(centro, glosario);
        if (exacta !== null) {
          segmentos.push({ tipo: 'literal', valor: exacta });
        } else {
          const proteccion = protegerTexto(centro, glosario);
          const resto = proteccion.protegido.replace(RE_TOKEN, '');
          if (proteccion.mapa.length && !/\p{L}/u.test(resto)) {
            let directo = proteccion.protegido;
            for (const { token, reemplazo } of proteccion.mapa) {
              directo = directo.split(token).join(reemplazo);
            }
            segmentos.push({ tipo: 'literal', valor: directo });
          } else {
            const indice = registro.solicitar(proteccion.protegido);
            segmentos.push({
              tipo: 'motor',
              indice,
              mapa: proteccion.mapa,
              original: centro,
            });
          }
        }
      }
    }
    if (sufijo) segmentos.push({ tipo: 'literal', valor: sufijo });
  }

  return segmentos;
}

function recomponerSegmentos(segmentos, traducciones, clave) {
  let resultado = '';
  for (const segmento of segmentos) {
    if (segmento.tipo === 'literal') {
      resultado += segmento.valor;
      continue;
    }
    const traduccion = traducciones[segmento.indice];
    if (!esTextoNoVacio(traduccion)) {
      throw new Error(`El motor devolvió una traducción vacía para ${clave}.`);
    }
    const restaurada = restaurarPlaceholders(traduccion, segmento.mapa);
    resultado += aplicarEstilo(segmento.original, restaurada);
  }
  if (!esTextoNoVacio(resultado)) {
    throw new Error(`La traducción final quedó vacía para ${clave}.`);
  }
  return resultado;
}

// ── Acceso a datos y estado ──────────────────────────────────────────────────

function listarArchivos(root) {
  const archivos = [];
  const reglasPorArchivo = new Map();

  const dirProyectos = path.join(root, 'data', 'proyectos');
  if (fs.existsSync(dirProyectos)) {
    const nombres = fs.readdirSync(dirProyectos)
      .filter(nombre => nombre.endsWith('.json') && nombre !== 'index.json')
      .sort();
    for (const nombre of nombres) {
      const rel = `data/proyectos/${nombre}`;
      archivos.push(rel);
      reglasPorArchivo.set(rel, REGLAS[0]);
    }
  }

  for (const regla of REGLAS.slice(1)) {
    if (fs.existsSync(path.join(root, regla.archivo))) {
      archivos.push(regla.archivo);
      reglasPorArchivo.set(regla.archivo, regla);
    }
  }
  return { archivos, reglasPorArchivo };
}

function resolverRuta(raiz, ruta) {
  const partes = ruta.split('.');
  const resultados = [];

  function recorrer(actual, indice, rutaActual) {
    if (indice === partes.length - 1) {
      const campo = partes[indice];
      if (actual && typeof actual === 'object' && !Array.isArray(actual)
          && Object.prototype.hasOwnProperty.call(actual, campo)) {
        resultados.push({
          ruta: `${rutaActual}${campo}`,
          contenedor: actual,
          campo,
          valor: actual[campo],
        });
      }
      return;
    }

    const token = partes[indice];
    if (token.endsWith('[]')) {
      const clave = token.slice(0, -2);
      const lista = actual && actual[clave];
      if (Array.isArray(lista)) {
        lista.forEach((elemento, i) => {
          recorrer(elemento, indice + 1, `${rutaActual}${clave}[${i}].`);
        });
      }
    } else {
      recorrer(actual && actual[token], indice + 1, `${rutaActual}${token}.`);
    }
  }

  recorrer(raiz, 0, '');
  return resultados;
}

function leerJsonConFormato(ruta) {
  const bruto = fs.readFileSync(ruta, 'utf8');
  const bom = bruto.charCodeAt(0) === 0xFEFF;
  const eol = bruto.includes('\r\n') ? '\r\n' : '\n';
  const datos = JSON.parse(bruto.replace(/^\uFEFF/, ''));
  return { datos, eol, bom };
}

function escribirJsonConFormato(ruta, datos, eol, bom) {
  let texto = `${JSON.stringify(datos, null, 2)}\n`;
  if (eol === '\r\n') texto = texto.replace(/\n/g, '\r\n');
  if (bom) texto = `\uFEFF${texto}`;
  fs.writeFileSync(ruta, texto, 'utf8');
}

function leerEstado(ruta) {
  if (!fs.existsSync(ruta)) return { version: 1, campos: {} };
  const datos = leerJson(ruta);
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new Error(`${ESTADO_REL}: el estado debe ser un objeto JSON.`);
  }
  return {
    version: 1,
    campos: datos.campos && typeof datos.campos === 'object' && !Array.isArray(datos.campos)
      ? { ...datos.campos }
      : {},
  };
}

function asignarEn(contenedor, campoEs, campoEn, valor) {
  if (Object.prototype.hasOwnProperty.call(contenedor, campoEn)) {
    contenedor[campoEn] = valor;
    return;
  }
  const reconstruido = {};
  for (const [clave, actual] of Object.entries(contenedor)) {
    reconstruido[clave] = actual;
    if (clave === campoEs) reconstruido[campoEn] = valor;
  }
  if (!Object.prototype.hasOwnProperty.call(reconstruido, campoEn)) {
    reconstruido[campoEn] = valor;
  }
  for (const clave of Object.keys(contenedor)) delete contenedor[clave];
  Object.assign(contenedor, reconstruido);
}

/**
 * Detecta, sin traducir ni escribir nada, los campos que el flujo automático
 * considera pendientes: _en vacío o _en automático desactualizado.
 * La usa scripts/ignorar-build-netlify.js para no desplegar el estado
 * intermedio sin traducción.
 */
function analizarPendientes(opciones = {}) {
  const root = opciones.root || ROOT;
  const estadoRuta = opciones.estadoRuta || path.join(root, ESTADO_REL);
  const estado = leerEstado(estadoRuta);
  const { archivos, reglasPorArchivo } = listarArchivos(root);
  const pendientes = [];

  for (const rel of archivos) {
    const regla = reglasPorArchivo.get(rel);
    const documento = leerJsonConFormato(path.join(root, ...rel.split('/')));

    for (const rutaCampo of regla.campos) {
      for (const hoja of resolverRuta(documento.datos, rutaCampo)) {
        const textoEs = hoja.valor;
        if (!esTextoNoVacio(textoEs)) continue;

        const clave = `${rel}#${hoja.ruta}`;
        const campoEn = `${hoja.campo}_en`;
        const textoEn = hoja.contenedor[campoEn];

        if (!esTextoNoVacio(textoEn)) {
          pendientes.push({ clave, motivo: 'vacio' });
          continue;
        }

        const entrada = estado.campos[clave];
        if (entrada && entrada.manual !== true
            && typeof entrada.salidaHash === 'string'
            && hashTexto(textoEn) === entrada.salidaHash
            && entrada.fuenteHash !== hashTexto(textoEs)) {
          pendientes.push({ clave, motivo: 'actualizar' });
        }
      }
    }
  }

  return { pendientes };
}

// ── Motor por defecto (Argos Translate vía Python) ───────────────────────────

function traductorArgos(textos) {
  if (!textos.length) return [];
  const python = process.env.PYTHON
    || (process.platform === 'win32' ? 'python' : 'python3');
  const resultado = spawnSync(python, [MOTOR_PY], {
    input: JSON.stringify({ textos }),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
  });

  if (resultado.error) {
    throw new Error(`No se pudo iniciar Python ("${python}"): ${resultado.error.message}`);
  }
  if (resultado.status !== 0) {
    const detalle = (resultado.stderr || resultado.stdout || '').trim();
    throw new Error(`El motor de traducción falló (código ${resultado.status}): ${detalle}`);
  }

  let salida;
  try {
    salida = JSON.parse(resultado.stdout);
  } catch (e) {
    throw new Error(`El motor devolvió una respuesta que no es JSON válido: ${e.message}`);
  }
  if (!salida || !Array.isArray(salida.traducciones)) {
    throw new Error('El motor no devolvió la lista "traducciones".');
  }
  if (salida.traducciones.length !== textos.length) {
    throw new Error(`El motor devolvió ${salida.traducciones.length} traducciones; se esperaban ${textos.length}.`);
  }
  return salida.traducciones;
}

// ── Flujo principal ──────────────────────────────────────────────────────────

function ejecutar(opciones = {}) {
  const root = opciones.root || ROOT;
  const seco = Boolean(opciones.seco);
  const silencioso = Boolean(opciones.silencioso);
  const traductor = opciones.traductor || traductorArgos;
  const glosarioRuta = opciones.glosarioRuta || path.join(root, GLOSARIO_REL);
  const estadoRuta = opciones.estadoRuta || path.join(root, ESTADO_REL);

  const glosario = crearGlosario(leerJsonOpcional(glosarioRuta, {}));
  const estado = leerEstado(estadoRuta);
  const estadoAntes = fs.existsSync(estadoRuta)
    ? fs.readFileSync(estadoRuta, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
    : null;

  const { archivos, reglasPorArchivo } = listarArchivos(root);
  const documentos = new Map();
  for (const rel of archivos) {
    documentos.set(rel, leerJsonConFormato(path.join(root, ...rel.split('/'))));
  }

  const registro = crearRegistro();
  const tareas = [];
  const acciones = [];
  const avisos = [];
  const clavesVistas = new Set();
  const contadores = {
    traducidos: 0,
    actualizados: 0,
    manuales: 0,
    sinCambios: 0,
  };

  for (const rel of archivos) {
    const regla = reglasPorArchivo.get(rel);
    const documento = documentos.get(rel);

    for (const rutaCampo of regla.campos) {
      const hojas = resolverRuta(documento.datos, rutaCampo);
      for (const hoja of hojas) {
        const clave = `${rel}#${hoja.ruta}`;
        clavesVistas.add(clave);

        const textoEs = hoja.valor;
        if (!esTextoNoVacio(textoEs)) continue;

        const campoEn = `${hoja.campo}_en`;
        const tieneEn = Object.prototype.hasOwnProperty.call(hoja.contenedor, campoEn);
        const textoEn = hoja.contenedor[campoEn];
        const enVacio = !tieneEn || !esTextoNoVacio(textoEn);
        const entradaEstado = estado.campos[clave];
        const hashEs = hashTexto(textoEs);
        const esManualRegistrado = Boolean(entradaEstado && entradaEstado.manual === true);

        const enIntactoAuto = !enVacio && !esManualRegistrado && entradaEstado
          && typeof entradaEstado.salidaHash === 'string'
          && hashTexto(textoEn) === entradaEstado.salidaHash;

        let accion;
        if (enVacio) accion = 'traducir';
        else if (enIntactoAuto) {
          accion = entradaEstado.fuenteHash === hashEs ? 'sin-cambios' : 'actualizar';
        } else {
          accion = 'manual';
        }

        if (accion === 'sin-cambios') {
          contadores.sinCambios++;
          continue;
        }
        if (accion === 'manual') {
          contadores.manuales++;
          if (entradaEstado && entradaEstado.fuenteHash && entradaEstado.fuenteHash !== hashEs) {
            avisos.push(`${clave}: el español cambió, pero el EN está curado/editado manualmente; no se sobrescribe.`);
          }
          // Guardar la línea base del español para poder avisar si cambia en el
          // futuro. Si el campo venía de una traducción automática, al editarlo
          // a mano deja de tener salidaHash y pasa a considerarse curado.
          const entradaManual = { fuenteHash: hashEs, manual: true };
          if (JSON.stringify(entradaEstado) !== JSON.stringify(entradaManual)) {
            estado.campos[clave] = entradaManual;
          }
          continue;
        }

        const segmentos = construirSegmentos(textoEs, glosario, registro);
        tareas.push({
          rel,
          hoja,
          campoEn,
          clave,
          textoEs,
          hashEs,
          accion,
          segmentos,
        });
      }
    }
  }

  let traducciones = [];
  if (registro.textos.length) {
    traducciones = traductor(registro.textos);
    if (!Array.isArray(traducciones) || traducciones.length !== registro.textos.length) {
      throw new Error(`El traductor devolvió ${Array.isArray(traducciones) ? traducciones.length : 'un valor inválido'}; se esperaban ${registro.textos.length} traducciones.`);
    }
  }

  // Se calculan todas las salidas antes de tocar los documentos o el disco.
  const salidas = tareas.map(tarea => ({
    tarea,
    salida: recomponerSegmentos(tarea.segmentos, traducciones, tarea.clave),
  }));

  const archivosModificados = new Set();
  for (const { tarea, salida } of salidas) {
    asignarEn(tarea.hoja.contenedor, tarea.hoja.campo, tarea.campoEn, salida);
    estado.campos[tarea.clave] = {
      fuenteHash: tarea.hashEs,
      salidaHash: hashTexto(salida),
    };
    archivosModificados.add(tarea.rel);
    if (tarea.accion === 'traducir') contadores.traducidos++;
    else contadores.actualizados++;
    acciones.push({
      tipo: tarea.accion === 'traducir' ? 'traducido' : 'actualizado',
      archivo: tarea.rel,
      campo: tarea.hoja.ruta,
      clave: tarea.clave,
    });
  }

  // Limpiar entradas de estado de campos/archivos que ya no existen.
  for (const clave of Object.keys(estado.campos)) {
    if (!clavesVistas.has(clave)) delete estado.campos[clave];
  }

  const estadoTexto = `${JSON.stringify(estado, null, 2)}\n`;
  const estadoCambio = Object.keys(estado.campos).length
    ? estadoAntes !== estadoTexto
    : estadoAntes !== null && estadoAntes !== estadoTexto;

  if (!seco) {
    for (const rel of archivosModificados) {
      const documento = documentos.get(rel);
      escribirJsonConFormato(
        path.join(root, ...rel.split('/')),
        documento.datos,
        documento.eol,
        documento.bom
      );
    }
    if (estadoCambio) {
      fs.mkdirSync(path.dirname(estadoRuta), { recursive: true });
      fs.writeFileSync(estadoRuta, estadoTexto, 'utf8');
    }
  }

  const resultado = {
    seco,
    contadores,
    acciones,
    avisos,
    archivosModificados: [...archivosModificados].sort(),
    estadoCambio,
  };

  if (!silencioso) {
    imprimirResultado(resultado);
    escribirResumenGithub(resultado);
  }
  return resultado;
}

// ── Reporte ──────────────────────────────────────────────────────────────────

function imprimirResultado(resultado) {
  const { seco, contadores, acciones, avisos, archivosModificados, estadoCambio } = resultado;

  if (!acciones.length && !avisos.length && !archivosModificados.length) {
    console.log(
      estadoCambio && !seco
        ? '[traducir-en] Estado de traducción actualizado; sin campos EN pendientes.'
        : '[traducir-en] Sin campos EN pendientes.'
    );
    return;
  }

  for (const accion of acciones) {
    const etiqueta = accion.tipo === 'traducido'
      ? (seco ? 'Se traduciría' : 'Traducido')
      : (seco ? 'Se actualizaría' : 'Actualizado');
    console.log(`[traducir-en] ${etiqueta}: ${accion.clave}`);
  }
  for (const aviso of avisos) {
    console.log(`[traducir-en] AVISO: ${aviso}`);
  }

  const resumen = seco
    ? `Simulación: ${contadores.traducidos} por traducir, ${contadores.actualizados} por actualizar; no se guardó nada.`
    : `Listo: ${contadores.traducidos} traducidos, ${contadores.actualizados} actualizados, ` +
      `${contadores.manuales} EN existentes conservados.`;
  console.log(`[traducir-en] ${resumen}`);
}

function escribirResumenGithub(resultado) {
  const destino = process.env.GITHUB_STEP_SUMMARY;
  if (!destino) return;

  const { seco, contadores, acciones, avisos } = resultado;
  const lineas = [];
  lineas.push('## Traducción automática EN');
  lineas.push('');
  if (seco) {
    lineas.push('> Simulación: no se guardaron cambios.');
    lineas.push('');
  }
  lineas.push(`- Campos traducidos: ${contadores.traducidos}`);
  lineas.push(`- Campos actualizados: ${contadores.actualizados}`);
  lineas.push(`- Campos EN existentes conservados: ${contadores.manuales}`);
  lineas.push(`- Campos automáticos sin cambios: ${contadores.sinCambios}`);

  if (acciones.length) {
    lineas.push('', '### Campos procesados', '');
    for (const accion of acciones) {
      lineas.push(`- \`${accion.clave}\`: ${accion.tipo}`);
    }
  }
  if (avisos.length) {
    lineas.push('', '### Avisos para revisión manual', '');
    for (const aviso of avisos) lineas.push(`- ${aviso}`);
  }

  fs.appendFileSync(destino, `${lineas.join('\n')}\n`, 'utf8');
}

// ── CLI ──────────────────────────────────────────────────────────────────────

function parsearArgumentos(argv) {
  const opciones = { seco: false };
  for (const arg of argv) {
    if (arg === '--dry-run' || arg === '--simular') opciones.seco = true;
    else if (arg === '--help' || arg === '-h') opciones.ayuda = true;
    else throw new Error(`Opción no reconocida: ${arg}`);
  }
  return opciones;
}

function main() {
  try {
    const opciones = parsearArgumentos(process.argv.slice(2));
    if (opciones.ayuda) {
      console.log('Uso: node scripts/traducir-en.js [--dry-run]');
      return 0;
    }
    ejecutar({ seco: opciones.seco });
    return 0;
  } catch (e) {
    console.error(`[traducir-en] ERROR: ${e.message}`);
    return 1;
  }
}

if (require.main === module) {
  process.exit(main());
}

module.exports = {
  ROOT,
  ESTADO_REL,
  GLOSARIO_REL,
  REGLAS,
  ejecutar,
  analizarPendientes,
  crearGlosario,
  construirSegmentos,
  recomponerSegmentos,
  protegerTexto,
  restaurarPlaceholders,
  resolverRuta,
  hashTexto,
  leerJsonConFormato,
  escribirJsonConFormato,
};

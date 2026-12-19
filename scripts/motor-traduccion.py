#!/usr/bin/env python3
"""
motor-traduccion.py
─────────────────────────────────────────────────────────────────────────────
Adaptador local de traducción ES→EN usando Argos Translate.

Lo invoca `scripts/traducir-en.js` únicamente desde GitHub Actions o desde
una ejecución manual con Python/Argos instalados. No se usa en producción:
el sitio publicado sigue siendo 100 % estático.

Protocolo:
  Entrada (stdin, JSON UTF-8):  {"textos": ["...", "..."]}
  Salida  (stdout, JSON UTF-8): {"traducciones": ["...", "..."]}

Los diagnósticos se escriben en stderr para no contaminar la respuesta.
Si el paquete es→en no está instalado, se descarga e instala en el directorio
de datos de Argos (que GitHub Actions cachea entre ejecuciones).
"""

import json
import os
import sys

# Valores por defecto para ejecuciones en CPU (GitHub Actions y equipos sin GPU).
# float32 evita traducciones corruptas con algunos modelos y CTranslate2 en CPU.
os.environ.setdefault("ARGOS_DEVICE_TYPE", "cpu")
os.environ.setdefault("ARGOS_COMPUTE_TYPE", "float32")


def preparar_compatibilidad_torch():
    """
    Stanza (dependencia de Argos) carga sus modelos de tokenización con
    torch.load(..., weights_only=True). Con PyTorch >= 2.6 y los modelos
    empaquetados de Argos (formato anterior a PyTorch 1.6) eso falla.
    Los modelos se descargan del índice oficial de Argos; se permite
    weights_only=False solo para que puedan cargarse.
    """
    try:
        import torch
    except Exception:
        return

    original = torch.load
    if getattr(original, "_argos_weights_only_compat", False):
        return

    def cargar_compatible(*args, **kwargs):
        kwargs["weights_only"] = False
        return original(*args, **kwargs)

    cargar_compatible._argos_weights_only_compat = True
    torch.load = cargar_compatible


def leer_entrada():
    datos = sys.stdin.buffer.read().decode("utf-8")
    if not datos.strip():
        raise ValueError("No se recibió JSON por stdin.")
    carga = json.loads(datos)
    textos = carga.get("textos")
    if not isinstance(textos, list) or any(not isinstance(t, str) for t in textos):
        raise ValueError('La entrada debe tener la forma {"textos": ["...", "..."]}.')
    return textos


def obtener_traductor():
    preparar_compatibilidad_torch()
    from argostranslate import package, translate

    def buscar():
        idiomas = translate.get_installed_languages()
        es = next((i for i in idiomas if i.code == "es"), None)
        en = next((i for i in idiomas if i.code == "en"), None)
        if es is None or en is None:
            return None
        try:
            return es.get_translation(en)
        except Exception:
            return None

    traductor = buscar()
    if traductor is not None:
        return traductor

    print("[motor-traduccion] Instalando paquete Argos es→en...", file=sys.stderr)
    package.update_package_index()
    disponibles = package.get_available_packages()
    paquete = next(
        (p for p in disponibles if p.from_code == "es" and p.to_code == "en"),
        None,
    )
    if paquete is None:
        raise RuntimeError("No se encontró el paquete Argos es→en en el índice.")

    ruta = paquete.download()
    package.install_from_path(ruta)

    traductor = buscar()
    if traductor is None:
        raise RuntimeError("El paquete es→en se instaló, pero no se pudo cargar el traductor.")
    return traductor


def main():
    try:
        textos = leer_entrada()
        if not textos:
            resultado = {"traducciones": []}
        else:
            traductor = obtener_traductor()
            traducciones = []
            for i, texto in enumerate(textos):
                try:
                    salida = traductor.translate(texto)
                except Exception as e:
                    raise RuntimeError(f"Error al traducir el texto #{i + 1}: {e}") from e
                if not isinstance(salida, str) or not salida.strip():
                    raise RuntimeError(f"El motor devolvió una traducción vacía para el texto #{i + 1}.")
                traducciones.append(salida)
            resultado = {"traducciones": traducciones}
    except Exception as e:
        print(f"[motor-traduccion] ERROR: {e}", file=sys.stderr)
        return 1

    sys.stdout.buffer.write(json.dumps(resultado, ensure_ascii=False).encode("utf-8"))
    sys.stdout.buffer.write(b"\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())

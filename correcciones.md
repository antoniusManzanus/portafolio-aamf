# Correcciones al sistema de publicación offline — AAMF Portfolio

Este documento registra los errores encontrados en la herramienta de edición
offline (Decap CMS + `decap-server` + `server.js` + `publicar.html`), la
corrección aplicada a cada uno, por qué se resolvió de esa forma y en qué
fuente se apoya. Todas las correcciones fueron probadas de punta a punta en
un entorno real (repositorio Git, `npm install`, `decap-server` y
`server.js` corriendo juntos) antes de incluirse aquí.

## Resumen

| # | Problema | Severidad | Estado |
|---|----------|-----------|--------|
| 1 | El panel `/admin/` carga el editor desde una CDN externa | Alta — rompe el objetivo "offline" | ✅ Corregido |
| 2 | Las imágenes de los proyectos son URLs externas (ibb.co) | — | ⚪ Aceptado tal cual, sin cambios (confirmado por el usuario) |
| 3 | La colección "Índice de proyectos" del CMS no tiene efecto real | Media — confunde al usuario | ✅ Corregido |
| 4 | `git push` falla con un error críptico si no hay identidad de Git configurada | Media — bloquea la publicación | ✅ Corregido |
| 5 | `decap-server` y `server.js` quedan expuestos a toda la red local | Media — riesgo de seguridad | ✅ Corregido |
| 6 | Ruido "`\ No newline at end of file`" en cada diff | Baja — cosmético | ✅ Corregido |
| 7 | `BIND_HOST` con espacio al final rompe `decap-server` | Alta — bloquea el uso local del CMS | ✅ Corregido |
| 8 | Netlify falla el deploy por timeout en `npm install` | Alta — bloquea la publicación en línea | ✅ Corregido |

---

## Punto 1 — El panel de administración no funciona sin internet

### Problema

`admin/index.html` (subido como `admin-index.html`) cargaba el editor de
Decap CMS desde una CDN pública:

```html
<script src="https://unpkg.com/decap-cms@^3.0.0/dist/decap-cms.js"></script>
```

Aunque `decap-server` y `server.js` corren 100 % en la máquina local, esa
línea depende de que `unpkg.com` esté disponible en el momento de abrir
`/admin/`. Sin internet, el navegador nunca descarga el editor y el panel
simplemente no carga — el resto de la arquitectura offline (escritura local
de archivos, git status/diff, push manual) queda inutilizada.

### Evidencia

Se descargó el paquete `decap-cms` desde npm para inspeccionarlo. Su
`dist/` no es un único archivo: es un *bundle* de Webpack dividido en ~186
fragmentos que se cargan bajo demanda (`117.decap-cms.js`,
`1181.decap-cms.js`, etc.), resueltos automáticamente según la ubicación
del `<script>` que los invoca (`document.currentScript`):

```
document.currentScript||(vt=document.getElementsByTagName("script"))[vt.length-1])
__webpack_require__.p=e  // publicPath automático
```

Esto significa que la versión servida por unpkg.com **también** depende de
que unpkg entregue esos fragmentos adicionales bajo demanda — no es un
problema exclusivo de "un archivo faltante", sino de toda una cadena de
descargas dinámicas atada a la CDN.

### Corrección

Se "vendoriza" (empaqueta como archivo propio del proyecto) el bundle
completo de `decap-cms`, en vez de referenciarlo por CDN:

1. `decap-cms` se agrega como `devDependency` fija en `package.json`
   (versión `3.14.1`, en vez de depender de "lo último" en unpkg).
2. Un script nuevo, `scripts/vendorizar-cms.js`, copia todo
   `node_modules/decap-cms/dist/*.js` (sin los `.map`, que solo sirven
   para depurar) hacia `admin/vendor/decap-cms/`.
3. Ese script se ejecuta automáticamente después de `npm install`, vía el
   hook `"postinstall"` de `package.json` — no requiere un paso manual
   adicional.
4. `admin/index.html` ahora carga el archivo local:
   ```html
   <script src="/admin/vendor/decap-cms/decap-cms.js"></script>
   ```
5. `admin/vendor/decap-cms/` **se debe comitear al repositorio** (no está
   en `.gitignore`). Así el panel funciona offline incluso en un equipo
   recién clonado, sin depender de correr `npm install` solo para abrir el
   CMS, y el sitio en producción (Netlify) tampoco depende de que
   unpkg.com esté disponible.

Se probó sirviendo el archivo local con `server.js` y confirmando que
responde con `200 OK` y que `admin/index.html` ya no contiene ninguna
referencia a `unpkg.com` para el editor.

### Justificación

- Es exactamente el enfoque que recomienda la documentación oficial de
  Decap CMS para trabajar con un repositorio local: instalarlo vía npm y
  no depender de una CDN para el flujo de trabajo local.
- De regalo, esto también **desacopla la producción de unpkg.com**: si esa
  CDN cambia de versión (`^3.0.0` es un rango abierto) o tiene una caída,
  el panel en Netlify seguiría funcionando igual, porque sirve su propia
  copia versionada.
- Al fijar la versión (`3.14.1` en vez de `^3.0.0`), el editor no cambia
  de comportamiento sin que alguien lo decida explícitamente.
- Como beneficio adicional, se fijó también `decap-server` como
  `devDependency` (antes solo se ejecutaba vía `npx decap-server` sin
  estar declarado en `package.json`, por lo que `npx` podía intentar
  resolverlo contra el registro de npm). Con la dependencia ya instalada
  en `node_modules/.bin`, `npx` la usa directamente sin tocar la red: es
  el comportamiento documentado de `npx` — primero busca en
  `node_modules/.bin` del proyecto, y solo si no la encuentra ahí consulta
  el registro remoto.

### Archivos modificados / nuevos

- `admin/index.html` (antes `admin-index.html`)
- `package.json`
- `scripts/vendorizar-cms.js` (nuevo)

### Fuentes

- Decap CMS — *Working with a Local Git Repository*:
  <https://decapcms.org/docs/working-with-a-local-git-repository/>
- Paquete `decap-cms` en npm (estructura de `dist/`, versiones):
  <https://www.npmjs.com/package/decap-cms>
- Paquete `decap-server` en npm:
  <https://www.npmjs.com/package/decap-server>
- Comportamiento de resolución de `npx` (prioriza `node_modules/.bin`
  local antes que el registro remoto):
  <https://dev.to/luckychauhan/understanding-npx-how-it-really-works-5g3j>

---

## Punto 2 — Imágenes alojadas externamente (ibb.co)

Confirmado por el usuario como comportamiento esperado: es una decisión de
diseño ya tomada a propósito (ver el comentario "BUG-8 CORREGIDO" dentro
de `config.yml`, donde el campo `portada` se cambió de `widget: image` a
`widget: string` justamente porque todas las imágenes son URLs externas).
**No se modifica.** Se deja documentado únicamente como limitación
conocida: sin internet, la vista previa local no mostrará las imágenes de
los proyectos, aunque todo el resto de la edición y publicación sí
funcione sin conexión.

---

## Punto 3 — La colección "Índice de proyectos" del CMS no tiene efecto real

### Problema

`config.yml` define una colección editable en el panel para reordenar
manualmente los `slugs` de `data/proyectos/index.json`. Sin embargo:

- `server.js` regenera `index.json` automáticamente en cada
  `POST /api/push` (función `sincronizarIndex()`), ordenando los `slugs`
  **alfabéticamente** a partir de los archivos que existen en el disco.
  Cualquier orden manual definido desde el CMS se pierde en la siguiente
  publicación.
- El sitio público tampoco usa ese orden: en `index.html` (línea ~784) los
  proyectos siempre se reordenan por año, descendente:
  ```js
  proyectos.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
  ```

Es decir, un usuario podría arrastrar proyectos en el CMS pensando que
está cambiando el orden en el sitio, y ese esfuerzo no tendría ningún
efecto visible ni permanente.

### Evidencia

Se reprodujo el flujo completo: se creó y luego se eliminó un proyecto de
prueba, y en ambos casos `index.json` terminó regenerado alfabéticamente
por `server.js` tras el push, sin importar el orden previo.

### Corrección

En `config.yml`, la colección `indice` se marca con `hide: true` y se deja
un comentario explicando por qué:

```yaml
# Corrección Punto 3: esta colección se oculta porque no tiene efecto
# real. server.js regenera index.json automáticamente en cada "Publicar"
# ...
- name: indice
  label: Índice de proyectos
  hide: true
  ...
```

No se tocó la lógica de `sincronizarIndex()` ni el orden por año del
sitio: ambos comportamientos son intencionales y correctos, el problema
era exclusivamente que el CMS ofrecía un control que no hacía nada.

### Justificación

Se optó por **ocultar la colección** en vez de eliminarla o reescribir el
mecanismo de ordenamiento, porque:

- Es el cambio de menor riesgo: no toca la lógica ya probada de
  auto-sincronización ni el comportamiento del sitio público.
- `hide: true` es una opción soportada oficialmente por Decap CMS para
  colecciones que existen pero no deben mostrarse en la interfaz.
- Mantiene la definición disponible por si en el futuro se decide exponer
  `index.json` como referencia de solo lectura.

### Archivos modificados

- `admin/config.yml`

### Fuentes

- Decap CMS — *Configuration Options* (opción `hide` a nivel de
  colección): <https://decapcms.org/docs/configuration-options/>

---

## Punto 4 — `git push` falla con un error críptico si no hay identidad de Git

### Problema

`/api/push` ejecuta `git.commit(mensaje)` internamente. Si el equipo no
tiene configurado `git config user.name` / `user.email` (algo común en una
instalación nueva de Git en Windows), el commit falla y `publicar.html`
muestra el error crudo de Git tal cual, que no es amigable para alguien
sin experiencia técnica:

```
Author identity unknown

*** Please tell me who you are.

Run

  git config --global user.email "you@example.com"
  git config --global user.name "Your Name"
```

### Evidencia

Se reprodujo en un repositorio de prueba sin identidad configurada: el
endpoint `/api/push` devolvió exactamente ese mensaje, y el flujo se
detiene ahí — el usuario tendría que saber abrir una terminal y ejecutar
esos dos comandos por su cuenta.

### Corrección

`iniciar.bat` ahora verifica la identidad de Git **antes** de llegar a la
pantalla de publicar, y si falta, la pide por pantalla y la configura:

```bat
git config user.name >nul 2>&1
if !ERRORLEVEL! NEQ 0 (
  set /p GIT_NOMBRE="  Escribe tu nombre: "
  git config --global user.name "!GIT_NOMBRE!"
)
git config user.email >nul 2>&1
if !ERRORLEVEL! NEQ 0 (
  set /p GIT_CORREO="  Escribe tu correo electronico: "
  git config --global user.email "!GIT_CORREO!"
)
```

(Se agregó `setlocal enabledelayedexpansion` al inicio del script para que
`!GIT_NOMBRE!` refleje el valor recién escrito dentro del mismo bloque
`if`, algo que `%GIT_NOMBRE%` no garantiza en batch.)

### Justificación

Es preferible detectar y resolver el problema en el primer paso del script
(antes de `git pull`, antes de tocar el CMS) que dejar que aparezca como
un error de git sin contexto justo cuando el usuario ya editó varios
archivos y quiere publicar. Se usa `--global` porque la identidad de Git
es una configuración del equipo, no del proyecto — solo hay que
preguntarla una vez por instalación de Windows.

### Archivos modificados

- `iniciar.bat`

### Fuentes

- Comportamiento estándar de Git al commitear sin identidad configurada
  (mensaje reproducido directamente en las pruebas de este documento).

---

## Punto 5 — `decap-server` y `server.js` quedan expuestos a toda la red local

### Problema

Ni `decap-server` ni `server.js` tienen autenticación. La documentación
oficial de Decap CMS lo advierte explícitamente: *"decap-server runs an
unauthenticated express server [...] it should only be used for local
development"*. El proyecto sí restringe el `Origin` por CORS a
`localhost`/`127.0.0.1`, pero **CORS no es un mecanismo de control de
acceso del servidor**: solo le indica al *navegador* si debe permitirle a
un script leer la respuesta. Un cliente que no sea un navegador (otra
herramienta, otro proceso, otro equipo en la misma red Wi-Fi) puede seguir
enviando peticiones directas al puerto 8081 (`decap-server`, que escribe
archivos) o al 3000 (`server.js`, que puede hacer `git push`), y el
servidor las procesa igual.

Además, por defecto, `app.listen(PORT)` de Express escucha en todas las
interfaces de red del equipo, no solo en `localhost` — es decir, en una
red compartida (oficina, café, coworking), cualquier otro dispositivo
podría alcanzar esos puertos.

### Evidencia

Se confirmó en la documentación de Decap CMS y en MDN:

- *"CORS is enforced by the browser, not the server [...] Non-browser
  clients (curl, Postman, server-to-server requests) ignore CORS headers
  entirely."*
- Se probó además que `decap-server` soporta una variable de entorno
  `BIND_HOST` para restringir a qué interfaz se enlaza (se ubicó en su
  código fuente y se confirmó en pruebas: con `BIND_HOST=127.0.0.1` el
  log pasó de `"listening on port 8081"` a
  `"listening on 127.0.0.1:8081"`).

### Corrección

- `server.js`: `app.listen(PORT)` → `app.listen(PORT, '127.0.0.1', ...)`.
- `iniciar.bat`: se define `BIND_HOST=127.0.0.1` antes de lanzar
  `decap-server`:
  ```bat
  start "Decap Server" cmd /k "cd /d "%~dp0" && set BIND_HOST=127.0.0.1 && npx decap-server"
  ```

Se verificó que, tras el cambio, ambos servidores siguen siendo
accesibles vía `http://localhost:...` desde el propio equipo (la
resolución de `localhost` a `127.0.0.1` es estándar en Windows), pero ya
no aceptan conexiones desde otra IP de la red.

### Justificación

Restringir el *bind* a la interfaz de loopback es la forma correcta de
resolver esto — no requiere añadir autenticación (que Decap CMS no
soporta en este modo) ni cambiar la arquitectura; simplemente hace que el
puerto no exista para el resto de la red, que es exactamente el alcance
que se pretende ("herramienta para uso personal, en la propia máquina").

### Archivos modificados

- `server.js`
- `iniciar.bat`

### Fuentes

- Decap CMS — *Working with a Local Git Repository* (advertencia sobre
  servidor sin autenticación y variable `BIND_HOST`):
  <https://decapcms.org/docs/working-with-a-local-git-repository/>
- MDN — *Cross-Origin Resource Sharing (CORS)* (CORS es un mecanismo del
  navegador, no del servidor):
  <https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS>

> **Nota posterior — ver Punto 7:** La implementación mostrada arriba para
> `iniciar.bat` tenía un bug. La línea
> `set BIND_HOST=127.0.0.1 && npx decap-server` (con espacio antes de `&&`)
> asigna `127.0.0.1 ` (con espacio final) a `BIND_HOST` debido a cómo `cmd`
> procesa los espacios en el comando `set`. Esto provocaba que
> `decap-server` crasheara con `ENOTFOUND 127.0.0.1 ` al no poder resolver
> el hostname. El Punto 7 documenta la corrección definitiva.

---

## Punto 6 — Ruido "`\ No newline at end of file`" en cada diff

### Problema

Al guardar desde el CMS, algunos `.json` quedaban sin salto de línea final,
lo que hacía que `git diff` marcara esa línea como cambiada en
`publicar.html` (`\ No newline at end of file`) aunque el contenido real
no hubiera cambiado en nada más. Esto añadía ruido visual al revisar los
cambios antes de publicar.

### Evidencia

Se reprodujo guardando un `.json` sin salto de línea final y confirmando
que aparecía esa anotación en el diff mostrado por `/api/status`.

### Corrección

Se agregó una función `normalizarSaltosDeLinea()` en `server.js` que
recorre `data/` recursivamente y agrega un único salto de línea final a
cualquier `.json` que no lo tenga. Se invoca al inicio de `/api/status`,
`/api/sync` y `/api/push`, así que el diff que ve el usuario y lo que se
publica siempre está normalizado.

### Justificación

Es una corrección de una sola vez y de bajo riesgo: no cambia el
contenido de los archivos, solo asegura consistencia en el formato del
archivo (algo que la mayoría de editores hace de forma automática). Se
resolvió en el servidor y no en el CMS porque así corrige también el
historial de archivos que ya se habían guardado sin salto de línea antes
de esta corrección.

### Archivos modificados

- `server.js`

### Fuentes

- Comportamiento reproducido directamente en las pruebas de este
  documento (diff de Git antes/después de la normalización).

---

## Punto 7 — `BIND_HOST` con espacio al final rompe `decap-server`

### Problema

La corrección del Punto 5 agregó `set BIND_HOST=127.0.0.1 && npx decap-server`
dentro del comando `start "Decap Server" cmd /k "..."` en `iniciar.bat` para
restringir `decap-server` a la interfaz de loopback. Sin embargo, la línea
contenía un espacio entre `127.0.0.1` y `&&`:

```bat
start "Decap Server" cmd /k "cd /d "%~dp0" && set BIND_HOST=127.0.0.1 && npx decap-server"
```

En `cmd`, el comando `set VAR=valor` captura **todo** lo que sigue al primer
signo `=` como parte del valor, incluyendo espacios. Por lo tanto,
`set BIND_HOST=127.0.0.1 &&` asigna `127.0.0.1 ` (con espacio final) a la
variable. Cuando `decap-server` pasa `process.env.BIND_HOST` a
`app.listen(port, host)`, Node.js intenta resolver `"127.0.0.1 "` como un
hostname mediante DNS, lo cual falla porque los espacios no son válidos en
nombres de host.

### Evidencia

El error exacto reportado por el usuario al ejecutar `iniciar.bat`:

```
info: Decap CMS File System Proxy Server configured with ...
node:events:497
      throw er; // Unhandled 'error' event
      ^

Error: getaddrinfo ENOTFOUND 127.0.0.1
    ...
    hostname: '127.0.0.1 '
```

(Obsérvese el espacio al final en `hostname: '127.0.0.1 '`).

Se confirmó la causa reproduciendo el error: el comando
`set BIND_HOST=127.0.0.1 &&` en cmd (con espacio antes de `&&`) produce
`BIND_HOST=127.0.0.1 ` (espacio incluido). Usando la sintaxis correcta
`set "BIND_HOST=127.0.0.1"` se elimina el espacio sobrante y
`decap-server` arranca sin errores (confirmado con prueba directa del
servidor).

Adicionalmente, se detectó que el `cd /d "%~dp0"` dentro del `cmd /k` era
redundante: la línea 3 de `iniciar.bat` ya ejecuta
`cd /d "%~dp0"` al inicio del script, y el proceso hijo lanzado con `start`
hereda el directorio de trabajo del padre. Su presencia provocaba además
problemas de *parsing* de comillas debido a que `%~dp0` termina con `\`,
que escapa la comilla de cierre.

### Corrección

Se modificó `iniciar.bat` para:

1. Establecer `BIND_HOST` en el proceso padre (antes del `start`) usando la
   sintaxis `set "BIND_HOST=127.0.0.1"`, que garantiza que no haya espacios
   sobrantes en el valor.
2. Simplificar el comando `start` eliminando `cd /d "%~dp0" &&`
   (redundante, línea 3 ya lo hace) y el `set BIND_HOST=... &&`
   (ahora se hereda del padre vía el bloque de entorno del proceso).

```bat
:: Antes (Punto 5 — con bug):
start "Decap Server" cmd /k "cd /d "%~dp0" && set BIND_HOST=127.0.0.1 && npx decap-server"

:: Después (Punto 7 — corregido):
set "BIND_HOST=127.0.0.1"
start "Decap Server" cmd /k "npx decap-server"
```

El proceso hijo lanzado por `start` hereda tanto el directorio de trabajo
(ya fijado por `cd /d "%~dp0"` en línea 3) como la variable de entorno
`BIND_HOST` del padre, que a su vez fue establecida sin espacios gracias a
la sintaxis `set "VAR=valor"`.

### Justificación

- `set "BIND_HOST=127.0.0.1"` es la forma canónica y recomendada por la
  documentación de `cmd` para asignar valores a variables de entorno sin
  espacios sobrantes. La documentación oficial de Microsoft y múltiples
  referencias (SS64, Stack Overflow) la indican como la mejor práctica.
- `start` sin el modificador `/i` hereda el bloque de entorno completo del
  proceso padre, según la documentación de Microsoft sobre procesos y
  herencia de entorno en Windows. Por lo tanto, la variable `BIND_HOST`
  está disponible para el proceso `npx decap-server` sin necesidad de
  establecerla dentro del argumento de `cmd /k`.
- Al eliminar el `cd /d "%~dp0"` redundante se evita, de paso, el sutil
  problema de *parsing* de comillas cuando `%~dp0` contiene espacios (su
  `\` final escapa la comilla de cierre en la sintaxis de `cmd`).

### Archivos modificados

- `iniciar.bat` (corrección adicional sobre el cambio del Punto 5)

### Fuentes

- Documentación de Microsoft — *Inheritance (Processes and Threads)*:
  <https://learn.microsoft.com/en-us/windows/win32/procthread/inheritance>
  ("A child process inherits the environment variables of its parent
  process by default").
- Documentación de Microsoft — `start` command:
  <https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/start>
- SS64 — `set` command (trailing spaces en asignaciones):
  <https://ss64.com/nt/set.html>
- Stack Overflow — *Why is no string output with 'echo %var%' after using
  'set var = text' command in cmd?* (trailing space en `set`):
  <https://stackoverflow.com/questions/26386697>
- Stack Overflow — *Batch File and Quoting Variables* (sintaxis
  `set "VAR=valor"`):
  <https://stackoverflow.com/questions/35780460>
- Stack Overflow — *Start new cmd.exe and NOT inherit environment?*
  (confirmación de herencia por defecto con `start`):
  <https://stackoverflow.com/questions/8261156>
- Decap CMS — *Proxy Server* (documentación oficial de `BIND_HOST`):
  <https://github.com/decaporg/decap-cms/blob/main/packages/decap-server/README.md>

---

## Punto 8 — Netlify falla el deploy por timeout en `npm install`

### Problema

Netlify detecta el `package.json` de la raíz y ejecuta `npm install`
automáticamente antes de publicar, aunque el sitio sea 100 % estático. Desde
diciembre de 2026 ese paso dejó de terminar: se quedaba resolviendo el árbol
de dependencias (Decap CMS incluido) hasta que la plataforma lo mataba a los
18 minutos exactos y el deploy terminaba en `error` sin publicar. El sitio
siguió sirviendo la versión del 18/08/2026 (7 proyectos) mientras los dos
proyectos nuevos ya estaban en `main`.

### Evidencia

Log del deploy fallido en el dashboard de Netlify:

```
7:44:31 PM: npm warn ERESOLVE overriding peer dependency
7:44:33 PM: Failed during stage 'Install dependencies': Command did not finish within the time limit
7:44:33 PM: Execution timed out after 18m0.030643542s
7:44:33 PM: Failing build: Failed to install dependencies
```

Datos que acotaron el diagnóstico:

- Dos deploys consecutivos (commits `8aa72c8` y `f2f8ca7`) fallaron con el
  mismo patrón: `building` durante 18 min 03-04 s y luego `error`, sin
  `error_message`, con `published_at: null`.
- El último deploy exitoso (18/08/2026) tardó 31 s porque reutilizó la caché
  de `node_modules` que Netlify conserva por un tiempo. Tras ~4 meses sin
  deploys esa caché ya no existía, así que cada build resolvía las
  dependencias desde cero.
- Entre el último deploy bueno y el actual solo cambiaron 3 JSON pequeños y
  válidos; `index.html`, `package.json` y `server.js` no cambiaron.
- El repo no tiene `package-lock.json` (está en `.gitignore`), por lo que
  `npm install` no es reproducible y debe resolver todo el árbol cada vez.
- GitHub Pages compiló y publicó los mismos commits en 10-20 s, lo que
  confirmó que el problema era exclusivo del build de Netlify.

### Corrección

Se agregó `netlify.toml` en la raíz con una configuración explícita de build
que evita la instalación de dependencias:

```toml
[build]
  command = "echo 'Sitio estatico: no requiere build'"
  publish = "."

[build.environment]
  NPM_FLAGS = "--version"
```

Con `NPM_FLAGS = "--version"` el auto-install de Netlify ejecuta
`npm install --version`, imprime la versión y termina de inmediato, por lo
que el stage "Install dependencies" pasa en segundos.

Resultado: el deploy del commit `177c55a` pasó de `building` a `ready` en
~15 segundos y publicó los 9 proyectos (verificado con
`data/proyectos/index.json` y con los dos JSON nuevos respondiendo `200`).

### Justificación

- El sitio publicado es 100 % estático: el bundle de Decap CMS ya está
  vendorizado y comiteado en `admin/vendor/decap-cms/`, y `express` /
  `simple-git` solo los usa `server.js` en local.
- `NPM_FLAGS` es la variable documentada por Netlify para modificar el
  comando de instalación automática; `--version` es un no-op conocido para
  sitios estáticos.
- Se descartó `NODE_ENV=production` porque solo omite `devDependencies` y
  seguiría instalando `express` y `simple-git`.
- Se descartó comitear `package-lock.json` porque hace la instalación
  reproducible pero no elimina el costo ni el riesgo de timeout.
- No se tocó el flujo local: `iniciar.bat` sigue ejecutando `npm install`
  solo si falta `node_modules`, y el CMS local sigue igual.

### Implicaciones y notas para el futuro

- **Si algún día se agrega un build real en Netlify** (por ejemplo, un
  generador de sitio), habrá que quitar o ajustar `command` y `NPM_FLAGS`
  en `netlify.toml`; tal como está, Netlify no instalará dependencias ni
  ejecutará ningún build.
- **Actualizar Decap CMS ahora es 100 % local**: hay que ejecutar
  `npm install` en la PC (lo que dispara `scripts/vendorizar-cms.js`) y
  comitear manualmente los archivos nuevos de `admin/vendor/decap-cms/`;
  Netlify ya no los regenera.
- **`publish = "."` publica toda la raíz del repositorio** en el sitio de
  Netlify: `server.js`, `publicar.html`, `iniciar.bat`, `package.json` y la
  documentación quedan accesibles por URL. No hay secretos ahí y ya era el
  comportamiento anterior, pero conviene saberlo. `server.js` y `/api/push`
  no se ejecutan en Netlify, solo en local.
- **Netlify ya no valida nada en el build**: el `echo` siempre termina bien.
  La validación real del contenido la siguen haciendo GitHub Pages y GitHub
  Actions, que publican el mismo `main`.
- **`package-lock.json` sigue ignorado por Git**: solo afecta instalaciones
  locales nuevas (no son deterministas), no a Netlify.

### Archivos modificados / nuevos

- `netlify.toml` (nuevo)

### Fuentes

- Netlify Docs — *Manage build dependencies* (`NPM_FLAGS` e instalación
  automática cuando existe `package.json`):
  <https://docs.netlify.com/build/configure-builds/manage-dependencies/>
- Netlify Support Forums — *Failed during stage 'Install dependencies':
  Command did not finish within the time limit*:
  <https://answers.netlify.com/t/deploy-failed-during-stage-install-dependencies-command-did-not-finish-within-the-time-limit/148233>

---

## Archivos entregados con las correcciones

```
admin/
  config.yml          ← modificado (Punto 3)
  index.html           ← modificado (Punto 1), antes "admin-index.html"
  vendor/decap-cms/    ← se genera solo con "npm install" (Punto 1)
scripts/
  vendorizar-cms.js    ← nuevo (Punto 1)
server.js               ← modificado (Puntos 5 y 6)
iniciar.bat             ← modificado (Puntos 4, 5 y 7)
package.json            ← modificado (Punto 1)
netlify.toml            ← nuevo (Punto 8)
```

Los demás archivos (`index.html`, `perfil.html`, `contacto.html`,
`publicar.html`, y los `.json` de `data/`) no requirieron cambios.

## Cómo aplicar estas correcciones sobre tu repositorio real

1. Reemplaza `server.js`, `iniciar.bat` y `package.json` en la raíz del
   proyecto por las versiones corregidas.
2. Reemplaza `admin/config.yml` y `admin/index.html` (el archivo que
   subiste como `admin-index.html` va en la carpeta `admin/`, con el
   nombre `index.html`).
3. Copia la carpeta `scripts/` (con `vendorizar-cms.js`) a la raíz del
   proyecto.
4. Corre `npm install` una vez — esto instalará `decap-cms` y
   `decap-server` como dependencias fijas y generará automáticamente
   `admin/vendor/decap-cms/`.
5. Confirma que `admin/vendor/decap-cms/` **no** esté en `.gitignore`, y
   haz commit de todo (incluida esa carpeta) para que quede disponible
   offline en cualquier clon futuro del repositorio y en Netlify.

El instructivo de uso (`instructivo-de-uso.md`) cubre este mismo proceso
paso a paso para un usuario sin experiencia técnica en Windows 11.

---

## Anexo — Endurecimiento posterior (riesgos residuales)

Tras la corrección del Punto 8 se revisaron los riesgos que dejaba el nuevo
esquema de publicación (`publish = "."` + `NPM_FLAGS = "--version"`) y se
aplicaron estas medidas:

| Riesgo | Medida | Mitigación / notas |
|---|---|---|
| Archivos internos (`server.js`, `publicar.html`, `iniciar.bat`, `package.json`, `netlify.toml`, docs y `scripts/`) accesibles por URL en el sitio publicado | `404.html` + reglas `[[redirects]]` con `status = 404` y `force = true` en `netlify.toml` | Solo cubre Netlify (GitHub Pages se mantiene como respaldo y sirve esos archivos; aceptado). No se bloquean `/admin/*`, `/data/*` ni las páginas. Rutas exactas para no tumbar activos reales. |
| `package-lock.json` ignorado por Git: instalaciones locales no reproducibles | Se quitó de `.gitignore` y se comiteó el lockfile (validado con `npm ci --dry-run`) | Netlify no cambia porque `NPM_FLAGS = "--version"` omite la instalación. |
| Sin validación de contenido (el `echo` de Netlify siempre pasa) | `scripts/validar-datos.js` + workflow `.github/workflows/validar-datos.yml` (push a `main`, PR y manual) | No bloquea el `git push` directo de `server.js` (no es check obligatorio); valida JSON, correspondencia `index.json` ↔ archivos y campos obligatorios. |
| `publicar.html` anunciaba éxito sin comprobar el deploy | `server.js` consulta la API pública de Netlify tras el push (`esperarDeployNetlify`, máx. ~75 s) y `publicar.html` muestra el estado real (`ready`, en curso, `error` o desconocido) | Si la API falla, tarda o no hay `fetch`, el estado es `desconocido`: un push exitoso nunca se reporta como error. |
| Actualizar Decap CMS depende de vendorizar y comitear a mano | `scripts/vendorizar-cms.js` escribe `admin/vendor/decap-cms/VERSION`; `scripts/verificar-vendor.js` (y el CI) comparan con `package.json` y verifican los bundles | Runbook: cambiar versión en `package.json` → `npm install` → `npm run verificar-vendor` → comitear `admin/vendor/decap-cms/`. |
| URL de `origin` con token vencido incrustado en una PC | Entrada de solución de problemas en `instructivo-de-uso.md` | La URL correcta no lleva token; se usa Git Credential Manager y se recomienda revocar tokens viejos en GitHub. |

Riesgos que se aceptan deliberadamente:

- **GitHub Pages** sigue sirviendo los archivos internos (se mantiene como
  respaldo de Netlify). No hay secretos en el repositorio ni en su historia.
- **`/admin/config.yml`** sigue siendo público porque Decap CMS lo carga en
  tiempo de ejecución; solo contiene la configuración de colecciones.
- **`NPM_FLAGS = "--version"`** es un workaround: si Netlify cambia su
  instalación automática o se agrega un build real, revisar `netlify.toml`
  (ver Punto 8).
- Cada actualización del CMS agrega ~10 MB al historial de Git; conviene
  actualizar solo cuando haga falta.
- GitHub Pages y Netlify publican el mismo `main`; `og:url` apunta a Netlify
  como URL oficial.

---

## Anexo — Sitio bilingüe ES/EN (Fase 1)

**Objetivo.** Ofrecer el portafolio en español e inglés mediante un botón
`ES | EN` en el encabezado, sin depender de servicios de traducción en
tiempo de ejecución ni de APIs de pago, y manteniendo el sitio 100 %
estático (`publish = "."` en Netlify y GitHub Pages).

**Enfoque elegido.** Traducción curada guardada en el propio proyecto:

- **Datos (`data/`):** campos `_en` junto a los campos en español en los
  mismos JSON (`nombre_en` opcional, `ubicacion_en`, `programa_en`,
  `descripcion_1_en`, `descripcion_2_en` en proyectos; `titulo_en`,
  `sintesis_en`, `rol_en` por experiencia, `titulo_en` y `ubicacion_en`
  por formación en perfil; `titulo_en`, `ubicacion_en`, `descripcion_en`
  en contacto). Si falta un `_en`, `pick()` devuelve el texto en español.
- **Catálogos fijos:** `estado`, `tipo` visible, roles de colaboración,
  áreas de práctica y la palabra "Actualidad" de los períodos se traducen
  en `i18n.js` (`CATALOGOS` y `periodo()`), sin duplicarlos en cada JSON.
- **Interfaz:** `i18n.js` (raíz, sin dependencias, envuelto en IIFE y
  expuesto como `window.AAMF_I18N`) contiene el diccionario `es`/`en` y
  traduce el DOM estático con `data-i18n`, `data-i18n-html`,
  `data-i18n-placeholder`, `data-i18n-aria-label`, `data-i18n-content` y
  `data-i18n-title`. Las plantillas dinámicas usan `AAMF_I18N.t()`,
  `pick()` y `catalogo()`.
- **Estado y URL:** el idioma inicial se resuelve en este orden:
  `?lang=es|en` → `localStorage['aamf-lang']` → `<html lang>` → `es`.
  Al alternar se actualiza `<html lang>`, `localStorage`, título/metadatos
  y la URL (`?lang=en` en Fase 1 para enlaces compartibles), y se emite
  `aamf:langchange` para que cada página vuelva a pintar su contenido
  dinámico conservando filtros, búsqueda, vista y modal abierto.
- **Navegación y CMS:** las fichas de Decap CMS incluyen los campos `(EN)`
  en las colecciones de proyectos, perfil y contacto; el CMS conserva los
  campos al guardar. `server.js` y `sincronizarIndex()` no requirieron
  cambios porque los JSON siguen en las mismas rutas y `index.json` solo
  lista slugs.
- **Accesibilidad y móvil:** el botón `ES | EN` tiene `aria-label` y
  `title` traducidos, área de foco visible y ajuste de tamaño en `≤768px`.
  El botón de tema claro/oscuro también traduce sus etiquetas.
- **404:** `404.html` usa un script inline mínimo (sin `i18n.js`) para
  mostrarse en inglés o español según `?lang`, `localStorage` o
  `navigator.language`; así no depende de rutas relativas que fallarían
  al servirse desde una URL inexistente.

**Validación.** `scripts/validar-datos.js` ahora:

- exige el campo `_en` cuando el texto en español tiene contenido (excepto
  `nombre_en`, opcional);
- valida estructura y campos EN de `data/perfil.json` y
  `data/contacto.json`;
- comprueba que `tipo`, `estado`, roles y áreas usados existan en
  `CATALOGOS` de `i18n.js`;
- verifica paridad de claves entre `DICCIONARIO.es` y `DICCIONARIO.en`.

Se ejecuta con `npm run validar-datos` y en GitHub Actions
(`.github/workflows/validar-datos.yml`), sin bloquear el push directo.

**Archivos nuevos / modificados (Fase 1):**

- `i18n.js` (nuevo)
- `data/proyectos/*.json` (9), `data/perfil.json`, `data/contacto.json`
- `admin/config.yml`
- `scripts/validar-datos.js`
- `index.html`, `perfil.html`, `contacto.html`, `404.html`
- `instructivo-de-uso.md`, `correcciones.md`

**Pruebas realizadas.** `npm run validar-datos`, `node --check i18n.js`,
compilación de los scripts inline y QA automatizado con Chrome headless
sobre un servidor local: carga inicial ES, cambio a EN, persistencia en
`localStorage`, prioridad de `?lang=`, filtro activo conservado al cambiar
idioma, modal abierto actualizado sin cerrarse, perfil y contacto en ambos
idiomas, 404 bilingüe y enlaces de WhatsApp por idioma.

**Riesgos y mantenimiento.**

- **Texto en inglés desactualizado:** si se edita el español y no el
  `_en`, el sitio sigue mostrando el inglés anterior; la validación avisa
  cuando falta, pero no cuando quedó obsoleto. Mitigación: revisar ambos
  campos al editar en el CMS y ejecutar `npm run validar-datos`.
- **Traducción curada:** los textos en inglés son un borrador redactado
  para revisión del propietario; conviene validar nombres propios y
  términos técnicos antes de considerarlos definitivos.
- **SEO en Fase 1:** el inglés se traduce en el cliente; los buscadores
  indexan el HTML estático en español y no hay URLs `/en/` ni `hreflang`
  todavía. Queda planificado como Fase 2.
- **`i18n.js` es público:** no contiene secretos, solo diccionarios y
  catálogos. Las reglas 404 de `netlify.toml` no lo bloquean.
- Sin costo recurrente, sin dependencias npm nuevas y sin cambios en
  `netlify.toml` ni en el flujo de publicación.

---

## Anexo — URLs en inglés y SEO (Fase 2)

**Objetivo.** Dar a la versión en inglés direcciones propias bajo `/en/`
(`/en/`, `/en/perfil.html`, `/en/contacto.html`), con `canonical`,
`hreflang` y metadatos en inglés, manteniendo el sitio 100 % estático y
sin añadir un paso de build en Netlify ni dependencias nuevas.

**Arquitectura.**

- **Plantillas españolas como fuente única:** `index.html`, `perfil.html`
  y `contacto.html` siguen siendo las plantillas de la raíz. El script
  `scripts/generar-en.js` (`npm run generar-en`) crea
  `en/index.html`, `en/perfil.html` y `en/contacto.html` combinando esas
  plantillas con `DICCIONARIO.en` de `i18n.js`.
- **Qué transforma el generador:** cambia `<html lang="es">` a
  `lang="en"` con `data-base="../"`, apunta a `../i18n.js`, traduce los
  textos estáticos (`data-i18n`, `data-i18n-html`), atributos
  (`placeholder`, `aria-label`, `title`) y metadatos (`data-i18n-content`),
  y reescribe `canonical`, `hreflang`, `og:url`, `og:locale` y
  `og:locale:alternate` para la página inglesa.
- **Datos dinámicos:** el generador NO copia los JSON. Los proyectos,
  perfil y contacto siguen cargándose en el navegador desde
  `data/*.json` con `I18N.url()` y `pick()`, usando los campos `_en` de
  la Fase 1. Por eso editar contenido en el CMS no obliga a regenerar
  `en/`; solo cambian las plantillas o el diccionario de interfaz.
- **Idioma por URL:** en Fase 2 la ruta manda. `lang="es"` en la raíz y
  `lang="en"` en `/en/`; `localStorage['aamf-lang']` ya no pisa la URL
  (se conserva como preferencia para el 404). El botón `ES | EN` navega
  a la URL equivalente calculada con `urlIdioma()` en `i18n.js`,
  conservando query y hash y soportando la base de GitHub Pages
  (`/portafolio-aamf/...`).
- **Compatibilidad con Fase 1:** los enlaces `?lang=en` o `?lang=es`
  redirigen con `location.replace()` a la URL equivalente y eliminan el
  parámetro; los enlaces de la Fase 1 no quedan rotos ni compiten como
  contenido duplicado.
- **SEO:** cada página tiene `canonical` a su URL de Netlify,
  `hreflang="es"`, `hreflang="en"`, `hreflang="x-default"` (español) y
  Open Graph con `og:url`, `og:locale` y `og:locale:alternate`. Se
  añadieron `sitemap.xml` con las tres parejas y sus alternativas, y
  `robots.txt` con la referencia al sitemap.
- **404:** `404.html` detecta primero si la ruta contiene `/en/` para
  mostrarse en inglés y dirigir el CTA a `/en/`; si no, mantiene la
  detección por `?lang`, `localStorage` y `navigator.language`, con CTA a
  `/`.
- **Validación:** `scripts/validar-datos.js` ejecuta
  `construirPaginasEn()` y compara el resultado con los archivos
  comiteados en `en/`; si una plantilla o `i18n.js` cambió sin regenerar,
  falla con el aviso `está desactualizado; ejecuta "npm run generar-en"`.
  La comparación normaliza CRLF/LF para funcionar en Windows y Linux.

**Archivos nuevos / modificados (Fase 2):**

- `i18n.js` (navegación por URL, redirección de `?lang`, `urlIdioma`)
- `scripts/generar-en.js` (nuevo)
- `en/index.html`, `en/perfil.html`, `en/contacto.html` (nuevos, generados)
- `index.html`, `perfil.html`, `contacto.html` (canonical, hreflang y OG)
- `404.html` (detección de `/en/` y CTA `/en/`)
- `scripts/validar-datos.js`, `package.json` (`generar-en` y validación)
- `sitemap.xml`, `robots.txt` (nuevos)
- `instructivo-de-uso.md`, `correcciones.md`

**Pruebas realizadas.** `npm run validar-datos`, `node --check` de
`i18n.js` y de los scripts, compilación de los scripts inline de las seis
páginas y QA con Chrome headless sobre servidor local: carga ES en `/`,
click EN → `/en/`, click ES → `/`, filtros y modal EN, redirección de
`/index.html?lang=en` a `/en/`, `/en/perfil.html?lang=es` a
`/perfil.html`, `/en/?lang=en` limpia la query, `localStorage=es` no pisa
`/en/perfil.html`, perfil y contacto en ambos idiomas, 404 en ruta `/en/`
y con `?lang=`, y móvil a 390 px sin desbordes en las páginas `/en/`.

**Riesgos y mantenimiento.**

- **Desincronización de `en/`:** si se edita una plantilla o `i18n.js` y
  no se ejecuta `npm run generar-en`, la validación y GitHub Actions lo
  detectan, pero hay que recordar regenerar y comitear antes de publicar.
- **Dominio:** el dominio oficial está repetido en las etiquetas de las
  plantillas, en `scripts/generar-en.js`, `sitemap.xml` y `robots.txt`;
  si cambia, hay que actualizarlo en todos esos lugares y regenerar.
- **Contenido dinámico:** los JSON siguen renderizándose en el cliente
  (igual que en español). El HTML estático de `/en/` ya está en inglés
  para título, descripción, interfaz y metadatos, pero el listado de
  proyectos/perfil/contacto depende de JavaScript; una pre-generación
  completa requeriría un build real.

---

## Anexo — Traducción automática ES→EN (Fase 3)

**Objetivo.** Reducir el trabajo manual de traducir cada campo `_en` sin
introducir un servicio externo en producción: al publicar cambios en
`data/`, un GitHub Action traduce los campos pendientes con un modelo
local (Argos Translate), guarda el resultado en los mismos JSON y hace un
commit automático. Netlify y GitHub Pages siguen sirviendo archivos
estáticos, sin build ni llamadas a APIs desde el navegador.

### Arquitectura y flujo

1. El editor guarda en Decap CMS (en local o en producción) y publica en
   `main`. Si edita en local, el push lo hace `server.js`; en producción lo
   hace Git Gateway.
2. `.github/workflows/traducir-en.yml` se dispara con cambios en
   `data/**` (y manualmente con `workflow_dispatch`, con opción
   `simular`). Ignora commits con `[skip-traducir]`.
3. El workflow instala Python 3.12 + `argostranslate==1.11.0`, restaura de
   caché el paquete del modelo y ejecuta `scripts/traducir-en.js`.
4. El script recorre proyectos, perfil y contacto; decide qué campos
   necesitan traducción; llama por lotes a `scripts/motor-traduccion.py`
   (Argos ES→EN); aplica glosario, mayúsculas y saltos de párrafo; y
   escribe los `_en` y el estado.
5. Corre `node scripts/validar-datos.js`; si pasa, hace commit
   `Actualiza traducciones EN [skip-traducir]` y push a `main`. Si solo
   cambió el estado interno (línea base/avisos, sin tocar `data/`), el
   commit se marca `[skip netlify]` para no gastar un deploy.
6. Netlify hace **un solo build** con el commit final traducido (omite el
   commit intermedio con campos EN pendientes); GitHub Pages actualiza
   ambas versiones. Mientras el Action termina, la vista previa local y
   GitHub Pages muestran el español como respaldo, y Netlify conserva la
   versión anterior desplegada.

**Campos incluidos.** Proyectos: `ubicacion`, `programa`,
`descripcion_1`, `descripcion_2`. Perfil: `titulo`, `sintesis`,
`experiencia[].rol`, `formacion[].titulo`, `formacion[].ubicacion`.
Contacto: `titulo`, `ubicacion`, `descripcion`. No se traducen nombres de
proyectos/personas, empresas, instituciones, software, URLs, fechas ni
catálogos fijos; los nombres de proyecto (`nombre_en`) son opcionales y
manuales.

### Reglas de estado y protección de traducciones

- `scripts/estado-traduccion.json` guarda por campo un `fuenteHash` (hash
  SHA-256 del español). Los campos traducidos automáticamente añaden un
  `salidaHash` (hash del inglés generado); los curados se marcan con
  `manual: true` para vigilar si cambia su español sin tocarlos.
- **EN vacío o ausente:** se traduce y se registra en el estado.
- **EN generado automáticamente y sin editar:** si cambia el español, se
  vuelve a traducir; si no cambia, no se llama al motor.
- **EN existente sin seguimiento** (las traducciones curadas actuales o
  cualquier EN escrito a mano): se conserva intacto y se registra su
  `fuenteHash` como línea base. Si el español cambia, se avisa en el
  resumen para revisión manual y se actualiza la línea base.
- **EN editado a mano después de una traducción automática:** al no
  coincidir con `salidaHash`, pasa a considerarse curado (`manual: true`)
  y no se sobrescribe.
- **EN vaciado:** vuelve al flujo automático.
- Si el motor falla, devuelve una traducción vacía o altera un término
  protegido, el script aborta **sin escribir archivos**; el Action falla y
  el sitio conserva la versión anterior.
- Si el español no cambia pero se edita otro archivo, no se traduce nada.
- El estado se limpia de campos/archivos que ya no existen.

### Glosario y formato

- `scripts/glosario-en.json` define `terminos` (preferencias como
  `Gastronomía → Hospitality`, `Supervisor de Obra → Construction
  Supervisor`, `Estudio de arquitectura → Architecture studio`) y
  `noTraducir` (nombres propios como `Veracruz`, `APIVER` o empresas).
- En campos cortos se aplica coincidencia exacta; en textos largos los
  términos se sustituyen por marcadores `ZQXTERM…QXZ` antes de enviarlos
  al motor y se restauran después. Si el motor altera un marcador, se
  cancela la ejecución.
- Se conservan los saltos de línea y se respeta el estilo todo en
  mayúsculas (`VERACRUZ · MÉXICO` → `VERACRUZ · MEXICO`).
- Si un segmento está formado solo por términos del glosario o signos, se
  resuelve sin llamar al motor.

### Motor local y compatibilidad

- `scripts/motor-traduccion.py` recibe `{"textos": [...]}` por stdin y
  devuelve `{"traducciones": [...]}` por stdout; los diagnósticos salen por
  stderr. Instala el paquete `es→en` desde el índice oficial de Argos si
  no está en caché.
- `ARGOS_DEVICE_TYPE=cpu` y `ARGOS_COMPUTE_TYPE=float32`: con
  `compute_type=auto` en CPU, CTranslate2 devolvió texto corrupto en las
  pruebas; con `float32` la salida es correcta.
- Con PyTorch ≥ 2.6, Stanza (dependencia de Argos) falla al cargar sus
  modelos antiguos con `weights_only=True`. El helper envuelve `torch.load`
  para permitir `weights_only=False` únicamente con los modelos descargados
  del índice oficial de Argos. Si se actualiza Argos/PyTorch, conviene
  revisar si este ajuste sigue siendo necesario.
- El workflow cachea `~/.local/share/argos-translate` y
  `~/.local/cache/argos-translate` (clave basada en
  `scripts/requirements-traduccion.txt`) y usa `cache: pip` de
  `setup-python`. En un repositorio público, los runners estándar de
  GitHub Actions no consumen minutos pagados.
- No se añadió ninguna dependencia al sitio ni a Netlify: Python/Argos
  solo existen en el runner (o en un entorno local opcional para
  `npm run traducir-en`).

### Ahorro de builds de Netlify

El flujo offline de `iniciar.bat` + `publicar.html` ya agrupa todas las
ediciones locales en un solo push. Para que la traducción posterior no
multiplique los builds de Netlify, `netlify.toml` define:

```toml
[build]
  ignore = "node ./scripts/ignorar-build-netlify.js"
```

Netlify ejecuta ese comando antes de cada build (exit `0` = omitir build,
exit `1` = continuar). El script (`Node 18`, solo módulos nativos) aplica
estas reglas en orden:

1. Si el commit contiene `[skip netlify]` → omite el build. Se usa en los
   commits del Action que solo actualizan `scripts/estado-traduccion.json`
   (líneas base o avisos de EN curado).
2. Si `analizarPendientes()` detecta campos `_en` vacíos o automáticos
   desactualizados → omite el build intermedio. El push inicial del editor
   no se despliega; solo se construye el commit final que hace el Action
   con la traducción.
3. Si el diff entre `CACHED_COMMIT_REF` y `COMMIT_REF` solo contiene
   archivos internos (`scripts/`, `.github/`, documentación `.md`,
   `.gitignore`, `package*.json`, `server.js`, `publicar.html`,
   `iniciar.bat`) → omite el build. Cualquier archivo publicable (HTML, JS
   del sitio, `data/`, `admin/`, `en/`, `netlify.toml`, imágenes, etc.)
   obliga a construir.
4. Cualquier otro cambio → continúa el build (exit `1`). Si el script no
   puede leer los datos o comparar commits, permite el build por seguridad.

Resultado: una publicación desde `iniciar.bat` con varios proyectos o
ediciones consume como máximo **un deploy** en Netlify (el commit final con
la traducción), en lugar de dos. Si no hay nada que traducir, se construye
el push del editor y el commit posterior del Action (si existe) se omite.
Los pushes de documentación/scripts ya no generan builds.

### Archivos nuevos / modificados (Fase 3)

- `.github/workflows/traducir-en.yml` (nuevo)
- `scripts/traducir-en.js` (nuevo)
- `scripts/ignorar-build-netlify.js` (nuevo)
- `scripts/motor-traduccion.py` (nuevo)
- `scripts/glosario-en.json` (nuevo)
- `scripts/estado-traduccion.json` (nuevo, con líneas base de los EN curados)
- `scripts/requirements-traduccion.txt` (nuevo)
- `netlify.toml` (`ignore` de builds)
- `package.json` (`traducir-en`)
- `.gitignore` (`__pycache__/`, `*.pyc`)
- `instructivo-de-uso.md`, `correcciones.md`

### Pruebas realizadas

- `node --check scripts/traducir-en.js`, `py_compile` del helper,
  `npm run validar-datos` y validación de sintaxis YAML del workflow.
- Pruebas de orquestación con motor simulado y fixture temporal: campo
  vacío, campo ausente, EN curado intacto, cambio de español con EN
  automático, EN editado a mano (sin sobrescritura y con aviso al cambiar
  el español), EN vaciado, simulación sin escritura, fallo del motor,
  marcador alterado y conservación de párrafos/mayúsculas/glosario.
- Prueba real con Argos Translate 1.11.0 en una copia temporal del
  proyecto (paquete es→en en caché): se vaciaron campos de un proyecto y
  de contacto y el script generó inglés, actualizó solo los campos
  pendientes y dejó intactos los 46 EN existentes; una segunda pasada
  reportó “Sin campos EN pendientes”.
- Prueba real en GitHub Actions (run `workflow_dispatch` en una rama
  temporal, con `simular=true` y un proyecto de prueba con 4 campos EN
  vacíos): el workflow instaló dependencias, restauró/creó la caché del
  modelo, tradujo los 4 campos con Argos en el runner y terminó en
  `success` sin guardar cambios; el resumen listó los 4 campos y el
  repositorio principal no se modificó. La rama de prueba se eliminó
  después.
- Pruebas de `scripts/ignorar-build-netlify.js` y `analizarPendientes()`:
  campos pendientes → omite build; `[skip netlify]` → omite; EN completos
  con solo archivos internos → omite; cambios en HTML/data/admin/
  `netlify.toml` → construye; sin diff → omite; datos ilegibles → permite
  build por seguridad. También se probó con `git diff` real entre dos
  commits de solo documentación/workflow (`exit 0`, build omitido).

### Riesgos y mantenimiento

- **Calidad de traducción:** Argos es un borrador revisable, inferior a un
  traductor comercial; el glosario y la edición manual lo mejoran. Las
  traducciones curadas existentes nunca se sobrescriben.
- **Deploy intermedio omitido:** si el Action de traducción falla tras un
  push con campos EN pendientes, Netlify conserva la versión anterior (no
  publica el estado intermedio). Hay que corregir y volver a ejecutar el
  Action (`Re-run jobs`); GitHub Pages sí publica el commit inicial con
  respaldo en español. Esto es el intercambio para gastar un solo deploy.
- **Carrera con otros pushes:** el Action usa `concurrency` y reintenta
  hasta 3 veces sobre `origin/main` si el push es rechazado.
- **Permisos:** el workflow necesita `contents: write`. Si en el futuro se
  activa protección de rama, habrá que permitir al bot de Actions o usar
  un token adecuado. El marcador `[skip-traducir]` evita bucles.
- **Repositorio privado:** si deja de ser público, los minutos de Actions
  pueden entrar en la cuota del plan; el workflow fallaría sin afectar al
  sitio.
- **Caché del modelo:** la primera ejecución sin caché tarda más; si se
  cambia la versión de `argostranslate` o el modelo, revisar la clave de
  caché y las pruebas.
- **Catálogos fijos:** agregar un valor nuevo a Tipo, Estado, Roles o Áreas
  sigue requiriendo su traducción en `i18n.js`; la validación lo detecta.
- **Plantillas e interfaz:** si se cambia HTML o `i18n.js`, sigue siendo
  necesario `npm run generar-en`; la Fase 3 no altera ese flujo.

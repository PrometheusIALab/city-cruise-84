# Bitácora de City Cruise ’84 · Tucumán Edition

Qué se hizo, en qué orden y cómo, desde la ciudad clásica hasta la versión publicada.
El detalle línea por línea está en los commits (`git log`). Acá van las decisiones y el porqué.

- Juego publicado: https://city-cruise-84-tucuman.pages.dev
- Repo: https://github.com/Chatgpt-Prometheus/city-cruise-84-tucuman (rama `main`)
- Versión clásica, aparte y sin tocar: repo `city-cruise-84`, rama `main`

## 1. Punto de partida: la ciudad clásica (noviembre–diciembre 2026)

City Cruise ’84 empezó como un juego de manejo cenital con estética de los 80: sin reloj, sin daño y sin game over. Tiene una ciudad inventada y modos de paseo libre y taxi.

Versiones de la clásica:
- **v0.12:** se puede instalar como app (PWA), tiene volante táctil grande y busca actualizaciones sola.
- **v0.19:** suma la autopista (`hwGo` / `renderHighway`), los viajes largos en taxi y mejoras de manejo.

Todo el juego vive en un solo `index.html` (canvas 2D).

## 2. Las calles reales de Tucumán (Codex, 12 dic 2026)

Commits `af7bba4` a `30a6a25`. El detalle está en el [README](../README.md).

- Se descargó de **OpenStreetMap** el centro de San Miguel de Tucumán (`tools/import_osm.py`) y se derivaron las manzanas (`tools/derive_blocks.py`).
- `maps/tucuman.json` guarda calles, nodos, manos y plazas. `maps/tucuman-data.js` tiene los mismos datos, para poder abrir el juego sin servidor.
- `maps/vector-city.js` es el motor de ciudad vectorial:
  - superficie: asfalto, vereda o sólido;
  - tráfico que respeta las manos;
  - calle más cercana;
  - destinos de taxi.
- La ciudad clásica sigue disponible con `?mapa=clasico`. Cada ciudad guarda su propia partida (`cityKey`).
- Pruebas: `node --test tests/vector.test.js` y `node tests/browser.mjs`.

## 3. Que se vea como Tucumán (Claude, sesión 1, 12 dic 2026)

Incluido en el commit `836f65d`.

> Esta sección la escribió la sesión 2 a partir del código y de las notas de la sesión 1. Si falta algo, pedíselo a la sesión 1.

### Plano repintado (`maps/vector-city.js`, `paint`)

- **Damero enderezado:** `gridAngle` busca el ángulo dominante de las calles y gira todo el plano para que la cuadrícula quede recta, como en la clásica.
- **Manzanas al estilo clásico:** vereda de 10 px (`SW`) y edificios decorativos.
- **Nombres de calle** pintados sobre el asfalto con la fuente pixelada. El plano se pinta una sola vez, cuando la fuente ya cargó.

### Edificios emblemáticos (`LANDMARKS` en `index.html`)

Las imágenes las hizo Gemini, vistas desde arriba (originales en `raw/`, recortadas en `maps/`).

Cada edificio se ubica de una de dos formas:
- con `park` (la plaza de al lado) y `dir` (hacia qué lado);
- con `at: [calle, calle]` (una esquina) y `rect` (un rectángulo fijo).

`face` indica hacia dónde mira la fachada. `city.landmarkSpot()` busca el lugar libre dentro de la manzana.

Ubicaciones que confirmó el usuario:

| Edificio | Dónde |
|---|---|
| Casa de Gobierno | Manzana al oeste de Plaza Independencia, cruzando 25 de Mayo, con la fachada hacia la plaza |
| Catedral | Al sur de la plaza |
| San Francisco | Manzana noroeste de 25 de Mayo y San Martín |
| Casa Histórica | Frente a la peatonal Congreso, mirando al este |
| Teatro San Martín | Sarmiento 600, lado norte, entre Muñecas y 25 de Mayo. Queda fuera de la zona jugable: es solo decorado |

### Plazas, peatonal y vida en la calle

- **Plaza Independencia** (`PLAZAS`): una imagen cubre toda la plaza y la Estatua de la Libertad de Lola Mora va en el centro.
- **Peatonal Congreso** (`PEATONALES`, `city.peatonal()`): OSM no trae las calles peatonales, así que se agrega a mano. Va desde Congreso y San Lorenzo hasta 24 de Setiembre, con adoquines.
- **Línea 4:** uno de cada cinco vehículos es un colectivo de la línea 4 (`maps/colectivo.png`), más largo y más lento.
- **Hora del día:** arranca en la hora real del teléfono y un día dura 8 minutos de juego. Hay noche, amanecer, siesta y atardecer, con faroles en las esquinas (`dayHour`, `drawNight`).
- **Destinos de taxi con nombre:** `city.place()` dice «Plaza Independencia» o «San Martín y Laprida».
- **Semáforos** en las avenidas.

### Portada

`maps/portada.jpg`, hecha con Gemini. Después aparece un menú chico abajo mientras la cámara recorre los edificios. El usuario pidió poco texto: los controles se aprenden jugando.

## 4. Guía, cortes, nafta y Ruta 9 (Claude, sesión 2, 12 dic 2026)

Incluido en el commit `836f65d`.

### Guía turística

Es un tercer botón en el menú (`#goTour`), que aparece solo en Tucumán.
- **Puntos:** 10 (`GUIDE`). Al pasar cerca de uno (`GUIDE_NEAR` = 46 px) aparece una tarjeta de 2 o 3 líneas.
- **Progreso:** se guarda en `localStorage` con `cityKey('paseoRojo.guia')`.
- **En pantalla:** puntos verdes en el minimapa y el contador «GUIA n/10».
- **Textos:** solo datos firmes. Se dejaron afuera los dos que las fuentes no confirman: el año de terminación de la Casa de Gobierno (1910 o 1912) y el año en que el Teatro cambió de nombre.

### Cortes en el centro: feria, marcha y procesión

- **Cuándo:** el primer corte llega a los 70 s, dura 180 s y se repite cada 150 a 270 s (`evStart`, `updateEvents`).
- **Una cuadra entera:** `cuadra(e)` une los tramos cortos de OSM (25 de Mayo está partida en 6) para cortar de esquina a esquina.
- **Dónde:**
  - procesión en la calle frente a la fachada de la Catedral;
  - marcha frente a la Casa de Gobierno;
  - feria cerca de Plaza Independencia.
- **Bloqueo:** `closedAt()` hace que `surfAt` devuelva «sólido» dentro del corte. Al tráfico se le pasa `avoid` en `city.advance()` para que no entre, y si un auto queda sin salida reaparece en otro lado. El colectivo de la línea 4 también desvía.
- **Dibujo** (`drawEvent`):
  - vallas rojas y blancas y un solo cartel sobre la vereda;
  - la feria tiene puestos con toldos;
  - la marcha, gente con banderas celestes y blancas;
  - la procesión, dos filas y las andas.

### Estación de servicio y comida rápida

`cornerLot(calleA, calleB, sx, sy, kind)` arma una playa de 72 px en la esquina real. Reusa la lógica clásica de nafta y comida (`ZONES`, `POIS`, `updateStops`).
- **Nafta:** Av. Roca y 9 de Julio, esquina noreste.
- **Comida rápida:** Santiago del Estero y 25 de Mayo, lado este, esquina noreste.
- **Detalle:** la playa empieza 2 px adentro de la vereda. Si no, quedaba una línea sólida de 1 px que frenaba el auto.

### Salida a la Ruta 9

`CITY_EXIT` está en el extremo este de Sarmiento, que ahí sigue como Av. Gobernador del Campo.
- **Ida:** se entra a la autopista clásica con paisaje de montaña y ciudad (sin mar).
- **Vuelta:** por la salida de la derecha; `hwSpot()` deja el auto yendo al oeste.
- **Cartel:** «RUTA 9 >». En modo taxi la salida está cerrada (`gateOpen`).

## 5. Problemas encontrados y cómo se arreglaron

| Problema | Causa | Arreglo |
|---|---|---|
| En el celular, calles verde fuerte y la plaza a medias (sesión 1) | Achicar y girar imágenes directamente sobre el plano grande lo dañaba en teléfonos | Cada imagen se achica y se gira en un lienzo chico aparte, y recién después se pega en el plano |
| En el celular, manzanas grises sin edificios y sin las imágenes de los edificios (commit `f08985c`) | El plano grande (`world`) vivía en la memoria de la placa de video, y el teléfono lo perdía después de pintarlo: quedaban las calles y lo último pintado | `world.getContext('2d', { willReadFrequently: true })` lo pasa a memoria común, igual con la pantalla y la capa de noche. Las playas de nafta y comida se dibujan en pantalla en cada cuadro (`drawLots`), no sobre el plano. Probado en el teléfono: se ve bien |
| La app instalada daba `ERR_FAILED` y el link pegado andaba (commit `160c48d`) | Cloudflare Pages redirige `/index.html` a `/`. El service worker guardaba la redirección y el navegador no abre una página redirigida desde la caché | `sw.js` abre la página desde la copia de `./` (`SCOPE.href`) |
| «GUÍA» y «PROCESIÓN» se veían mal | La fuente Press Start 2P no tiene mayúsculas con tilde | En el canvas y en los botones se escribe sin tilde: «GUIA», «PROCESION» |
| La marcha no encontraba lugar | 25 de Mayo está partida en tramos muy cortos en OSM | `cuadra()` une los tramos en cuadras enteras |

## 6. Cómo se trabaja en este proyecto

- **Probar antes de subir:** cada cambio va primero a un link de prueba (artifact de claude.ai «City Cruise ’84 · Tucumán (prueba)»). El usuario lo prueba en su teléfono, y recién con su OK se hace commit, push y publicación.
- **Publicación:** Cloudflare Pages, proyecto `city-cruise-84-tucuman`, conectado a este repo. Se creó por «Continúa en Pages», no por el flujo de Workers. Configuración:
  - rama `main`;
  - sin framework;
  - sin comando de compilación;
  - salida en la raíz.

  Cada push a `main` se publica solo.
- **Archivos guardados en el teléfono:** si cambia un archivo que el teléfono guarda, hay que subir la versión de `CACHE` en `sw.js` (va por `v9`). Si no, los teléfonos siguen con la copia vieja.
- **Imágenes nuevas:** las hace Gemini con un pedido exacto: vista cenital, pixel art, PNG con fondo transparente y la paleta del juego. Se guardan en `maps/` y se agregan a `PATHS` en `sw.js` y a `FILES` en `tools/package_pages.py`.
- **Ayudas de prueba:** en localhost, con `?test`, están `cityCruiseDebug` (auto, tráfico, `LOTS`, `ZONES`, `ev`, `evStart`, `setHour`), `cityCruiseTest()` y `cityCruiseBoard`.
- **Pendiente:** llenar las manzanas grises grandes y darle al centro un aspecto más de ciudad densa.

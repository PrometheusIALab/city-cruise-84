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

Incluido en el commit `836f65d`. Revisado por la sesión 1.

### Qué se encontró en lo de Codex

- **Se dejó igual:** el plano de OpenStreetMap (114 calles con sus manos), el tráfico, el modo taxi, los choques y el mapa guardado dentro del juego.
- **Se rehízo:** el dibujo. Las manzanas eran rectángulos marrones lisos, el plano salía torcido (el damero de Tucumán está girado unos 12°) y el nombre de la calle flotaba en un cartel arriba de la pantalla.

### Plano repintado (`maps/vector-city.js`, `paint`)

- **Damero enderezado:** `gridAngle` busca el ángulo dominante de las calles y gira todo el plano para que la cuadrícula quede recta, como en la clásica. Las calles y su orden son los reales; solo el norte queda apenas inclinado.
- **Manzanas al estilo clásico:** vereda de baldosas de 10 px (`SW`) con cordón, edificios con techos de colores y sombra, casas con jardín, playas de estacionamiento y plazoletas con árboles. Las plazas reales tienen senderos, árboles, fuente y su nombre.
- **Pintura de la calle:** cebras en las esquinas, línea amarilla en las de doble mano y flechas en las de mano única.
- **Nombres sobre el asfalto** con la fuente pixelada (`labelsFor`). Si no entra en la cuadra, se acorta: sin el año («24 DE SETIEMBRE»), sin «AV.», y por último solo el apellido («ROCA»). Las palabras largas usan abreviaturas (`ABBR`: Gral., Dr., Pte.…). Se sacó el cartel flotante.
- **Un solo nombre por cuadra:** las avenidas de doble calzada (por ejemplo Avellaneda) son dos calles paralelas en OSM y cada una llevaba su nombre. Ahora, si ya hay el mismo nombre a menos de 90 px, no se repite (`placed`).
- **Se pinta una sola vez**, cuando la fuente y las imágenes ya cargaron. Tarda la mitad que la versión de Codex (0,7 s contra 1,5 s en la PC).
- **Semáforos** en las 206 esquinas donde cruza una avenida o calle principal. Las dos manos de una avenida cambian juntas, con el ciclo de 16 s de la clásica, y el tráfico frena antes de la cebra.

### Edificios emblemáticos (`LANDMARKS` en `index.html`)

Las imágenes las hizo Gemini: vista cenital, PNG con fondo transparente y frente hacia abajo de la imagen. El juego las gira para que miren a su calle.

**Cómo se procesaron:** se abren en el navegador, se recortan por la transparencia (no por color: ya venían transparentes y un primer intento que tomó el gris como fondo las dañaba), se achican a 256 px como máximo y se guardan en `maps/`. Los originales quedan en `raw/`.

**Cómo se ubica cada uno** (`city.landmarkSpot()`):
- `park` + `dir`: la manzana vecina a una plaza, hacia ese lado (`[-1,0]` = oeste).
- `at: [calle, calle]` + `dir`: la manzana de esa esquina, hacia ese lado (`[-1,-1]` = noroeste).
- `at` + `rect: [dx, dy, w, h]`: un rectángulo fijo medido desde la esquina, cuando la manzana automática no sirve (Casa Histórica, Teatro).
- `face`: hacia dónde mira la fachada. Si falta, mira al lado contrario de `dir`.
- Nunca usa una manzana que tenga adentro una plaza.
- Tamaño máximo 124 px, para que todos se vean parejos aunque la manzana sea enorme.

Alrededor del edificio se pinta una explanada de baldosas, y los edificios inventados, árboles sueltos y plazoletas no se dibujan encima (`busy`).

Ubicaciones que confirmó el usuario (algunas costaron dos o tres intentos: conviene preguntarle antes de ubicar algo nuevo):

| Edificio | Dónde | Cómo está escrito |
|---|---|---|
| Casa de Gobierno | Manzana al oeste de Plaza Independencia, cruzando 25 de Mayo, fachada hacia la plaza | `park:'Plaza Independencia', dir:[-1,0]` |
| Catedral | Al sur de la plaza | `park`, `dir:[0,1]` |
| San Francisco | Manzana noroeste de 25 de Mayo y San Martín, en diagonal a la plaza | `at`, `dir:[-1,-1]`, `face:[1,0]` |
| Casa Histórica | Frente a la peatonal Congreso, mirando al este | `at:['Congreso de Tucumán','San Lorenzo']`, `rect`, `face:[1,0]` |
| Teatro San Martín | Sarmiento 600, lado norte, entre Muñecas y 25 de Mayo, en diagonal a Plaza Urquiza. Queda fuera de la zona jugable: es solo decorado | `at:['Avenida Sarmiento','Muñecas']`, `rect`, `face:[0,1]` |

### Plazas, peatonal y vida en la calle

- **Plaza Independencia** (`PLAZAS`): una imagen cubre toda la plaza, recortada con la forma real de la plaza, y la Estatua de la Libertad de Lola Mora va en el centro (`size: .34`). Se arma en un lienzo chico y después se pega.
- **Peatonal Congreso** (`PEATONALES`, `city.peatonal()`): OSM no trae las peatonales (`import_osm.py` las descarta), así que se agregan a mano. `peatonal({at, dir, to})` sale de la esquina `at`, avanza hacia `dir` y se detiene al llegar a la calle `to`. Va desde Congreso y San Lorenzo hasta 24 de Setiembre (dos cuadras), con adoquines y árboles cada 56 px. Para sumar otra (por ejemplo Mendoza), es una línea más.
- **Taxi con destinos reales:** el pasajero pide una esquina («24 de Setiembre y Ayacucho»), una plaza o un edificio emblemático. El destino queda escrito debajo del minimapa (`city.place()`, `cityDrop`).
- **Línea 4:** uno de cada cinco vehículos es un colectivo (`maps/colectivo.png`), más largo y más lento. Los autos le dejan más espacio (`long`) y choca a lo largo.
- **Hora del día** (solo Tucumán): arranca en la hora real del teléfono y un día dura 8 minutos (`DAY_LEN = 480`). La hora va debajo de la barra de nafta.
  - De noche se oscurece con una capa (`nightC`) que tiene agujeros de luz en los faroles (esquinas con 3 calles o más) y en los faros de los autos.
  - En la siesta (13:30 a 16:30) la mitad del tráfico desaparece, siempre fuera de la pantalla (`c.off`).

### Portada viva

- **Portada:** `maps/portada.jpg`, hecha con Gemini (achicada a 756×1344). Título grande y «TOCÁ PARA EMPEZAR». Aparece solo al abrir el juego.
- **Menú:** al tocar queda un menú chico abajo, con una sola línea de texto y los botones. El usuario pidió sacar las explicaciones del volante, la palanca y el teclado: los controles se aprenden jugando, con el aviso corto que aparece al arrancar.
- **Recorrido:** detrás del menú la cámara pasea por Casa de Gobierno, San Francisco, Catedral y Casa Histórica (`tourAt`). Apunta adonde quedó dibujado cada edificio (`rect`), no al centro de su manzana, y se corre un poco hacia arriba para que el edificio no quede tapado por el menú.

### Cómo se probaba

- `node --test tests/vector.test.js` después de cada cambio del motor.
- Navegador en tamaño de celular (375×812) con `?test`: `cityCruiseDebug.LANDMARKS` da dónde quedó cada edificio (`rect`), `setHour(22.5)` muestra la noche y `cityCruiseBoard(x, y)` lleva el auto a un punto.
- Antes de recargar: desregistrar el service worker y borrar las cachés. Si no, se ve la versión vieja.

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
| En el celular, calles verde fuerte y la plaza a medias (sesión 1) | Achicar y girar imágenes directamente sobre el plano grande lo dañaba en teléfonos | Cada imagen se achica y se gira en un lienzo chico aparte (`small()` en `paint`), y recién después se pega en el plano sin escalar. El usuario lo probó en el teléfono: el verde desapareció y la plaza cargó entera |
| Nombres de calle repetidos uno al lado del otro (sesión 1) | Las avenidas de doble calzada son dos calles paralelas en OSM | Si el mismo nombre ya está a menos de 90 px, no se pinta (`placed`) |
| Imágenes de Gemini dañadas al recortarlas (sesión 1) | El recorte tomaba el gris como fondo, pero ya venían transparentes | Recortar por la transparencia |
| El Teatro caía dentro de Plaza Urquiza (sesión 1) | `landmarkSpot` aceptaba la manzana de la plaza | Se saltean las manzanas con una plaza adentro. Después se fijó con `rect` |
| San Francisco salía enorme (sesión 1) | Su manzana es muy grande | Tamaño máximo de 124 px |
| Árboles y plazoletas encima de los edificios (sesión 1) | Se dibujaban sin mirar dónde iban los edificios | Se omite cualquier plazoleta que se cruce con un edificio (`busy`) |
| El recorrido de la portada mostraba manzanas vacías (sesión 1) | Apuntaba al centro del lugar libre de la manzana | Apunta al `rect` donde quedó dibujado el edificio |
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
- **Antes de dibujar algo nuevo en el plano** (manzanas, edificios, imágenes), por lo que pasó en los celulares:
  - el plano `world` se crea con `getContext('2d', { willReadFrequently: true })`. No sacarlo, o el teléfono vuelve a perder lo pintado y quedan manzanas grises;
  - nunca achicar ni girar una imagen directamente sobre `world`: prepararla en un lienzo chico con `small()` y pegarla sin escalar;
  - lo que cambia o aparece durante el juego (como las playas de nafta y comida) se dibuja en pantalla en cada cuadro, no sobre el plano;
  - probar en el teléfono: en la PC estos errores no aparecen.
- **Pendiente:** llenar las manzanas grises grandes y darle al centro un aspecto más de ciudad densa.

# City Cruise ’84 · Tucumán Edition

**Proyecto: PrometheusIALab.** Juego aparte de la versión clásica (repo `city-cruise-84`). Se juega en https://city-cruise-84-tucuman.pages.dev. Qué se hizo y cómo, desde el inicio: [docs/BITACORA.md](docs/BITACORA.md). Manejo cenital arcade, sin reloj, daño ni fin de partida. El escenario del piloto corresponde al centro de San Miguel de Tucumán.

## Jugar y probar

- Extraé el ZIP y abrí `index.html`. No requiere instalación. Para probar la instalación PWA y la caché, serví la carpeta por **HTTPS** o **localhost**: `python -m http.server 8000` y abrí [localhost:8000](http://localhost:8000).
- **PC:** flechas o WASD, espacio para frenar; 1, 2, 3, R y N para cambios. **Celular:** volante táctil y palanca. En primera marcha es más fácil girar en las calles angostas.
- **Paseo libre** permite recorrer el centro. **Taxi** usa puntos de ascenso y descenso en la red navegable. Los nombres de las calles aparecen al circular. Las flechas sobre el asfalto marcan las manos únicas registradas en el plano; el tráfico las sigue. El jugador no recibe multas.
- **Ciudad clásica** (selector del menú) conserva los modos, las paradas, los peatones y la autopista originales. La edición Tucumán tiene su propia partida. El saldo del taxi es ficticio.
- En móvil: pasar dos cruces, girar, volver marcha atrás, cerrar y volver a abrir en modo avión **después de una primera carga en HTTPS**; repetir con taxi. El modo sin conexión no inicia sin que los archivos se hayan descargado al menos una vez.

## Cartografía y motor

- Fuente: [OpenStreetMap](https://www.openstreetmap.org/copyright). El recorte prioriza Sarmiento, Roca, Mitre/Alem y Avellaneda/Sáenz Peña. Los metadatos exactos de la extracción, la fecha y el hash original están en [tucuman.json](maps/tucuman.json).
- `maps/tucuman.json` es la base de datos vectorial compacta en metros locales; `maps/tucuman-data.js` contiene los mismos datos para abrir por doble clic y para el servicio sin conexión. Se conservan nodos topológicos, nombres, geometrías, clases y sentidos de circulación; `maps/vector-city.js` no depende de Tucumán y puede usar otro juego de datos con el mismo esquema.
- Canvas 2D prerenderizado, índice espacial para calzada/colisión y minimapa reducido. La cartografía, fuente y música no generan solicitudes salientes durante el juego. La superficie jugable es la unión de vías y sus veredas; las manzanas no se atraviesan. Los anchos de circulación se adaptaron a los vehículos arcade.
- Plazas y espacios verdes provienen de la geometría disponible en el extracto. Los edificios genéricos son decorativos y no equivalen a las huellas catastrales. Los edificios emblemáticos, la guía turística, los cortes de calle, la nafta, la comida y la salida a la Ruta 9 están descritos en la [bitácora](docs/BITACORA.md). No es un navegador vial: no modela normativa de giros, subniveles, semáforos ni peatones locales; una avenida puede tener calzadas separadas cuando así figura en OSM.

## Reproducir el recorte

Usar la URL y el polígono del bloque `source` de `maps/tucuman.json`. La API entrega un extracto vivo, por lo que una descarga posterior no tendrá necesariamente el mismo hash. El XML original no forma parte de la distribución.

```bash
python tools/import_osm.py tucuman-wide.osm /tmp/tucuman-base.js \
  --source 'https://api.openstreetmap.org/api/0.6/map?bbox=-65.225,-26.849,-65.190,-26.813' \
  --as-of '2026-12-12T06:34:00Z' \
  --bbox -65.2222 -26.84535 -65.19345 -26.81535 \
  --perimeter '[[-65.21578,-26.81553],[-65.19371,-26.81977],[-65.1998,-26.84519],[-65.222,-26.84092]]'
python tools/derive_blocks.py /tmp/tucuman-base.js maps/tucuman.json
python -c "from pathlib import Path; p=Path('maps/tucuman.json');p.with_name('tucuman-data.js').write_text('window.TUCUMAN_MAP='+p.read_text(encoding='utf-8').strip()+';\n',encoding='utf-8')"
```

Si se trabaja con una descarga posterior, actualizar `--as-of`. En Windows reemplazar `/tmp/tucuman-base.js` por una ruta de trabajo propia. El borde permite un pequeño margen alrededor de las avenidas para preservar ambas calzadas.

## Verificación

- `node --test tests/vector.test.js`: prueba trama de calles, colisiones, cruces, circulación dirigida y destinos de taxi. La suite incluye el recorte real además de un escenario sintético.
- `node tests/browser.mjs`: smoke de teclado, perfil táctil, reapertura offline, inicio del taxi y regreso a la edición clásica. Usa Node 22+ y Chrome/Edge con un perfil temporal local; no necesita credenciales.

Resultados del piloto (12 dic 2026):
- Fuente reproducida y cotejada con el XML de OSM: 114 nombres de calle, 561 tramos, 1.049 nodos, 474 cruces, 346 manzanas derivadas y 20 polígonos de plazas/espacios verdes.
- Chrome en Windows: paseo con teclado, entrada al modo taxi y reapertura sin conexión después de una primera carga. La partida se conservó. La ciudad clásica también arrancó y se pudo conducir.
- Vista táctil emulada en Chrome (390 × 844): el auto avanzó en primera con la palanca táctil. La muestra fue de aproximadamente 61 FPS en esa PC con emulación, no un indicador de rendimiento en teléfono. El juego no hizo solicitudes externas ni registró excepciones durante la prueba.
- Pendiente: recorrido largo y taxi completo en un teléfono físico, y validación desde la URL de Pages cuando se publique.

## Publicación del piloto en Cloudflare Pages

1. Creá un **proyecto separado** de Pages para el piloto, no un subdirectorio ni un reemplazo de la versión estable. Así los datos locales y el servicio offline no comparten origen con el juego publicado.
2. **Direct Upload:** ejecutá `python tools/package_pages.py City-Cruise-84-Tucuman-Pages.zip` y cargá el ZIP. **Integración Git (la que se usa):** proyecto `city-cruise-84-tucuman`, creado con «Continúa en Pages» (no el flujo de Workers), rama de producción `main` de este repo, sin framework ni comando de compilación, salida en la raíz. Cada push a `main` se publica solo. No cambiar el proyecto del sitio clásico.
3. En el nuevo HTTPS, repetí paseo/controles/taxi y reapertura offline. Un ZIP no equivale a una publicación.
4. Si cambia un recurso precacheado, incrementar la versión en `sw.js` para que se actualicen juntos.

[Documentación oficial de Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/).

## Licencias

- Cartografía **© OpenStreetMap contributors** ([atribución](https://www.openstreetmap.org/copyright)); la base cartográfica derivada se distribuye bajo [ODbL 1.0](maps/ODbL-1.0.txt). Mantené la atribución visible y la base derivada accesible bajo la misma licencia si la redistribuís. No se incluyen usuarios/UID del XML bruto.
- La licencia de la base cartográfica es independiente del código y arte. Este piloto **no es una auditoría comercial** de los recursos preexistentes. Revisá aparte sus derechos y procedencia antes de monetizar.
- Fuente Press Start 2P, distribuida localmente bajo [SIL OFL 1.1](maps/OFL-PressStart2P.txt).
- Música heredada del juego: Chaikovski, concierto para piano n.º 1, op. 23, en arreglo chiptune, notas tomadas del MIDI de [flutetunes.com](https://www.flutetunes.com/); vals alternativo original según la documentación del juego.

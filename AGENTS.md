# Estadios 360° · guía para agentes

El repositorio `agustindiazcano/stadium` contiene dos sitios independientes con un motor común. El Mâs Monumental de River usa la raíz histórica y La Bombonera de Boca vive en `apps/bombonera/`. Ambos son visores 3D independientes de los clubes, con interfaz ES/EN, plano, ubicaciones, caminata, vistas panorámicas, exportación GLB y SEO propio.

## Referencia del proyecto

Tomamos como base de la experiencia el [visor 360° del Estadio BBVA de Rayados](https://estadio-bbva-rayados-360.gomflox.chatgpt.site/#123/M/19/2). El ejemplo abre el sector 123, fila M, asiento 19, de noche. Usalo para comparar la selección de ubicaciones, los giros de cámara y los enlaces directos. Los planos, las medidas y la numeración de cada estadio se documentan por separado.

## Estado y comandos

Usá Node.js 24, `npm ci`, Vite 8, TypeScript 6 estricto y Three.js r187 con WebGL 2. La interfaz usa el DOM sin framework. Ejecutá los comandos desde la raíz del repositorio.

| Estadio | Desarrollo | Compilación | Vista previa | Vercel y salida |
|---|---|---|---|---|
| River | `npm run dev`, 5310 | `npm run build` | `npm run preview`, 5311 | `monumental-360`, `dist/` |
| Boca | `npm run dev:boca`, 5320 | `npm run build:boca` | `npm run preview:boca`, 5321 | `la-bombonera-360`, `dist-bombonera/` |

- `npm run check` comprueba los dos proyectos de TypeScript sin emitir archivos. `npm test` ejecuta las pruebas de Node con módulos cargados por Vite.
- Cada proyecto de Vercel usa como raíz la del repositorio. Confirmá el nombre del destino, el comando de compilación y la salida antes de publicar. Un push a GitHub por sí solo no verifica producción.
- `vite.config.mjs` y los dos `tsconfig` tienen que resolver el mismo alias `@ground/*`. En el motor compartido importá los módulos variables mediante ese alias. Reservá los imports relativos para utilidades comunes y dependencias internas de un estadio.
- El HTML y los recursos de River están en `index.html` y `public/`. Los de Boca están en `apps/bombonera/index.html` y `apps/bombonera/public/`. Vite incorpora a Boca las fuentes, cielos y GLB comunes. El contenido de `.vite/` es generado.
- Mantené por separado título, descripción, canonical, Open Graph, Twitter, JSON-LD, favicon, manifest, robots, sitemap y llms.txt. Conservá el selector de idioma y el crédito a @agustinbowie en los dos sitios.
- Blender 5 (`C:\Program Files\Blender Foundation\Blender 5.0`) se usa para las piezas base. Las fuentes van en `modelos/` (`.blend` y script `.py`), y los GLB de ejecución en `public/`. Los estadios se generan en TypeScript.

## Estructura

La tabla describe el motor y los módulos históricos de River. En Boca los archivos homónimos de `apps/bombonera/` implementan la parte específica del club.

| Archivo | Qué hace |
|---|---|
| `src/main.ts` | UI: menús, modal de ubicación, deep links, atajos, captura, compartir |
| `src/viewer.ts` | Renderer, cámara, vistas, postproceso (GTAO, bloom, grade) y bucle de render |
| `src/places.ts`, `src/movement.ts` | Tipos de ubicación, búsqueda por número, altura de cámara y desplazamiento común |
| `src/identity.ts`, `src/cameras.ts` | Identidad del sitio, almacenamiento y posiciones de las cámaras |
| `src/access.ts`, `src/construction.ts` | Escaleras, descansos, barandas, superficies, estructuras instanciadas y cartelería |
| `src/exterior.ts` | Fachada de River, cuatro torres de escaleras y cuatro rampas helicoidales con puentes |
| `apps/bombonera/layout.ts` | Perfiles de las tres bandejas, contorno, arcos y trazado de pasillos |
| `apps/bombonera/architecture.ts`, `boxes.ts`, `exterior.ts` | Tribunas de Boca, preferencial, palcos, torres y frentes de Brandsen y Del Valle Iberlucea |
| `src/bowl.ts` | Geometría de las tribunas, códigos de sector, filas y butacas |
| `src/seats.ts` | Butacas instanciadas con LOD, selección y resaltado |
| `src/stadium.ts` | Bandejas, accesos, anillos, palcos y restaurantes |
| `src/pitch.ts` | Césped procedural, líneas, arcos, redes y matas 3D |
| `src/perimeter.ts` | LED de campo, bancos, túnel y cámaras de TV |
| `src/fixtures.ts` | Anillo LED 360°, pantalla gigante de la Sívori y reflectores |
| `src/environment.ts` | Cielo, luces por horario, niebla y material de fachadas |
| `src/city.ts` | Calles, manzanas, edificios, vías y árboles según el `barrio.json` de cada sitio |
| `modelos/arboles.py` | Tipa, plátano y palmera low-poly con color por vértice → `public/arboles.glb` (`blender -b -P modelos/arboles.py -- public/arboles.glb modelos/arboles.blend`) |
| `scripts/osm-*.mjs` | Descarga de OpenStreetMap (Overpass) y conversión al marco del modelo |
| `src/aircraft.ts` | Avión que pasa en aproximación a Aeroparque |
| `src/signs.ts` | Ciclo de animación compartido por los carteles LED |
| `src/map.ts` | Plano SVG del modal de selección |
| `src/celebration.ts` | Recibimiento (botón o tecla R, con menú por elemento): hinchada, banderas, bandera grande, humo de colores, papelitos, bengalas y fuegos artificiales, sin luces nuevas |

Los enlaces usan `#sector/fila/butaca/luz/vista`. La luz va de 0 a 2. La vista es opcional. Ambos sitios admiten `walk`, `field`, `air`, `exterior`, `free`, `palco`, `banco` y `tunel`. River agrega `banda` y `bodegon`. Boca agrega `prensa` y `torre`. En populares se eligen zona y punto. En los palcos de Boca se eligen palco y asiento.

## Referencias de Boca

- Leé [DATOS.md](apps/bombonera/DATOS.md) antes de modificar sectores, puertas, rangos, coordenadas o alturas. La fuente primaria es el mapa del club. Las categorías de abonos y la guía de AFA lo complementan.
- El visor contiene 50 sectores, 23.256 butacas, 189 puntos de pie y 9 accesibles. El mapa de butacas se reconstruyó. Nunca uses el total del modelo como capacidad oficial. La fila 0 y los huecos en la numeración son válidos.
- +x apunta a la cabecera norte y +z hacia Del Valle Iberlucea. Conservá la forma de tres bandejas y el lateral recto de palcos. Mantené identificadas las estimaciones de bloques, fachadas, escaleras y edificios.
- Para regenerar el barrio usá `--boca` en **ambos** scripts OSM. La salida es `apps/bombonera/public/barrio.json`. Las alturas sin datos y las plantas de relleno se estiman. Conservá la atribución ODbL.

## Referencias de River

- Sectores: plano de RiverID (2023) y plano de entradas actual (argentina4u / futboltour).
  Sívori Baja y Centenario Baja son sectores de pie con nombre propio: nunca "popular".
- Capacidad real: 85.018 (Memoria 2025). El modelo tiene 61.793 butacas: filas reconstruidas.
  85.018 no son todas butacas: Sívori Baja y Centenario Baja son de pie. StadiumDB da una
  proporción objetivo de 79 % sentados y 21 % de pie, o sea unas 67.000 butacas y 18.000 de
  pie. Al modelo le faltan unas 5.000 butacas, no 23.000. Las cifras por tribuna de
  `src/capacity.ts` (c. 2023) no cierran con esa proporción; tomarlas como referencia.
  Los 24.000 de pie que se citan a veces corresponden al plan de 101.000, no a lo actual.
- Pantalla de la Sívori: 25,6 × 14,4 m, instalada en 2024; su desmontaje empezó en julio
  de 2026 por el techado. Viejas cabinas de prensa de la Belgrano Alta: en retiro.
- Palcos sobre San Martín, restaurante Banda (Centenario Media) y Bodegón 1901 (Belgrano):
  la ubicación es real, la distribución interior es aproximada.

- Barrio: OpenStreetMap (ODbL, el crédito está en la ayuda; no quitarlo). Origen en el
  centro de la cancha, +x hacia la Sívori (el río). Regenerar con
  `node scripts/osm-fetch.mjs raw.json` y `node scripts/osm-build.mjs raw.json public/barrio.json`.

## Reglas de render (aprendidas a la fuerza)

- **Calidad en movimiento.** Conservá las preferencias de resolución, sombras y GTAO durante los giros, caminatas y vuelos. El bucle ya no cambia de calidad mientras se arrastra. Para optimizar, evitá dibujar lo que la cámara no puede ver. La capa 1 reserva el detalle exterior para `air`, `exterior` y `free`. Las tribunas ocultan el barrio desde la butaca.
- **Esquinas de River.** Cada peldaño inferior termina en la intersección de su propio radio con el óvalo. Unir extremos de tramos que desaparecen crea triángulos sobre las filas. `scripts/architecture.test.mjs` comprueba el volumen de butaca y cabeza de todos los asientos de ambos estadios.
- **Render a demanda.** Nada de bucles continuos: llamar `invalidate()`. Solo se anima en
  continuo mientras algo visible se mueve (avión en cuadro, vuelo libre, transición de
  carteles). Lo que está fuera de cuadro no pide cuadros.
- **Materiales mate.** Cemento, pintura y césped son Lambert sin brillo. El bloom tiene
  umbral 3,6: medido, una superficie al sol del atardecer llega a ~3,15. Solo las lámparas
  (color 6), las bengalas y los fuegos artificiales del recibimiento deben superarlo. No bajar el umbral.
- **Z-fighting.** A 100 m o más, dos superficies a menos de ~15 cm parpadean. Separar caras
  (paneles frente a gabinetes) y usar `polygonOffset` en calcomanías y sombras de contacto.
  El plano cercano depende de la vista (20 cm en butaca, más grande desde el aire).
- **GTAO.** El material de normales es `DoubleSide` y lo transparente queda fuera de sus
  buffers; si no, aparecen manchas y velos que cambian con el ángulo.
- **Luz ambiente.** No asignes `scene.environment`: three.js lo aplica también a los Lambert como luz difusa sin sombra y pisa el `envMapIntensity` de cada material. Los reflejos van por `envMap` en los materiales PBR (`environment.ts`). Los niveles de sol, cielo y rebote están en `src/lighting.ts` y `scripts/lighting.test.mjs` controla su proporción.
- **Rendimiento.** Probar en móvil (`lite`: sin GTAO y menos matas). No sumar luces
  dinámicas: recompilan shaders. Texturas procedurales en canvas, chicas y con mipmaps.

## Estilo

- Código y comentarios en inglés; textos de la interfaz en español rioplatense.
- Comentarios que expliquen el porqué, no el qué.
- Conservá Barlow Condensed y DM Sans. River usa rojo `#e4002b`. Boca usa azul y oro en `apps/bombonera/theme.css`. Verificá las dos traducciones y el diseño móvil.
- Nada de marcas reales de sponsors ni personas reales; logos del club solo los existentes.

## Verificación

1. Ejecutá `npm run check`, `npm test`, `npm run build` y `npm run build:boca`. El chequeo incluye `tsc --noEmit` para River y el proyecto de Boca.
2. Probá en Chrome con GPU ambas aplicaciones y un tamaño móvil. Revisá las tres luces, la butaca, el campo, la vista aérea y Exterior 360°. SwiftShader tiene artefactos propios. Revisá la consola.
3. En River mirá las esquinas `#101/1/20/0`, `#106/9/18/0` y sus opuestas 112 y 116. En Boca verificá una fila 0, una popular, la preferencial y los palcos. Al girar, el ancho del buffer y el estado del GTAO se mantienen dentro del mismo perfil.
4. Si cambia la arquitectura, probá el GLB desde la vista de butaca. El archivo debe incluir también el exterior y excluir el barrio. Si publicás, verificá las dos URLs, los metadatos y la carga de los recursos propios de cada sitio.

## Git

- Remoto: https://github.com/agustindiazcano/stadium (público).
- **Un commit por feature terminado y verificado**, con push a `main`. No commitear trabajo
  a medias ni roto. Mensajes en español, en imperativo, con una línea de resumen y, si hace
  falta, un cuerpo que explique el porqué.
- No subir `node_modules/`, `dist/`, secretos ni archivos de más de 10 MB.

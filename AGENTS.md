# Mâs Monumental 360° · guía para agentes

Visor 3D en el navegador del Estadio Mâs Monumental (River Plate): elegís sector, fila y
butaca y ves la cancha desde ahí, de día, al atardecer o de noche. Recreación
independiente; no es un producto oficial del club.

## Stack y comandos

- Vite 8, TypeScript 6 (estricto) y Three.js r187 (WebGL2). Sin framework de UI.
- `npm run dev`: servidor en http://127.0.0.1:5310/
- `npm run build`: `tsc --noEmit` y build de producción en `dist/`
- `npx tsc --noEmit`: chequeo de tipos. Tiene que pasar antes de cada commit.
- Blender 5 (`C:\Program Files\Blender Foundation\Blender 5.0`) para los modelos; las fuentes
  van en `modelos/` (`.blend` y el script `.py` que los genera) y el export `.glb` en `public/`.

## Estructura

| Archivo | Qué hace |
|---|---|
| `src/main.ts` | UI: menús, modal de ubicación, deep links, atajos, captura, compartir |
| `src/viewer.ts` | Renderer, cámara, vistas, postproceso (GTAO, bloom, grade) y bucle de render |
| `src/bowl.ts` | Geometría de las tribunas, códigos de sector, filas y butacas |
| `src/seats.ts` | Butacas instanciadas con LOD, selección y resaltado |
| `src/stadium.ts` | Bandejas, accesos, anillos, palcos y restaurantes |
| `src/pitch.ts` | Césped procedural, líneas, arcos, redes y matas 3D |
| `src/perimeter.ts` | LED de campo, bancos, túnel y cámaras de TV |
| `src/fixtures.ts` | Anillo LED 360°, pantalla gigante de la Sívori y reflectores |
| `src/environment.ts` | Cielo, luces por horario, niebla y material de fachadas |
| `src/city.ts` | Barrio real de Núñez desde `public/barrio.json` (calles, manzanas, edificios, río, árboles) |
| `modelos/arboles.py` | Tipa, plátano y palmera low-poly con color por vértice → `public/arboles.glb` (`blender -b -P modelos/arboles.py -- public/arboles.glb modelos/arboles.blend`) |
| `scripts/osm-*.mjs` | Descarga de OpenStreetMap (Overpass) y conversión al marco del modelo |
| `src/aircraft.ts` | Avión que pasa en aproximación a Aeroparque |
| `src/signs.ts` | Ciclo de animación compartido por los carteles LED |
| `src/map.ts` | Plano SVG del modal de selección |

Deep link: `#<sector>/<fila>/<butaca>/<luz 0-2>[/field|/air|/free|/palco|/banda|/bodegon|/banco|/tunel]`.

## Datos de referencia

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

- **Render a demanda.** Nada de bucles continuos: llamar `invalidate()`. Solo se anima en
  continuo mientras algo visible se mueve (avión en cuadro, vuelo libre, transición de
  carteles). Lo que está fuera de cuadro no pide cuadros.
- **Materiales mate.** Cemento, pintura y césped son Lambert sin brillo. El bloom tiene
  umbral 3,6: medido, una superficie al sol del atardecer llega a ~3,15. Solo las lámparas
  (color 6) deben superarlo. No bajar el umbral.
- **Z-fighting.** A 100 m o más, dos superficies a menos de ~15 cm parpadean. Separar caras
  (paneles frente a gabinetes) y usar `polygonOffset` en calcomanías y sombras de contacto.
  El plano cercano depende de la vista (20 cm en butaca, más grande desde el aire).
- **GTAO.** El material de normales es `DoubleSide` y lo transparente queda fuera de sus
  buffers; si no, aparecen manchas y velos que cambian con el ángulo.
- **Rendimiento.** Probar en móvil (`lite`: sin GTAO y menos matas). No sumar luces
  dinámicas: recompilan shaders. Texturas procedurales en canvas, chicas y con mipmaps.

## Estilo

- Código y comentarios en inglés; textos de la interfaz en español rioplatense.
- Comentarios que expliquen el porqué, no el qué.
- UI con la identidad de River (rojo `#e4002b`, Barlow Condensed): nada de estética genérica.
- Nada de marcas reales de sponsors ni personas reales; logos del club solo los existentes.

## Verificación

1. `npx tsc --noEmit` sin errores.
2. Mirarlo en un navegador real con GPU (Chrome): día, atardecer y noche; vistas de butaca,
   cancha y aérea. El render por software (SwiftShader) es lento (~15 s por cuadro) y tiene
   artefactos propios: no sirve para juzgar el look.
3. Consola sin errores.

## Git

- Remoto: https://github.com/agustindiazcano/stadium (público).
- **Un commit por feature terminado y verificado**, con push a `main`. No commitear trabajo
  a medias ni roto. Mensajes en español, en imperativo, con una línea de resumen y, si hace
  falta, un cuerpo que explique el porqué.
- No subir `node_modules/`, `dist/`, secretos ni archivos de más de 10 MB.

# La Bombonera y el Mâs Monumental en 3D

Dos visores 360° independientes en un mismo repositorio. Elegí tu sector, fila y butaca para mirar la cancha desde una ubicación aproximada. También podés caminar, recorrer el exterior, cambiar la luz y descargar el estadio para Blender.

| Visor | Desarrollo local | Proyecto Vercel | Compilación | Salida |
|---|---|---|---|---|
| Mâs Monumental · River Plate | [5310](http://127.0.0.1:5310/) | `monumental-360` | `npm run build` | `dist/` |
| La Bombonera · Boca Juniors | [5320](http://127.0.0.1:5320/) | `la-bombonera-360` | `npm run build:boca` | `dist-bombonera/` |

## Estado del proyecto

**Monumental.** El visor incluye las cuatro tribunas de Núñez, los palcos de San Martín, el restaurante Banda, el Bodegón 1901 y la pantalla de la Sívori. La fachada tiene escaleras de doble tramo, rampas helicoidales, descansos y puentes. Las esquinas de la Baja Inferior se recortan contra el óvalo para evitar que el hormigón atraviese las butacas.

**Bombonera.** El estadio de La Boca tiene tres bandejas, las cabeceras norte y sur, la platea preferencial, los palcos sobre Del Valle Iberlucea, las torres y la entrada de Brandsen. Incluye un plano independiente con referencias de puertas y un barrio generado a partir de OpenStreetMap. Consultá [fuentes, rangos publicados y supuestos](apps/bombonera/DATOS.md).

| Modelo | Sectores | Butacas | Puntos de pie | Puntos accesibles |
|---|---:|---:|---:|---:|
| Monumental | 81 | 61.793 | 42 | 13 |
| Bombonera | 50 | 23.256 | 189 | 9 |

Estos números cuentan elementos del modelo. Las filas, las distancias, las visuales y las fachadas son reconstrucciones. Para ubicarte el día del partido, comprobá la entrada y el operativo del club. En particular, los puntos de pie representan zonas y el total de butacas del modelo no mide el aforo.

## Cómo usar los visores

- Abrí **Elegir ubicación** o tocá una butaca. En una popular de Boca, Sívori Baja o Centenario Baja elegís un punto de observación.
- Arrastrá para mirar alrededor. Usá la rueda o el gesto de pinza para hacer zoom. El minimapa indica posición y orientación.
- En **Vistas → Exterior 360°**, arrastrá a los costados para rodear el estadio y en vertical para cambiar de altura. **Vista libre** permite alejarte y explorar el barrio.
- Cambiá entre día, atardecer y noche. El visor conserva la resolución y las sombras elegidas en **Gráficos** durante el movimiento. En dispositivos táctiles se inicia con un perfil más liviano.
- **Modelo 3D** genera el archivo GLB en el navegador. Importalo en Blender como glTF 2.0. Incluye la cancha y la arquitectura en metros. El entorno urbano y los efectos interactivos quedan fuera del archivo.
- Podés alternar entre español e inglés, guardar una captura PNG y compartir la ubicación con un enlace.

El formato de los enlaces es `#sector/fila/butaca/luz/vista`. La luz vale `0` de día, `1` al atardecer y `2` de noche. La vista se omite para la butaca. Ejemplos locales para [una esquina del Monumental](http://127.0.0.1:5310/#101/1/20/0), [el exterior de la Bombonera](http://127.0.0.1:5320/#J/16/24/0/exterior) y [la popular norte de noche](http://127.0.0.1:5320/#NM/2/6/2).

## Desarrollo

Usá Node.js 24, npm y un navegador con WebGL 2. Desde la raíz, ejecutá `npm ci`. Para ver ambos estadios a la vez, abrí dos terminales y corré un servidor en cada una.

```bash
npm run dev
npm run dev:boca
```

Los dos sitios comparten TypeScript, Three.js y Vite. `vite.config.mjs` resuelve `@ground/*` contra `src/` para River o `apps/bombonera/` para Boca. Cada compilación usa su propio HTML, mapa, cámaras, colores, barrio, escudo y metadatos. Los cielos, las fuentes y los modelos base de butacas y árboles se comparten.

## Pruebas y publicación

```bash
npm run check
npm test
npm run build
npm run build:boca
```

El chequeo de tipos cubre las dos aplicaciones. Las pruebas de geometría cruzan la arquitectura con el volumen de las butacas y el espacio para la cabeza de un espectador sentado. Verificá además el aspecto y los controles en Chrome con GPU. Para probar los paquetes compilados, usá `npm run preview` en 5311 y `npm run preview:boca` en 5321.

Los dos proyectos de Vercel usan la misma raíz y la rama `main`, con las órdenes y directorios de salida de la tabla. No hace falta un segundo repositorio. Al cambiar un dominio revisá el enlace canónico, Open Graph, JSON-LD, `robots.txt`, `sitemap.xml` y `llms.txt` de ese sitio.

## Licencias y créditos

El código y los modelos originales se ofrecen bajo [licencia MIT](LICENSE). Los archivos y generadores para Blender 5 de las butacas y los árboles están en [modelos](modelos/). Los estadios completos se construyen por código.

- Recreaciones independientes sin afiliación oficial con River Plate ni Boca Juniors. Los escudos y las marcas pertenecen a sus respectivos titulares.
- Datos geográficos © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), bajo ODbL. Se estiman edificios y alturas donde faltan datos.
- Cielos de Greg Zaal y Jarod Guest en [Poly Haven](https://polyhaven.com/), CC0.
- Barlow Condensed y DM Sans, SIL Open Font License. Ver [public/fonts](public/fonts/).
- Proyecto de [Agustín Díaz Cano](https://github.com/agustindiazcano) · [@agustinbowie](https://x.com/agustinbowie).

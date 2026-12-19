# Monumental 3D · Cancha de River Plate en 360° y Blender

Visor 3D interactivo en el navegador del **Estadio Mâs Monumental** (cancha de **River Plate**, Núñez, Buenos Aires) y modelo 3D gratuito listo para **Blender** (`.blend` y exportación directa en `.glb`).

## Qué incluye

- **Visita virtual 360° de la cancha de River**: elegí tribuna (San Martín, Belgrano, Sívori, Centenario), bandeja, sector, fila y butaca para ver la cancha desde tu ubicación aproximada.
- **Descarga del modelo 3D en GLB para Blender**: exportá el estadio completo en metros (`.glb`, glTF binario) desde el visor con un clic, listo para importar en **Blender**, Three.js, Unity o Unreal Engine.
- **Fuentes de Blender incluidas**: modelos y scripts generadores de Blender 5 en `modelos/` (`butacas.blend`, `butacas.py`, `arboles.blend`, `arboles.py`).
- **Iluminación en tiempo real**: día, atardecer y noche con reflectores y carteles LED.
- **Caminata en primera persona y minimapa en vivo**: recorré las tribunas, el campo de juego, los palcos, el banco de suplentes, el túnel, Restaurante Banda y Bodegón 1901.
- **Barrio de Núñez en 3D**: calles, manzanas, edificios, árboles y costa del Río de la Plata generados a partir de OpenStreetMap.

## Cómo correrlo en local

```bash
npm install
npm run dev
```

Build de producción:

```bash
npm run build
```

## Licencia de uso libre

El código fuente y los modelos 3D originales de este proyecto se distribuyen bajo la **Licencia MIT** ([LICENSE](./LICENSE)): uso libre y gratuito para todos, tanto personal, educativo como comercial.

### Créditos y licencias de terceros

- **Estadio y escudo**: recreación independiente sin afiliación oficial con el Club Atlético River Plate.
- **Cielos HDRI**: Greg Zaal y Jarod Guest en [Poly Haven](https://polyhaven.com/) (CC0).
- **Datos geográficos del barrio de Núñez**: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) (licencia ODbL).
- **Tipografías**: Barlow Condensed y DM Sans (SIL Open Font License, ver `public/fonts/`).

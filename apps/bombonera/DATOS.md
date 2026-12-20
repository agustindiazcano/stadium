# La Bombonera 3D · Fuentes y alcance

La escena representa la configuración de tres bandejas del Estadio Alberto J. Armando en La Boca. Es una recreación independiente. Consultá tu entrada y las instrucciones del partido para confirmar la ubicación y el ingreso.

## Qué se puede verificar

| Fuente | Uso en el modelo |
|---|---|
| [Estadio y mapa de accesos de Boca](https://www.bocajuniors.com.ar/la-bombonera) y [plano de AFA](https://www.afa.com.ar/upload/demo/accesos-socios-boca-juniors-1_b8ea0.pdf) | Nombres, códigos y posición relativa de las tribunas, plateas y palcos. El plano interactivo simplifica el contorno. |
| [Valores y categorías de abonos del club](https://www.bocajuniors.com.ar/socios-valores-abonos) | Rangos de algunas filas y números. La L central incluye filas 1 a 22. La M incluye 0 a 7. Se conserva la fila 0. |
| [Guía de accesos de AFA, página 2](https://www.afa.com.ar/upload/Comite/Mapa%20Accesos%20Boca%20V03.pdf) | Referencia para puertas por sector. Pueden cambiar según el operativo. La posición de cada portón en 3D es aproximada. |
| [Obras del club](https://www.bocajuniors.com.ar/obras) | Referencia visual para la fachada, el ingreso de Brandsen y las circulaciones. Se excluyen ampliaciones proyectadas. |
| [Cancha](https://www.openstreetmap.org/way/105653198), [tribunas](https://www.openstreetmap.org/way/369948707), [palcos](https://www.openstreetmap.org/way/503647155) y [perímetro](https://www.openstreetmap.org/way/248598885) de OpenStreetMap | Ejes y contorno horizontal. Calles, vías y plantas de edificios provienen de los datos del barrio. |

## Qué se reconstruyó

El modelo tiene **50 sectores, 23.256 butacas, 189 puntos de pie y 9 puntos accesibles**. Estos recuentos describen la escena. Una posición en una popular representa una zona, sin asignar una entrada individual. El total de posiciones del visor no equivale al aforo habilitado.

- Las categorías de Preferencial publican rangos de 1 a 95 en las filas 0 a 5 y de 1 a 69 en la fila 6. El modelo los aplica por lado. El reparto entre los bloques norte y sur, las distancias y el punto de inicio de la numeración son aproximados.
- Los palcos abiertos usan 1 a 22 en el primer piso y 1 a 24 en el segundo y el tercero. Se reconstruyen por lado. El reparto de butacas de cada palco, el área VIP, las torres y las cabinas de prensa son ilustrativos.
- La numeración par e impar de la L desde el centro, los extremos, la distribución de LV y LD y los pasillos son supuestos geométricos. El sector K se representa con 500 asientos como [referencia de abril de 2026](https://www.infobae.com/deportes/2026/04/09/el-estudio-que-realizo-boca-para-mejorar-la-visibilidad-en-la-bombonera-y-la-comparacion-con-los-estadios-del-real-madrid-y-bayern-munich/).
- No se dispone de un relevamiento público tridimensional de cada asiento. Alturas, escalones, pendientes, barandas y visuales se estiman. Una butaca seleccionable no garantiza la visibilidad exacta del evento.
- El campo mide 105 × 68 m en la escena. El eje +x apunta a la cabecera norte y +z a Del Valle Iberlucea. El lado curvo se interpola entre perfiles del contorno. Las alturas faltantes y los lotes de relleno del barrio se generan de manera determinista.

## Cómo mantener los datos

`layout.ts` define los perfiles y pasillos. `bowl.ts` genera las posiciones. `map.ts` y `minimap.ts` ubican los sectores. `capacity.ts` contiene la referencia de accesos. Al cambiar una fila o un código, comprobá también sus enlaces en `public/llms.txt`, las pruebas y el selector en los dos idiomas.

Para regenerar el barrio desde la raíz del repositorio, usá un archivo temporal fuera del proyecto. Revisá el diff antes de reemplazar datos publicados.

```bash
node scripts/osm-fetch.mjs ../boca-osm.json --boca
node scripts/osm-build.mjs ../boca-osm.json apps/bombonera/public/barrio.json --boca
```

Datos geográficos © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), bajo ODbL. La licencia MIT del código propio no modifica esas condiciones ni los derechos de los titulares sobre sus escudos y marcas.

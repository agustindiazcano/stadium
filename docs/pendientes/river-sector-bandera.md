# La bandera de San Martín Baja

**Implementado y revisado en el visor.** Seguimiento del [PR #10](https://github.com/agustindiazcano/stadium/pull/10).

## Cómo se ubicó la toma

El [informe del club sobre el Monumental](https://www.riverplate.com/news/estadio-monumental/20230211-el-mas-monumental-listo-para-un-dia-historico) ubica las letras de RIVER PLATE en San Martín Baja. Las [fotos de la tribuna](https://lapaginamillonaria.com/riverplate/Fotos-exclusivas-asi-luce-el-Estadio-Monumental-a-48-horas-del-regreso-20230210-0012.html) y la [vista de frente](https://eleconomista.com.ar/deportes/las-obras-monumental-asi-esta-estadio-river-pocos-dias-recibir-argentinos-juniors-n59575) permiten seguir las franjas hasta los pasillos de los dos mosaicos.

En la foto de referencia se ve la cabecera de pie en primer plano, PLATE del lado más cercano y RIVER más lejos. La perspectiva se aproxima desde **Centenario Media**, mirando por la curva hacia San Martín y la Sívori. La ubicación elegida en el modelo es [308.1, fila 12, butaca 7](https://monumental-360.vercel.app/#308.1/12/7/0). La foto original se mantiene privada. La butaca de origen, la pendiente y las medidas de la estructura son estimaciones.

## Comparación

Las capturas de la izquierda corresponden a `e930e34`. Las de la derecha muestran la remodelación con la misma iluminación de día.

| Antes | Después |
| --- | --- |
| ![Curva y bandera desde Centenario antes de la obra](river-sector-bandera/centenario-antes.jpg) | ![Curva, valla, bandera y nervios desde Centenario](river-sector-bandera/centenario-despues.jpg) |
| ![San Martín de frente antes de la obra](river-sector-bandera/frente-antes.jpg) | ![Mosaicos y bandera desde la Belgrano](river-sector-bandera/frente-despues.jpg) |
| ![Antiguos apoyos sobre el sector 203](river-sector-bandera/baja-antes.jpg) | ![Columnas, vigas y escalera sobre el sector 203](river-sector-bandera/baja-despues.jpg) |

- Para la comparación vertical se usó la misma cámara en ambas versiones, con posición `(-97.011, 21.549, 31.627)` en metros, giro horizontal de 1,234 radianes, inclinación vertical de −0,100 y rotación de 0,275 sobre el eje óptico. La elevación y el giro del teléfono se aplicaron solo a la captura. El visor conserva la altura normal al sentarse y al caminar.
- La vista frontal se tomó desde [214, fila 9, butaca 18](https://monumental-360.vercel.app/#214/9/18/0). El detalle de las vigas se tomó desde [203, fila 5, butaca 12](https://monumental-360.vercel.app/#203/5/12/0), girando hacia el corredor posterior.

## Qué cambió en el modelo

- Los sectores 201 a 206 conservan las 15 filas reconstruidas, las 3.666 butacas y su numeración. Los escalones y los asientos siguen el mismo arco. La pendiente aumenta hacia atrás hasta llegar al descanso existente.
- En 203 y 204 las filas 6 y 7 son blancas, la 8 y la 9 rojas y la 10 y la 11 blancas. Las franjas dejan márgenes de butacas grises. RIVER ocupa el sector 202 y PLATE el 205.
- Los tabiques acompañan la pendiente y separan las escaleras de los mosaicos. La valla vidriada marca la transición a las cabeceras. El recorrido a pie respeta los límites físicos y la altura de cada fila.
- El corredor detrás de la Baja tiene aberturas y dos escalones de descenso. Bajo la Alta se modelaron columnas, vigas de altura variable, nervios y una pantalla suspendida con sus canalizaciones en la esquina de Centenario.

Las [pruebas de la bandera](../../scripts/river-bandera.test.mjs) controlan las franjas, los mosaicos, la separación de las butacas, el ancho de los pasillos y el desplazamiento a ambos lados de las divisiones. Las [pruebas de arquitectura](../../scripts/architecture.test.mjs) comprueban el espacio de cada butaca y de la cabeza de quien se sienta.

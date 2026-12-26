# Pendiente: remodelar la zona de la bandera del Monumental

**Estado:** pendiente de implementación.  
**Referencia:** fotografía real aportada por Agustín el 26 de diciembre de 2026, tomada desde una platea del estadio. La captura original se conserva como referencia privada; este documento registra sus observaciones sin publicar la interfaz de la aplicación desde la que se compartió.

## Qué hay que reproducir

- [ ] Identificar el sector y la bandeja exactos desde la posición de cámara de la foto. La bandera de butacas rojas y blancas y los mosaicos blancos sobre butacas oscuras son referencias para ubicarla.
- [ ] Reconstruir la curvatura y continuidad de las filas de butacas alrededor de la esquina: número de filas visibles, separación, pendiente, ancho y distribución por bloques. Respetar los pasillos radiales y los cortes de hormigón entre bloques.
- [ ] Ajustar el patrón de la bandera roja y blanca en relación con las filas y los pasillos vecinos. Mantener los mosaicos contiguos y comprobar dónde termina cada franja.
- [ ] Remodelar la estructura del nivel superior: columnas y apoyos de hormigón entre los huecos del corredor posterior, vigas visibles bajo la bandeja y nervios repetidos del techo. La foto también muestra una pantalla rectangular oscura suspendida, canalizaciones y una baranda/valla en primer plano. Verificar su ubicación y escala antes de añadir detalles.
- [ ] Corregir los desniveles, las divisiones y la transición a las filas curvadas para que la vista desde una butaca se parezca a la referencia real.

La foto es oblicua y está parcialmente recortada; no permite confirmar números exactos de columnas, filas, butacas ni dimensiones. No inventar esos valores ni identificar el sector como definitivo sin contrastarlo con otras vistas/planos.

## Puntos de partida en el código

- [`src/bowl.ts`](../../src/bowl.ts): `buildBowl`, perfiles y distribución de sectores, filas y butacas; `fabric` define las franjas y mosaicos (incluida la bandera de San Martín; sectores 202–205 como referencia para identificar la zona).
- [`src/stadium.ts`](../../src/stadium.ts): `addCurvedRows`, `addStraightRows`, `addRings`, columnas/vigas bajo la Alta y transiciones entre bandejas. Revisar también los pasillos, accesos y barandas donde corresponda.
- El cambio debe afectar únicamente el Monumental, no la Bombonera ni las zonas que no estén relacionadas con esta referencia.

## Criterios de aceptación para la futura implementación

1. Comparar capturas desde una posición equivalente a la foto, antes y después, mostrando filas, bandera, columnas y vigas.
2. Validar en el visor que las filas, la numeración, la selección de butaca, los pasillos y la altura de cámara se mantienen coherentes; que no haya hormigón o estructura atravesando asientos o cabezas.
3. Ejecutar `npm run check`, `npm test`, `npm run build` y `npm run build:boca`; revisar además `scripts/architecture.test.mjs` y las pruebas de geometría de River relevantes. Comprobar la vista móvil y evitar regresiones de rendimiento.
4. Cerrar este pendiente únicamente cuando se haya implementado y verificado visualmente la remodelación.

Este documento no modifica la geometría ni constituye una corrección ya terminada.

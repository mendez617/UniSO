# Bugs — apuntes
- B1 S2 Marcas de alineación visibles — FIXED 2026-12-20 (parser repetido).
- B2 S3 Cuadritos duplicados/tareas texto — FIXED 2026-12-20 (checkbox real).
- B3 S3 Ribbon cortado con scroll horizontal — FIXED 2026-12-20 (dos filas wrap).
Sin S1/S2 abiertos conocidos en esta pantalla.

## Diff FreeNotes capturas
- QA detectó hoja colapsada por ancho con zoom en contenedor max-content;
  corregido con ancho disponible por viewport y re-verificado 900px/294px.
- Arrastrar objeto exigía primer toque de selección; corregido: arrastra
  desde el primer toque en escritorio y móvil.

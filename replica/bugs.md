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

## Orden/jerarquía 2026-12-20 (auditoría Luis)
- B4 S2 Pestañas Estudio/Planificador/PDF/IA en columna gigante: colisión
  de clase `.np-bar` editor (columna) vs estudio (fila). FIXED: clase
  propia `.np-estbar`, una fila compacta.
- B5 S2 Menú ··· no abría: panel absoluto recortado por overflow-x de la
  píldora. FIXED: botón + panel fijo calculado, cierra con clic fuera/Esc.
- Paneles apilados antes de la hoja: formato solo con Texto, propiedades
  solo con su herramienta, páginas/miniaturas discretas abajo.

# Test plan — apuntes (replica-test)
- F01-H1 Escribir directo sin marcas visibles.
- F01-E1 Alineación justificada repetida por párrafo: sin [align], texto justificado.
- F02-E1 Tareas ☐☐ duplicadas: una sola casilla; marcar/desmarcar con clic y teclado.
- F02-E2 XSS: <script> y enlace javascript: quedan como texto seguro.
- F03-H1 Ribbon escritorio/móvil: dos filas, sin corte ni scroll horizontal.
- F03-E1 Hoja/papel/color/letra/zoom siguen ajustables; datos schema 6 intactos.

## Diff FreeNotes capturas
- Chromium 1440/390 con semilla Cornell: píldora, riel, objetos, tinta,
  sin marcas, sin desborde horizontal.
- Interacción: arrastrar imagen, dibujar trazo, zoom 125% y volver a 100%.
- Parser/XSS existente y suites v22 14/15, v26 9/10 (fallos preexistentes).

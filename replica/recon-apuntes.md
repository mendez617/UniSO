# Recon — apuntes estilo Word + FreeNotes (método replica-skill, clean-room)
Fuentes: videos de Luis (FreeNotes en tablet/Mac; replica-skill de Jakeschincariol, MIT).
Se reconstruye la experiencia/funciones, nunca código, assets, logo ni textos propietarios.

## Pantalla única: editor de apunte
- Hoja grande centrada tipo papel (Word), fondo de escritorio, sombra, márgenes amplios.
- Ribbon/barra flotante arriba (Word) + herramientas laterales de papel (FreeNotes).
- Organización fuera de la vista: menú ···.

## Flujos
- F01 Escribir directo sobre la hoja viendo el formato aplicado (sin marcas).
- F02 Seleccionar texto -> negrita/cursiva/subrayado/tachado/resaltado/color/listas/alineación.
- F03 Cambiar papel (blanco/líneas/cuadrícula/puntos), color de hoja, tamaño, zoom, letra.
- F04 Insertar imagen, dibujo a mano, pegatinas (emoji propios), separador, enlace, código, nota, repaso.
- F05 Guardado automático; exportar MD/imprimir desde ···.

## Datos
- Se conserva body + blocks (schema 6). El formato se serializa a marcas seguras conocidas.
- Preferencias de hoja por apunte en localStorage, fuera de respaldos.

## No se clona / límites
- Sin audio ni navegador dividido (decisión previa), sin assets/plantillas propietarias,
  sin reconocimiento de escritura a mano; el dibujo se guarda como imagen.


## Diff 2026-12-20 — fallos de captura de Luis (replica-test/diff)
- BUG S2: marcas [align=justify]/[/align] visibles cuando la alineación venía
  repetida por párrafo. Causa: el parser solo aceptaba alineación envolviendo
  todo el texto. Fix: parser de bloques de alineación repetidos + limpieza de
  marcas sueltas; alineación aplicada como text-align real.
- BUG S3: cuadritos ☐☐ duplicados y tareas como texto. Fix: checkbox real
  clicable/teclado, duplicados normalizados a una tarea, serialización ☐/☑.
- BUG S3: ribbon en una fila con scroll horizontal cortado. Fix: dos filas
  cómodas (formato / hoja) con wrap, sin desborde en escritorio ni móvil.
- QA: prueba de parser/XSS con el caso de la captura; sintaxis JS; build dist;
  v22 14/15 y v26 9/10 (fallos preexistentes por respaldos borrados).

## Diff 2026-12-20 — capturas FreeNotes de Luis (celular + Mac)
Fuentes: capturas App Store FreeNotes (anotar PDF, notas bonitas, lienzo
infinito/zoom, modo oscuro) y descripción Mac. Clean-room: experiencia y
funciones, sin código/assets/logo/textos propietarios.
- Barra superior flotante tipo píldora: volver, deshacer/rehacer, añadir
  texto, zoom por porcentajes (50–200%), guardado, contador, fijar, ···.
- Riel vertical lateral (izquierda en Mac, derecha en celular): texto,
  lápiz, resaltado, borrador, imagen, pegatinas, formas, ajustes de hoja,
  modo oscuro de hoja.
- Imágenes insertadas donde está el cursor, flotantes, movibles y
  redimensionables (dedo/lápiz/mouse y teclado); pegatinas y formas igual.
- Tinta vectorial sobre la hoja con dedo/lápiz/mouse: lápiz, resaltador
  translúcido, borrador por trazo, deshacer trazo, borrar tinta.
- Papel: blanco, líneas, cuadrícula, puntos y Cornell; color de hoja con
  modo oscuro real de hoja.
- Datos schema 6: bloques existentes + campos opcionales layout/obj/ink,
  saneados al importar (posiciones/tamaños/colores/trazos recortados).
- QA Chromium real 1440 y 390: píldora+riel, 3 objetos, tinta, sin marcas
  [align], sin desborde; arrastre de objeto, trazo nuevo y zoom 125%
  verificados en ambos tamaños.
- Límites: sin anotación PDF completa, sin audio, sin OCR/reconocimiento,
  sin sincronización nueva, pegatinas emoji propias, zoom 50–200% (no
  lienzo infinito 10–1000%).

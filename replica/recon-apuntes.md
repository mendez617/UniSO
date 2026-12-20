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

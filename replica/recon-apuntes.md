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

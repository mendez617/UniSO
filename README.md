# UniSO v27 Beta — Fase A de estabilización

Código fuente separado y conectado de UniSO. La fuente de verdad es
`index.html` + `css/` (9 archivos) + `js/` (15 archivos), en el orden de
`orden.json`. No hay `dist/` permanente duplicado. La marquita BETA
transparente va en el encabezado, junto al nombre, sin bloquear toques.

## Qué contiene esta versión
- Esquema 6 y compatibilidad JSON anteriores.
- Apuntes Pro, idiomas y PWA ya existentes (sin cambios de esas áreas en Fase A).
- Copia portátil autónoma: incrusta CSS, JS y estado sin secretos; no depende
  de `css/`, `js/`, manifiesto, iconos ni service worker.
- Exportar sincronización ya no finge sincronización: queda
  “exportado, pendiente de colocar/verificar” y no avanza revisión/hash base.
- Arranque seguro: espera IndexedDB antes de mostrar la app editable y
  recupera la copia válida más reciente entre local, portátil e IndexedDB.
- Deshacer programa la escritura al archivo vinculado con el mismo debounce.

## Fase A.1 (correcciones de auditoría)
- Un estado vacío nunca pisa candidatos válidos con datos, aunque sea más nuevo.
- Sincronización y guardado vinculado esperan a que termine el arranque seguro.
- La copia portátil limpia el clon (sin diálogos abiertos, mensajes, toasts
  ni estado visual de sincronización). Flujo exacto para generarla: abrir
  UniSO desde Live Server en VS Code (o desde el archivo único) y tocar
  «Guardar copia portátil»; desde `file://` multifile el navegador puede
  bloquear leer CSS/JS y la app lo dice sin descargar un archivo roto.
- Importar en recuperación verifica la huella del sobre de sincronización.
- El service worker ya no enmascara faltantes esenciales (PWA completa: Fase B).

## Construir archivo único temporal
```
node construir.mjs --out /tmp/UniSO-v27-beta.html
```
Reporta versión, esquema, bytes y sha256 actuales. Ese archivo es un
artefacto temporal de prueba/entrega, no una segunda fuente de verdad.

## Pruebas
```
node pruebas/fase-a.test.mjs
```
Las pruebas viven fuera del artefacto final.

## Pendiente para fases posteriores (no hecho en Fase A)
- Arreglo completo de PWA/service worker.
- Migración de PDFs/imágenes a Blob.
- Carga diferida o rediseño de idiomas.
- Rediseño visual, iconos o accesibilidad general.
- Nuevas funciones de Apuntes, IA, calendario o estudio.
- App nativa/Electron/Tauri.

## Reglas
- Datos y esquema 6 no se tocan sin aprobación.
- Samsung congelado: nada se copia ahí.
- `dist/`, `respaldo/` y JSON de datos/sincronización no se suben a GitHub.

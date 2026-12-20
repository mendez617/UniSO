# UniSO — proyecto ordenado

Este es el código fuente de UniSO separado en bloques para abrirlo en
Visual Studio Code. **No cambia nada de la app**: al construir se genera
el mismo archivo único de siempre, byte a byte igual a la v26.

## Carpetas
- `index.html` — esqueleto conectado: carga los 6 CSS y 11 JS con link/script, en orden. Ábrelo directo en el navegador y funciona.
- `css/` — apariencia. Para cambiar un color, edita las variables
  `--bg`, `--surface`, etc. al inicio de `css/01-base-y-componentes.css`.
- `js/` — cerebro, en orden de carga (01 a 11). No renombres ni
  reordenes los archivos: las funciones dependen de ese orden.
- `dist/TecNm Luis.html` — archivo final generado, el que se copia a
  Escritorio y abre UniSO.app.
- `respaldo/` — copia intacta de la v26 antes de este orden.
- `orden.json` — orden exacto de concatenación y huella de la v26.

## Construir
```
node construir.mjs
```
Genera `dist/TecNm Luis.html` incrustando esos mismos bloques y dice si sigue idéntico a la v26 o si hubo ediciones. En VS Code también: Terminal → Ejecutar tarea de compilación (⌘⇧B). Después de editar cualquier bloque, construye y prueba
abriendo el archivo generado antes de copiarlo a Escritorio.

## Git
Este proyecto usa Git para cuidar el historial del código. Git **no guarda
solo cada cambio**: hay que hacer commit cuando un cambio quede probado.
En VS Code: panel Control de código fuente → escribir mensaje → Confirmar.
Cuando exista el repositorio remoto en GitHub, Sincronizar cambios sube los
commits. `dist/`, `respaldo/` y los JSON de datos/sincronización están en
`.gitignore` para no subir copias completas ni datos personales.

## Reglas
- Datos y esquema 6 no se tocan en esta fase.
- Tus datos viven en Safari; este proyecto es solo el código.
- Samsung congelado: nada se copia ahí.

## PWA instalable
`manifest.webmanifest` + `sw.js` + `icons/` hacen UniSO instalable como
app (icono, pantalla completa, abre sin conexión). Requisitos reales:
- Debe servirse por **HTTPS público** (o localhost). En Live Server por
  red local (192.168.x.x) el navegador no permite instalar ni registrar
  el service worker; por eso el registro solo se activa en HTTPS y el
  flujo de pruebas en VS Code queda igual que siempre.
- Al publicarla (ej. GitHub Pages), en Android/Chrome aparece el botón
  **Instalar app** en el cajón ☰; en iPhone/iPad se instala desde
  Safari → Compartir → Añadir a pantalla de inicio.
- El service worker guarda solo el código (app shell); los datos de cada
  usuario siguen en su navegador y no se suben a ningún lado.

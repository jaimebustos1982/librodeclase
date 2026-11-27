# Libro de clase · USCO

App web instalable (PWA) para llevar notas, asistencia y estadísticas de los cursos de un docente de la Universidad Surcolombiana. Los datos se guardan en Google Sheets y la app lee Google Classroom, igual que BMEUsco: con un script de Google Apps Script y sin proyecto de Google Cloud.

**App:** https://jaimebustos1982.github.io/librodeclase/

## Qué hace

- **Personalización:** al abrirla por primera vez, el docente escribe su nombre, facultad, programa y correo (opcional). Esos datos aparecen en el membrete con el escudo de la USCO, en las hojas de Google Sheets y en los Excel exportados.
- **Cursos y estudiantes:** maneja varios cursos y grupos. Cada estudiante tiene una sola ficha aunque vea varios cursos con el mismo docente.
- **Notas:** se organizan por cortes con porcentajes configurables (por defecto 30/30/40), y cada actividad tiene un peso dentro de su corte. La app calcula el acumulado, la nota actual y la nota que necesita el estudiante para aprobar.
- **Asistencia:** tiene una vista de "pasar lista" para el celular y alerta cuando un estudiante se acerca al límite de fallas.
- **Estadísticas:** por curso, más una alerta general de estudiantes en riesgo.
- **Classroom (solo lectura):** trae clases, lista de estudiantes, tareas con puntaje y calificaciones (devueltas o en borrador), y convierte los puntos a la escala de 0 a 5.
- **Archivos:** importa listas desde Excel o CSV, exporta a Excel y genera un respaldo completo en JSON.
- **Sin conexión:** funciona sin internet y sincroniza cuando vuelve la conexión.

## Dónde quedan los datos

- **En el dispositivo** (almacenamiento local del navegador), para poder trabajar sin conexión.
- **En la hoja de Google Sheets del docente**, por medio de su script:
  - La pestaña oculta `_estado` guarda el respaldo completo. No hay que editarla.
  - Pestañas legibles con membrete, que la app actualiza: `Notas · <curso>`, `Asistencia · <curso>` y `Estudiantes`. Sirven para consultar o imprimir; lo que se escriba en ellas se sobrescribe en la siguiente sincronización.
- **Nunca en este repositorio.** La clave docente tampoco está en el código; cada dispositivo la guarda localmente.

Si se edita en dos dispositivos sin sincronizar, la app pregunta qué versión conservar.

## Conectar con Google Sheets

Se hace una vez y tarda unos 10 minutos.

1. Con tu cuenta institucional, crea una hoja de cálculo nueva en Google Drive, por ejemplo `Libro de clase 2026-2`.
2. En la hoja, abre **Extensiones → Apps Script**.
3. Borra el contenido de `Código.gs` y pega el de [`apps-script/Code.gs`](apps-script/Code.gs). En la línea `CLAVE_DOCENTE` escribe una clave propia.
4. Abre **Configuración del proyecto** (el engranaje), marca **Mostrar el archivo de manifiesto "appsscript.json" en el editor** y reemplaza el contenido de ese archivo por el de [`apps-script/appsscript.json`](apps-script/appsscript.json). Así se activa el servicio de Google Classroom y quedan solo los permisos necesarios.
5. En el editor, elige la función `autorizar` y pulsa **Ejecutar**. Acepta los permisos: leer tus clases de Classroom y editar esta hoja.
6. Pulsa **Implementar → Nueva implementación → Aplicación web**:
   - *Ejecutar como:* **Yo**
   - *Quién tiene acceso:* **Cualquier usuario**
   - Copia la **URL de la aplicación web**, la que termina en `/exec`.
7. En la app, ve a **Datos y respaldo → Hoja de Google Sheets**, pega la URL y la clave, y pulsa **Conectar**.

Cada vez que cambies el script, vuelve a publicarlo con **Implementar → Gestionar implementaciones → Editar → Nueva versión**. La URL no cambia.

Si quieres que la URL quede fija para todos tus dispositivos, pégala en `config.js` (`scriptUrl`). La clave nunca va en el repositorio.

### Seguridad

La aplicación web acepta solicitudes de cualquiera que tenga la URL, pero el script rechaza todas las que no traen la clave docente. Usa una clave larga y no la compartas.

### Si Classroom no responde

- **"Falta activar el servicio Google Classroom API":** revisa el paso 4, o agrega el servicio en el editor desde **Servicios → + → Google Classroom API**.
- **Error de permisos:** vuelve a ejecutar `autorizar` (paso 5) y publica una nueva versión.
- **Si la universidad restringe el acceso:** puedes descargar las calificaciones de Classroom en CSV y usar **Importar notas de Classroom** en la app.

## Instalar

- **Computador (Chrome o Edge):** botón **Instalar app** en la barra, o el ícono de instalación en la barra de direcciones.
- **Android (Chrome):** menú ⋮ → **Instalar app**.
- **iPhone o iPad (Safari):** Compartir → **Agregar a inicio**.

## Estructura

| Archivo | Contenido |
|---|---|
| `index.html` | Estructura, estilos y membrete institucional |
| `app.js` | Lógica: cálculos, vistas, sincronización con Sheets, Classroom, importación y exportación |
| `config.js` | URL opcional del script |
| `sw.js` | Service worker (funcionamiento sin conexión) |
| `apps-script/` | Código del servicio de Google Apps Script |
| `icons/` | Escudo de la USCO e íconos de la app |

## Publicar cambios

GitHub Pages sirve la rama `main` desde la raíz. En cada versión:

- cambia `CACHE` en `sw.js`, para que los dispositivos instalados descarguen la versión nueva;
- cambia el código de versión del pie de página en `index.html` (por ejemplo `2026-11-20-a`), para comprobar qué versión tiene cada equipo.

# Libro de clase

App web instalable (PWA) para llevar notas, asistencia y estadísticas de tus cursos, conectada con Google Classroom y Google Drive.

**App:** https://jaimebustos1982.github.io/LibroDeClase/

## Qué hace

- Varios cursos y grupos; cada estudiante tiene una sola ficha aunque vea varios cursos contigo.
- Notas por cortes con porcentajes configurables (por defecto 30/30/40) y actividades con peso dentro de cada corte. Calcula el acumulado, la nota actual y la nota que necesita el estudiante para aprobar.
- Asistencia con vista de "pasar lista" para el celular (presente, ausente, tarde, excusa) y alertas por porcentaje de fallas.
- Estadísticas por curso y una alerta general de estudiantes en riesgo.
- Desde Classroom, por la API y en solo lectura: clases, lista de estudiantes, tareas con puntaje y calificaciones devueltas o en borrador.
- Importa listas desde Excel o CSV y exporta a Excel. Hace respaldos completos en JSON.
- Funciona sin conexión.

## Dónde quedan los datos

- Primero, en el dispositivo (almacenamiento local del navegador).
- Con Google conectado, una copia en la **carpeta privada de la app en tu Google Drive** (`appDataFolder`). No aparece entre tus archivos y ninguna otra persona ni otra app puede leerla.
- **Nunca en este repositorio.** Aquí solo está el código.

## Configurar Google

Hay que hacerlo una vez y tarda unos 10 minutos. Usa preferiblemente tu cuenta institucional, la misma con la que das clase en Classroom.

1. Entra a <https://console.cloud.google.com/> y crea un proyecto, por ejemplo `Libro de clase`.
2. Ve a **APIs y servicios → Biblioteca** y habilita **Google Classroom API** y **Google Drive API**.
3. Ve a **APIs y servicios → Pantalla de consentimiento de OAuth** (en la consola nueva: *Google Auth Platform → Branding / Audience*).
   - Tipo de usuario **Interno**, si la consola lo permite con tu cuenta institucional. Así solo pueden entrar cuentas de la universidad y no hace falta verificación.
   - Si solo aparece **Externo**, déjalo en modo **Prueba** y agrega tu correo en *Usuarios de prueba*. Al conectar, Google mostrará "app no verificada": entra por *Configuración avanzada → Ir a Libro de clase*.
   - En *Acceso a datos / Permisos* agrega:
     - `.../auth/drive.appdata`
     - `.../auth/classroom.courses.readonly`
     - `.../auth/classroom.rosters.readonly`
     - `.../auth/classroom.profile.emails`
     - `.../auth/classroom.coursework.students.readonly`
4. Ve a **Credenciales → Crear credenciales → ID de cliente de OAuth**.
   - Tipo: **Aplicación web**.
   - **Orígenes de JavaScript autorizados:** `https://jaimebustos1982.github.io`
   - No necesitas URI de redireccionamiento.
5. Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`).
   - Opción A: pégalo en la app, en **Datos y respaldo → ID de cliente OAuth**. Queda guardado solo en ese dispositivo.
   - Opción B (recomendada): pégalo en `config.js`, en `clientId: '...'`. Así sirve en todos tus dispositivos. El ID de cliente no es un secreto.
6. En la app, pulsa **Conectar Google**.

### Si Google dice que la app está bloqueada

La administración de Google Workspace de la universidad puede restringir el acceso de apps externas a Classroom. En ese caso, pide a soporte TI que marque como confiable el ID de cliente (Consola de administración → Seguridad → Controles de API → Acceso de apps de terceros). Mientras tanto puedes descargar las calificaciones de Classroom en CSV y usar **Importar notas de Classroom** en la app.

## Instalar

- **Computador (Chrome o Edge):** botón **Instalar app** en la barra, o el ícono de instalación en la barra de direcciones.
- **Android (Chrome):** menú ⋮ → **Instalar app**.
- **iPhone o iPad (Safari):** Compartir → **Agregar a inicio**.

## Publicar cambios

GitHub Pages sirve la rama `main` desde la raíz. Al cambiar el código, sube el número de `CACHE` en `sw.js` para que los dispositivos instalados descarguen la versión nueva.

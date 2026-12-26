# App de organización personal (nombre a definir)

App de escritorio para una sola persona. Organiza trabajo, proyectos, finanzas personales y estudio. Funciona sin internet y guarda todo en la PC.

**Principio:** todo cuelga de un proyecto. Si una función nueva necesita su propio sistema aparte, no entra.

## Alcance

**Ahora, etapa 1:** Captura, Hoy y Proyectos. No construir nada de las otras etapas, ni dejar código "preparado" para ellas.

| Etapa | Contenido | Se empieza cuando |
|---|---|---|
| 1 | Captura, Hoy, Proyectos | Ahora |
| 2 | Horas y Plata: rinde por hora | La etapa 1 se usó 2 semanas, 5 días por semana |
| 3 | Estudio y Revisión semanal | La etapa 2 se usa sola |
| 4 | Lo que se haya extrañado | Hay un caso real |

**Etapa 4, ya hecho:** estadios y subtareas (R10), con "Copiar estadios de…".

**Fuera del proyecto:** login, multiusuario, nube, servidor, colaboración, widgets configurables.

## Stack

Electron, React, Vite y TypeScript estricto, con la plantilla de `electron-vite`. SQLite con `better-sqlite3` y Drizzle. Zod en los límites. TanStack Query para leer datos. Tailwind y shadcn/ui. Vitest. `electron-builder` para el `.exe`.

No sumar Redux, Zustand ni Next.js: el estado vive en SQLite y lo lee TanStack Query. Para lo local alcanza `useState`.

## Estructura

```
src/
  main/            Proceso principal: único que toca la base y los archivos
    db/            schema.ts, client.ts, migraciones
    services/      Reglas de negocio y consultas: projects, tasks, inbox, settings
    ipc.ts         Canales: valida con Zod y llama al servicio
    backup.ts
  preload/         Expone window.api tipada, nada más
  renderer/        React
    screens/       Hoy, Proyectos, Proyecto
    components/
  shared/          Esquemas Zod, tipos y parseCapture.ts
```

Flujo único: pantalla → `window.api` → `ipc.ts` → servicio → base.

## Reglas de datos

- **R1.** Días en texto local `YYYY-MM-DD`. Instantes en milisegundos UTC. Nunca usar `toISOString()` para obtener el día: en Argentina, después de las 21:00 devuelve mañana.
- **R2.** Máximo 3 tareas con `isTop` por día. Lo controla el servicio dentro de una transacción. Las terminadas también cuentan.
- **R3.** La próxima acción es la primera tarea pendiente por `position`. Se calcula, no se guarda.
- **R4.** Un proyecto activo sin tareas pendientes se marca "Sin próxima acción" en la lista. Avisa, no bloquea.
- **R5.** Los proyectos se terminan, no se borran. Borrar pide confirmación y elimina también sus tareas.
- **R6.** Capturar nunca falla ni pregunta. Se guarda el texto original en `inbox` y se ordena después.
- **R7.** Si lo planificado supera `dailyCapacityMinutes`, la barra de Hoy lo muestra. No bloquea.
- **R8.** Una tarea planificada y no hecha aparece al día siguiente como pendiente de decidir: hoy, otro día o borrar. No se mueve sola.
- **R9.** Un proyecto continuo (`ongoing`) no tiene cierre: nunca lleva `dueDate` y no muestra avance "2 de 7", solo pendientes. Cada entrega es una tarea. Pasar un proyecto a continuo borra su fecha y se puede deshacer. R4 también vale para los continuos.
- **R10.** Una tarea es `paso` o `estadio`. El paso se hace; el estadio agrupa subtareas (pasos) de un solo nivel, siempre dentro de un proyecto. El estadio no se planifica, no se prioriza ni tiene duración propia, y se termina solo cuando están hechas todas sus subtareas: reabrir o agregar una lo vuelve a pendiente. Para R3, un estadio cuenta por su primera subtarea pendiente; uno vacío se salta y se avisa. Un paso de primer nivel se convierte en estadio, y un estadio vacío vuelve a paso. Los estadios se copian de otro proyecto con sus subtareas, todas pendientes.

## Captura

`parseCapture(texto, hoy)` es una función pura en `shared/`, con tests. Solo sugiere: la persona confirma al ordenar la bandeja.

| Se escribe | Se entiende |
|---|---|
| `@landing` | Proyecto cuyo nombre contiene "landing" |
| `hoy`, `mañana`, `viernes` | Día planificado; un día de la semana es el próximo |
| `30m`, `2h` | Duración estimada |
| `pagué`, `gasté`, `cobré`, `$` | Movimiento de plata: queda en la bandeja hasta la etapa 2 |

Atajo global `Ctrl+Alt+Espacio`, configurable. No usar `Ctrl+Espacio`: pisa el autocompletado de VS Code. Si `globalShortcut.register` devuelve `false`, avisar y pedir otro.

## Base y copias

- Al abrir: `journal_mode = WAL`, `foreign_keys = ON`, copiar la base si hay migraciones pendientes, correrlas y crear la fila de `settings` si falta.
- Ubicación: en el `.exe` portable, `datos/` junto al ejecutable, usando `process.env.PORTABLE_EXECUTABLE_DIR`. En desarrollo, `app.getPath('userData')`.
- Copia diaria al abrir con `db.backup()`; conservar las últimas 14. No copiar el `.db` a mano mientras está abierto.
- Nunca poner la base activa en Drive, OneDrive o Dropbox. Las copias sí.
- Una sola ventana de la app a la vez: `app.requestSingleInstanceLock()`.
- Las migraciones ya usadas no se editan: se agrega otra.
- **Ninguna migración puede recrear una tabla.** Con `foreign_keys = ON`, el `DROP TABLE` que genera Drizzle borra también las filas hijas: recrear `projects` borraría todas las tareas. Agregar columnas con valor por defecto y sin `CHECK`; la regla va en el servicio. Hay un test que lo controla.
- Actualizar es copiar el `.exe` nuevo junto a `datos/`. No cambiar el nombre `organizador.db`, la carpeta `datos/` ni `appId`.

## Seguridad de Electron

`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. El preload expone funciones concretas, nunca `ipcRenderer`. Todo lo que llega a `ipc.ts` se valida con Zod. Los enlaces externos se abren en el navegador.

## Interfaz

Hay tres estilos visuales (`settings.theme`): los colores, sombras y formas salen solo de `tokens.css`, y todo cambio visual se prueba en los tres. Leer `DESIGN.md` antes de tocar cualquier pantalla. Define colores, medidas, pantallas, estados vacíos, teclado y el control final. En la etapa 1 el menú muestra solo Hoy y Proyectos, sin secciones vacías ni números de plata.

## Orden de trabajo, etapa 1

1. Ventana, base, migraciones y copia diaria.
2. Servicios de proyectos y tareas, con tests de R2, R3 y R5.
3. Proyectos y detalle.
4. Hoy, con R7 y R8.
5. Captura: `parseCapture`, ventana con atajo global y bandeja.
6. Búsqueda (`Ctrl+K`) y deshacer en todas las acciones.
7. `.exe` portable probado fuera de la carpeta del proyecto.

Terminar y mostrar cada paso antes de empezar el siguiente.

**La etapa 1 está lista cuando:** se abre el `.exe`, se captura algo desde otro programa, se ordena en un proyecto, aparece en Hoy, se cierra la app y al volver sigue ahí.

## Etapa 2, solo para no contradecirla

Plata en enteros (centavos) con moneda ARS o USD en cada movimiento; nunca sumar monedas distintas. Rinde por hora proyectado = (presupuesto − gastos) ÷ el mayor valor entre horas estimadas y registradas, por moneda. Calcularlo solo con lo cobrado da falsas alarmas a mitad de proyecto. Ninguna de estas tablas existe todavía.

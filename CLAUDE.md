# Pendia

App web para una sola persona. Organiza trabajo, proyectos, finanzas personales y estudio. Corre en Vercel, guarda los datos en Turso y se entra con una única cuenta. Hasta la 1.3.0 fue una app de escritorio (Electron): está en el historial de `main`.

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

**Fuera del proyecto:** registro, multiusuario, colaboración, uso sin conexión, widgets configurables.

## Stack

React, Vite y TypeScript estricto. Servidor: una función de Vercel con Hono. Base: Turso (libSQL, compatible con SQLite) con Drizzle. Login: Better Auth. Zod en los límites. TanStack Query para leer datos. Tailwind y shadcn/ui. Vitest y Playwright.

No sumar Redux, Zustand ni Next.js: el estado vive en la base y lo lee TanStack Query. Para lo local alcanza `useState`.

## Estructura

```
src/
  server/          Único que toca la base
    db/            schema.ts, client.ts, migrate.ts, migraciones
    services/      Reglas de negocio y consultas: projects, tasks, inbox, today, undo, backup
    rpc.ts         Canales: valida con Zod y llama al servicio, en una transacción
    auth.ts        Login de una sola cuenta
    app.ts         Rutas: entrar, salir y /api/rpc/<canal>
    vercel.ts      Entrada en Vercel. local.ts: la misma app sobre un archivo, para desarrollo y tests
  renderer/        React
    screens/       Entrar, Hoy, Proyectos, Proyecto
    components/
  shared/          Esquemas Zod, tipos, contrato de canales (rpc.ts) y parseCapture.ts
scripts/           preparar, restaurar, build-vercel
```

Flujo único: pantalla → `callApi` → `/api/rpc/<canal>` → `rpc.ts` → servicio → base.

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

## Base y copias

- Cada consulta viaja por internet: nada de una consulta por fila dentro de un bucle. Usar una sola sentencia (`writeOrder`, `restoreSnapshot`).
- Cada escritura va en una transacción con su entrada de "deshacer" (`undo_entry`). No guardar nada en memoria del servidor: el pedido siguiente puede caer en otra instancia.
- Las migraciones corren solas al desplegar en producción. Las ya usadas no se editan: se agrega otra.
- **Ninguna migración puede recrear una tabla.** Con las claves foráneas activas, el `DROP TABLE` que genera Drizzle borra también las filas hijas: recrear `projects` borraría todas las tareas. Agregar columnas con valor por defecto y sin `CHECK`; la regla va en el servicio. Hay un test que lo controla.
- Copia diaria al abrir la app, en la tabla `backups`; se conservan 14. No incluye el login. `npm run restaurar` vuelve a una.
- `npm run dev` y los tests usan un archivo local. Solo `preparar`, `restaurar` y el despliegue llegan a Turso.

## Seguridad

- **El repo es público:** nunca subir datos, copias, `.env.produccion` ni claves.
- Sin sesión no responde ningún canal. Todo lo que llega a `rpc.ts` se valida con Zod, y se rechazan pedidos de otro origen.
- No hay registro. De Better Auth solo están abiertas entrar y salir; lo demás da 404.
- La contraseña la escribe la persona en `npm run preparar`. No pedirla ni guardarla en otro lado.

## Interfaz

Hay tres estilos visuales (`settings.theme`): los colores, sombras y formas salen solo de `tokens.css`, y todo cambio visual se prueba en los tres. Leer `DESIGN.md` antes de tocar cualquier pantalla. Define colores, medidas, pantallas, estados vacíos, teclado y el control final. En la etapa 1 el menú muestra solo Hoy y Proyectos, sin secciones vacías ni números de plata.

## Etapa 2, solo para no contradecirla

Plata en enteros (centavos) con moneda ARS o USD en cada movimiento; nunca sumar monedas distintas. Rinde por hora proyectado = (presupuesto − gastos) ÷ el mayor valor entre horas estimadas y registradas, por moneda. Calcularlo solo con lo cobrado da falsas alarmas a mitad de proyecto. Ninguna de estas tablas existe todavía.

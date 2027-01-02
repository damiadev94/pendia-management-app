# Pendia

App web personal para organizar trabajo, proyectos y estudio. Una sola cuenta, desde la PC o el celular. Etapa 1: Captura, Hoy y Proyectos.

Corre en Vercel y guarda los datos en Turso. Cada push a `main` la actualiza.

## Ponerla en marcha (una sola vez)

Hace falta Node 22 o posterior.

1. **Turso.** Creá una base en la región AWS US East (Virginia), la más cercana al servidor de la app. Copiá su dirección (`libsql://…`) y creá un token con permiso de lectura y escritura.
2. **Tu PC.** Cerrá la app de escritorio. Copiá `.env.ejemplo` como `.env.produccion` y pegá esos dos datos. Después:

   ```bash
   npm install
   npm run preparar -- "C:\ruta\datos\organizador.db"
   ```

   Crea las tablas, carga los datos de la versión de escritorio (1.3.0), los compara campo por campo y te pide el email y la contraseña para entrar. El archivo original no cambia. Sin datos previos: `npm run preparar`.

3. **Vercel.** Importá el repo y cargá estas variables en el entorno **Production**:

   | Variable             | Valor                                               |
   | -------------------- | --------------------------------------------------- |
   | `TURSO_DATABASE_URL` | La dirección de la base                             |
   | `TURSO_AUTH_TOKEN`   | El token                                            |
   | `BETTER_AUTH_SECRET` | La clave que muestra `npm run preparar` al terminar |
   | `APP_URL`            | Solo si usás un dominio propio: `https://…`         |

Para tenerla como app: en Chrome o Edge, "Instalar Pendia" en la barra de direcciones; en el celular, "Agregar a la pantalla de inicio".

## Copias

- La app guarda una copia por día al abrirla; quedan las últimas 14.
- **Cuenta → Descargar una copia** baja todo en un archivo.
- `npm run restaurar` muestra las copias; `npm run restaurar -- 2027-01-15` (o un archivo) vuelve a una. Antes guarda lo actual en un archivo.

Para cambiar la contraseña: `npm run preparar` otra vez. Cierra la sesión en todos los dispositivos (puede tardar hasta 5 minutos).

## Teclado

| Tecla            | Acción                                                   |
| ---------------- | -------------------------------------------------------- |
| `Alt+1`, `Alt+2` | Hoy, Proyectos                                           |
| `Ctrl+K`         | Buscar proyectos y tareas                                |
| `Ctrl+Z`         | Deshacer la última acción (fuera de los campos de texto) |
| `Alt+↑`, `Alt+↓` | Mover la tarea                                           |

`Revisar textos @landing mañana 30m` sugiere proyecto, día y duración. Todo queda en la bandeja con el texto original; al ordenarla se confirma o se corrige.

## Desarrollo

```bash
npm run dev            # http://localhost:5173, con una base local y una cuenta de prueba
npm test               # reglas y servidor (Vitest)
npm run test:e2e       # pantallas en el navegador (Playwright + axe)
npm run lint
npm run typecheck
npm run db:generate    # migración nueva después de cambiar src/server/db/schema.ts
```

Revisá el SQL de cada migración: si contiene `DROP TABLE`, no sirve (ver CLAUDE.md). `npm run dev` nunca usa los datos reales.

Reglas, alcance y diseño: `CLAUDE.md` y `DESIGN.md`.

# Organizador

App de escritorio para organizar trabajo, proyectos y estudio. Funciona sin internet y guarda todo en la PC. Etapa 1: Captura, Hoy y Proyectos.

## Usar

1. Copiá `Organizador-<versión>-portable.exe` a una carpeta que **no** esté en OneDrive, Dropbox ni Google Drive. Por ejemplo: `C:\Apps\Organizador\`.
2. Abrilo. La primera vez Windows puede mostrar "Windows protegió su PC" porque el `.exe` no está firmado: "Más información" → "Ejecutar de todas formas".
3. Los datos quedan en `datos\` junto al `.exe`:
   - `datos\organizador.db`: la base. No la copies a mano mientras la app está abierta.
   - `datos\copias\`: una copia por día al abrir la app; se guardan las últimas 14. Si querés copias fuera de la PC, esta carpeta sí se puede sincronizar.

Para pasar a otra PC: cerrá la app y copiá el `.exe` junto con la carpeta `datos\`.

### Actualizar sin perder datos

1. Cerrá la app.
2. Copiá el `.exe` nuevo **en la misma carpeta** que el anterior, al lado de `datos\`. No muevas ni borres `datos\`.
3. Abrí el nuevo. Antes de actualizar la base guarda una copia en `datos\copias\antes-de-migrar-*.db`.
4. Si está todo bien, borrá el `.exe` viejo.

### Teclado

| Tecla                        | Acción                                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `Ctrl+Alt+Espacio`           | Capturar desde cualquier programa (la app tiene que estar abierta, aunque sea minimizada). Se cambia en Hoy → "Cambiar atajo" |
| `Ctrl+1`, `Ctrl+2`           | Hoy, Proyectos                                                                                                                |
| `Ctrl+K`                     | Buscar proyectos y tareas                                                                                                     |
| `Ctrl+Z`                     | Deshacer la última acción (fuera de los campos de texto)                                                                      |
| `Ctrl +`, `Ctrl -`, `Ctrl 0` | Zoom                                                                                                                          |

### Captura

`Revisar textos @landing mañana 30m` sugiere proyecto, día y duración. Todo queda en la bandeja con el texto original; al ordenarla se confirma o se corrige.

## Desarrollo

Requiere Node 24 y Windows.

```bash
npm install
npm run dev            # app en modo desarrollo (datos en %APPDATA%\organizador)
npm test               # tests unitarios (Vitest)
npm run test:e2e       # compila y corre los tests de punta a punta (Playwright + axe)
npm run lint
npm run typecheck
npm run build:win      # dist\Organizador-<versión>-portable.exe
```

Comprobar el paquete fuera de la carpeta del proyecto (circuito completo de la etapa 1, con cierre y reapertura):

```powershell
Copy-Item -Recurse dist\win-unpacked C:\Temp\org-app
New-Item -ItemType Directory C:\Temp\org-datos
$env:PACKAGED_APP = 'C:\Temp\org-app\organizador.exe'; $env:PORTABLE_DIR = 'C:\Temp\org-datos'
npm run test:packaged
```

### Base de datos

- Esquema en `src/main/db/schema.ts`. Después de cambiarlo: `npm run db:generate`, que agrega una migración nueva en `src/main/db/migrations`. Las migraciones ya publicadas no se editan. Revisá el SQL generado: si contiene `DROP TABLE`, no sirve (ver CLAUDE.md).
- Antes de correr migraciones pendientes, la app copia la base en `datos\copias\antes-de-migrar-*.db`.

Reglas, alcance y diseño: `CLAUDE.md` y `DESIGN.md`.

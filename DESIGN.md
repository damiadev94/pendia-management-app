# DESIGN.md: indicaciones de diseño

Leer junto con `CLAUDE.md`. Las capturas del diseño muestran la composición. **Si una captura y este archivo no coinciden, manda este archivo**: ya incluye las correcciones de la auditoría.

Alcance actual, etapa 1: Hoy, Proyectos, Detalle de proyecto, Bandeja y ventana de captura.

## 1. Carácter

Herramienta de trabajo sobria: paneles separados por líneas, mucho blanco, un dato grande por pantalla. El contenido va directo sobre el fondo.

**No usar:** tarjetas con sombra, degradados, bandas de color en los encabezados, emojis, íconos decorativos, mayúsculas sostenidas.

## 2. Tokens

Definirlos una sola vez, en `src/renderer/styles/tokens.css`. Los componentes nunca escriben un color hexadecimal.

```css
@import "tailwindcss";

:root {
  /* Superficies */
  --background: #FFFFFF;
  --surface: #F3F4F6;      /* zona de captura, resumen */
  --sidebar: #E9EBEF;

  /* Texto */
  --foreground: #15181E;
  --muted-foreground: #505763;
  --done: #6A717D;         /* solo sobre blanco */

  /* Líneas */
  --border: #DDE0E6;       /* separa contenido, decorativa */
  --input: #7B828E;        /* borde de todo control: mínimo 3:1 */

  /* Acción y estado */
  --primary: #15181E;
  --primary-foreground: #FFFFFF;
  --ring: #2F55D4;
  --destructive: #B42318;
  --warning: #A34E07;

  /* Temas */
  --trabajo: #2F55D4;
  --propio: #6B4BB8;
  --estudio: #0E6F67;
  --plata: #A34E07;

  --radius: 6px;
}

@theme inline {
  --color-background: var(--background);
  --color-surface: var(--surface);
  --color-sidebar: var(--sidebar);
  --color-foreground: var(--foreground);
  --color-muted-foreground: var(--muted-foreground);
  --color-done: var(--done);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-ring: var(--ring);
  --color-destructive: var(--destructive);
  --color-warning: var(--warning);
  --color-trabajo: var(--trabajo);
  --color-propio: var(--propio);
  --color-estudio: var(--estudio);
  --color-plata: var(--plata);
  --font-sans: "Geist", system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, monospace;
}
```

Los nombres son los que usa shadcn/ui. Si un componente pide otro (`--card`, `--popover`, `--accent`), apuntarlo a uno de estos; no inventar colores.

Solo tema claro por ahora. El oscuro se resuelve después cambiando `:root`, por eso los colores no van sueltos.

### Tipografía

Geist, instalada en la app (`@fontsource-variable/geist`), no desde internet.

| Uso | Tamaño / línea | Peso |
|---|---|---|
| Dato principal | 40 / 46 | 600 |
| Título de pantalla | 30 / 35 | 600 |
| Tarea prioritaria | 17 / 25 | 500 |
| Título de sección | 16 / 22 | 600 |
| Texto | 15 / 22 | 400 |
| Secundario | 13 / 19 | 400 |

13 px es el mínimo. Tamaños en `rem`. Números en columnas: `tabular-nums` y alineados a la derecha.

### Espacio

Escala: 4, 8, 12, 16, 24, 32, 40. Margen de pantalla 40, entre secciones 32, entre título y contenido 8. Menú de 220 px.

### Tamaño de los controles

Botones, campos y opciones del menú: 44 px de alto. Filas de lista: 46 px o más. Botones de ícono dentro de una fila: 32 × 32 como mínimo.

## 3. Reglas de interacción

1. **El color nunca informa solo.** Siempre va con una palabra o un número.
2. **Foco visible en todo:** contorno de 2 px `--ring`, separado 2 px, con `:focus-visible`.
3. **Todo se puede deshacer.** Completar, mover o borrar una tarea muestra un aviso con "Deshacer" durante 8 segundos, que se detiene con el mouse o el foco encima. `Ctrl+Z` hace lo mismo.
4. **Confirmar solo lo que arrastra otras cosas**, como borrar un proyecto: "Se borran también 7 tareas". El botón dice "Borrar proyecto", no "Aceptar".
5. **Un botón dice lo que hace, nunca el estado.** Si algo está hecho o no, usar una casilla.
6. **El azul subrayado es para enlaces.** Un texto de color sin subrayado no se puede tocar.
7. **Guardado automático**, sin botón. Si falla, un aviso fijo: qué pasó y qué hacer.
8. **Sin pantallas de carga:** la base es local. Si algo tarda más de 300 ms, texto "Cargando".
9. **Animaciones** solo para mostrar que algo entró o salió, de 150 ms. Con `prefers-reduced-motion`, ninguna.

## 4. Ventana y tamaños

- Inicial 1280 × 820, mínima 960 × 640.
- El zoom con `Ctrl +` debe funcionar hasta 200 %. Al agrandar, el ancho útil baja a 640 px o menos.
- Por debajo de 780 px útiles, el menú pasa a una barra horizontal arriba, de una línea, y las columnas se apilan. El menú nunca ocupa una pantalla entera.
- El menú lateral mide el alto de la ventana y queda fijo; el contenido tiene su propio desplazamiento.

## 5. Pantallas

### Hoy

Orden: captura, fecha con horas planificadas, "Las tres de hoy", "Si queda tiempo", "Quedó de antes".

- **Barra de horas** con referencia escrita debajo: "Trabajo 2 h 45, Estudio 1 h, Otras 30 min". Si se pasa: "Te pasaste 45 min" en `--warning`.
- **Las tres:** con tres elegidas, la acción "Priorizar" se deshabilita y explica "Ya elegiste tres".
- **Agregar a Hoy:** botón "Elegir tareas" que abre un panel con las próximas acciones de cada proyecto. Una subtarea muestra "Proyecto › Estadio".
- **Quedó de antes:** cada tarea ofrece "Hoy", "Otro día" y "Borrar".
- **Columna derecha:** en la etapa 1 muestra "Vence pronto" (7 días) y los proyectos sin próxima acción. Nada de plata ni estudio.

### Bandeja

Se abre desde Hoy con el botón "Bandeja, 3 sin ordenar" y desde el aviso al guardar. Panel lateral, una anotación por vez: el texto original, lo que la app entendió en campos editables, y las acciones "Crear tarea", "Dejar para después" y "Borrar". `Enter` acepta y pasa a la siguiente.

### Ventana de captura

Ventana chica, sin marco, centrada: 640 px de ancho. Un campo y una línea con lo que se entendió. `Enter` guarda y cierra, `Esc` cierra y conserva el texto. Al escribir `@` lista los proyectos. Ayuda siempre visible: "@proyecto, mañana, 30m".

Texto de la caja en Hoy: "Anotá lo que sea. Después lo ordenás en la bandeja."

### Proyectos

Una tabla real (`<table>`) por tipo: Proyecto, Próxima acción, Fecha y Tareas ("2 de 7"). La columna de horas llega en la etapa 2.

- Toda la fila abre el proyecto; el nombre es el enlace accesible.
- Sin próxima acción: "Sin próxima acción" en `--warning`, con el botón "Agregar".
- Fecha vencida: "Venció hace 3 días", no solo color.
- Filtro Activos, Pausados, Terminados.
- Continuo: en Fecha dice "Continuo" y en Tareas, "3 pendientes" en vez de "2 de 7".
- "Nuevo proyecto" pide nombre, tipo y duración (Con final o Continuo; por defecto, Con final). En estudio también "Para qué".

### Detalle de proyecto

<<<<<<< HEAD
- Arriba: volver, nombre editable en el lugar, tipo, fecha y menú con Pausar, Terminar y Borrar.
- **Campo "Agregar tarea" siempre visible** al comienzo de la lista, con la elección "Paso" o "Estadio" al lado. `Enter` agrega y deja el cursor listo para otra.
- La próxima acción lleva la etiqueta "Próxima": un paso, o la primera subtarea pendiente de un estadio.
- **Estadio:** fila con su nombre, la etiqueta "Estadio", "2 de 5" y lo que queda de duración. No tiene casilla: se termina al completar sus subtareas. Se despliega con sus subtareas pendientes, el campo "Agregar subtarea" y sus terminadas plegadas. Sin subtareas muestra "Sin subtareas" en `--warning`. Borrarlo con subtareas pide confirmación: "Se borran también 3 subtareas", botón "Borrar estadio".
- Un paso se convierte en estadio desde su fila, y un estadio vacío vuelve a paso.
- **Copiar estadios de…** en el menú del proyecto, y como botón en un proyecto vacío: se elige otro proyecto y se agregan sus estadios al final, con sus subtareas pendientes.
- Reordenar arrastrando y también con `Alt+↑` y `Alt+↓`. Una subtarea se mueve solo dentro de su estadio.
=======
- Arriba: volver, nombre editable en el lugar, tipo, fecha y menú con Pausar, Terminar, Pasar a proyecto continuo (o con final) y Borrar. Un continuo muestra "Duración: Continuo" en lugar de la fecha.
- **Campo "Agregar tarea" siempre visible** al comienzo de la lista. `Enter` agrega y deja el cursor listo para otra.
- La primera pendiente lleva la etiqueta "Próxima".
- Reordenar arrastrando y también con `Alt+↑` y `Alt+↓`.
>>>>>>> 55ccdc4024f719e0494596ec75a76d83788e5dca
- Terminadas al final, plegadas: "2 terminadas".
- Notas a la derecha, con guardado automático.

## 6. Estados vacíos

| Dónde | Texto | Acción |
|---|---|---|
| Primera vez | Empezá por un proyecto que tengas entre manos. | Nuevo proyecto |
| Hoy vacío | Todavía no elegiste nada para hoy. | Elegir tareas |
| Hoy terminado | Listo por hoy. | Ninguna |
| Proyecto sin tareas | ¿Cuál es el primer paso? | Cursor en "Agregar tarea" |
| Bandeja vacía | No hay nada por ordenar. | Ninguna |

## 7. Teclado

| Tecla | Acción |
|---|---|
| `Ctrl+Alt+Espacio` | Capturar desde cualquier programa |
| `Ctrl+1`, `Ctrl+2` | Hoy, Proyectos |
| `Ctrl+K` | Buscar proyectos y tareas |
| `Ctrl+Z` | Deshacer |
| `Espacio` | Completar la tarea con foco |
| `Esc` | Cerrar panel y devolver el foco a donde estaba |

## 8. Textos

Español rioplatense, cortos. Botones con verbo: "Guardar", "Agregar tarea". La misma acción se llama siempre igual. Fechas "Vie 15 ene". Plata "$ 45.000". Duración "2 h 15".

Los errores dicen qué pasó y qué hacer: "No pude guardar la copia de hoy: el disco está lleno. Liberá espacio y volvé a intentar."

## 9. Para las etapas siguientes

- **Rinde por hora:** mostrar primero el proyectado, (presupuesto − gastos) ÷ el mayor valor entre horas estimadas y horas hechas. El calculado con lo cobrado es secundario y se rotula "con lo cobrado hasta hoy". El aviso "Bajo tu objetivo" usa solo el proyectado.
- **Plata:** ingresos menos gastos se llama "Balance de enero", no "disponible". Lo disponible es la suma de las cuentas, separada por moneda.
- **Reloj:** mientras corre, se ve el tiempo y el proyecto en el menú, desde cualquier pantalla. Un solo nombre: "Empezar" y "Parar".
- **Estudio:** encabezado igual al de las otras pantallas, sin banda verde.
- **Revisión:** pasos con casilla.

## 10. Control antes de dar una pantalla por terminada

- [ ] `@axe-core/playwright` sin errores de WCAG 2.2 A y AA.
- [ ] Recorrida completa sin mouse, con el foco siempre visible.
- [ ] Zoom 200 % en la ventana de 1280: nada cortado ni tapado.
- [ ] Captura en escala de grises: se sigue entendiendo todo.
- [ ] Probada vacía, con un dato, con 50 y con un nombre de 80 caracteres.
- [ ] Ningún color hexadecimal fuera de `tokens.css`.

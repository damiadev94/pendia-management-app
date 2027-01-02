# DESIGN.md: indicaciones de diseño

Leer junto con `CLAUDE.md`. Las capturas del diseño muestran la composición. **Si una captura y este archivo no coinciden, manda este archivo**: ya incluye las correcciones de la auditoría.

Alcance actual, etapa 1: Entrar, Hoy, Proyectos, Detalle de proyecto y Bandeja.

## 1. Carácter

Herramienta de trabajo clara, con tres estilos visuales que se eligen en el menú, en "Estilo". Cambian el aspecto, nunca la estructura, los textos ni el comportamiento.

- **Vivo** (por defecto): fondo neutro y tarjetas blancas; un solo bloque de color, la cabecera de Hoy.
- **Suave:** degradado muy claro de fondo y tarjetas blancas que flotan.
- **Clásico:** líneas y fondo liso, sin tarjetas ni sombras.

**No usar:** más de un bloque de color por pantalla, texto sobre las zonas claras de un degradado, emojis, íconos decorativos, mayúsculas sostenidas.

## 2. Tokens

Viven en `src/renderer/styles/tokens.css`. Los componentes nunca escriben un color hexadecimal.

`tokens.css` es la única fuente de los valores. `:root` es Clásico; `[data-theme='suave']` y `[data-theme='vivo']` cambian solo lo que difiere.

Las piezas que cambian con el estilo usan clases de `app.css`: `canvas`, `card`, `card-title`, `hero` y `capture-panel`. Un componente nunca pregunta qué estilo está activo.

Para sumar un estilo: agregarlo a `THEMES` (`shared/domain.ts`), a `THEME_LABEL` y a `tokens.css`, y a la lista de `e2e/theme.spec.ts`.

Contraste, en todos los estilos: texto 4,5:1; texto grande y bordes de controles 3:1. En la cabecera de Vivo el texto blanco va a la izquierda, sobre el violeta, y todo lo demás dentro del panel blanco.

Los nombres son los que usa shadcn/ui. Si un componente pide otro (`--card`, `--popover`, `--accent`), apuntarlo a uno de estos; no inventar colores.

Los tres estilos son claros. Uno oscuro sería otro bloque en `tokens.css`.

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

13 px es el mínimo. Con pantalla táctil el texto sube a 16 px: por debajo, iOS agranda la página al tocar un campo. Tamaños en `rem`. Números en columnas: `tabular-nums` y alineados a la derecha.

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
8. **Sin pantallas de carga.** La base está en internet: lo que se toca cambia en el momento (casilla, orden) y se confirma cuando el servidor responde; si falla, vuelve atrás con un aviso. Si una pantalla tarda más de 300 ms, texto "Cargando".
9. **Animaciones** solo para mostrar que algo entró o salió, de 150 ms. Con `prefers-reduced-motion`, ninguna.

## 4. Ventana y tamaños

- De 375 px (celular) en adelante. Referencia de escritorio: 1280 × 820.
- Por debajo de 640 px: los botones de cada fila van debajo del título, y en la tabla de proyectos la próxima acción y la fecha van debajo del nombre.
- El zoom con `Ctrl +` debe funcionar hasta 200 %. Al agrandar, el ancho útil baja a 640 px o menos.
- Por debajo de 780 px útiles, el menú pasa a una barra horizontal arriba, de una línea, y las columnas se apilan. El menú nunca ocupa una pantalla entera.
- El botón "atrás" del navegador y del celular vuelve a la pantalla anterior: cada pantalla tiene su dirección.
- El menú lateral mide el alto de la ventana y queda fijo; el contenido tiene su propio desplazamiento.

## 5. Pantallas

### Entrar

Email, contraseña y "Entrar", en una tarjeta. Sin registro ni "Olvidé mi contraseña": la cuenta se maneja con `npm run preparar`. El error no dice cuál de los dos datos falló.

### Hoy

Orden: cabecera con la fecha y la captura, horas planificadas, "Prioridad", "Si queda tiempo", "Quedó de antes".

- **Barra de horas** con referencia escrita debajo: "Trabajo 2 h 45, Estudio 1 h, Otras 30 min". Si se pasa: "Te pasaste 45 min" en `--warning`.
- **Prioridad:** hasta tres tareas. Con tres elegidas, la acción "Priorizar" se deshabilita y explica "Ya elegiste tres".
- **Agregar a Hoy:** botón "Elegir tareas" que abre un panel con las próximas acciones de cada proyecto. Una subtarea muestra "Proyecto › Estadio".
- **Quedó de antes:** cada tarea ofrece "Hoy", "Otro día" y "Borrar".
- **Columna derecha:** en la etapa 1 muestra "Vence pronto" (7 días) y los proyectos sin próxima acción. Nada de plata ni estudio.

### Bandeja

Se abre desde Hoy con el botón "Bandeja, 3 sin ordenar" y desde el aviso al guardar. Panel lateral, una anotación por vez: el texto original, lo que la app entendió en campos editables, y las acciones "Crear tarea", "Dejar para después" y "Borrar". `Enter` acepta y pasa a la siguiente.

### Captura

En la cabecera de Hoy: un campo y una línea con lo que se entendió. `Enter` guarda. Al escribir `@` lista los proyectos. Ayuda siempre visible: "@proyecto, mañana, 30m". Si no se pudo guardar, el texto sigue en el campo.

Texto de la caja: "Anotá lo que sea. Después lo ordenás en la bandeja."

### Proyectos

Una tabla real (`<table>`) por tipo: Proyecto, Próxima acción, Fecha y Tareas ("2 de 7"). La columna de horas llega en la etapa 2.

- Toda la fila abre el proyecto; el nombre es el enlace accesible.
- Sin próxima acción: "Sin próxima acción" en `--warning`, con el botón "Agregar".
- Fecha vencida: "Venció hace 3 días", no solo color.
- Filtro Activos, Pausados, Terminados.
- Continuo: en Fecha dice "Continuo" y en Tareas, "3 pendientes" en vez de "2 de 7".
- "Nuevo proyecto" pide nombre, tipo y duración (Con final o Continuo; por defecto, Con final). En estudio también "Para qué".

### Detalle de proyecto

- Arriba: volver, nombre editable en el lugar, tipo, fecha y menú con Pausar, Terminar, Pasar a proyecto continuo (o con final), Copiar estadios de… y Borrar. Un continuo muestra "Duración: Continuo" en lugar de la fecha.
- **Campo "Agregar tarea" siempre visible** al comienzo de la lista, con la elección "Paso" o "Estadio" al lado. `Enter` agrega y deja el cursor listo para otra.
- La próxima acción lleva la etiqueta "Próxima": un paso, o la primera subtarea pendiente de un estadio.
- **Estadio:** fila con su nombre, la etiqueta "Estadio", "2 de 5" y lo que queda de duración. No tiene casilla: se termina al completar sus subtareas. Se despliega con sus subtareas pendientes, el campo "Agregar subtarea" y sus terminadas plegadas. Sin subtareas muestra "Sin subtareas" en `--warning`. Borrarlo con subtareas pide confirmación: "Se borran también 3 subtareas", botón "Borrar estadio".
- Un paso se convierte en estadio desde su fila, y un estadio vacío vuelve a paso.
- **Copiar estadios de…** en el menú del proyecto, y como botón en un proyecto vacío: se elige otro proyecto y se agregan sus estadios al final, con sus subtareas pendientes.
- Reordenar arrastrando y también con `Alt+↑` y `Alt+↓`. Una subtarea se mueve solo dentro de su estadio.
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
| `Alt+1`, `Alt+2` | Hoy, Proyectos (`Ctrl+1` cambia de pestaña en el navegador) |
| `Ctrl+K` | Buscar proyectos y tareas |
| `Ctrl+Z` | Deshacer |
| `Espacio` | Completar la tarea con foco |
| `Esc` | Cerrar panel y devolver el foco a donde estaba |

## 8. Textos

Español rioplatense, cortos. Botones con verbo: "Guardar", "Agregar tarea". La misma acción se llama siempre igual. Fechas "Vie 15 ene". Plata "$ 45.000". Duración "2 h 15".

Los errores dicen qué pasó y qué hacer: "No hay conexión con Pendia. Revisá internet y volvé a intentar."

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
- [ ] En un celular de 375 px: entra todo, sin desplazamiento horizontal.
- [ ] Captura en escala de grises: se sigue entendiendo todo.
- [ ] Probada vacía, con un dato, con 50 y con un nombre de 80 caracteres.
- [ ] Ningún color hexadecimal fuera de `tokens.css`.

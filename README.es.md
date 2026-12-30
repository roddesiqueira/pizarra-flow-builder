# Pizarra - Flow Builder

**[Pruébala en el navegador](https://roddesiqueira.github.io/pizarra-flow-builder/)** · [Read me in English](README.md)

Pizarra local para diseñar pipelines de datos y practicar preguntas de arquitectura de datos.
Todo se guarda en el navegador; no hay servidor ni cuentas.

Hace falta Node.js 24 o posterior, o 22.13 y posteriores de la 22.

```bash
npm install
npm run dev      # http://localhost:5199 es la portada, y /app/ la herramienta
npm run build    # sitio estático en dist/, sirve desde cualquier carpeta: la portada en la raíz y la herramienta en app/
```

| Comando | Qué comprueba |
| --- | --- |
| `npm run typecheck` | Tipos |
| `npm run lint` | [Biome](https://biomejs.dev), con las reglas de `biome.json` |
| `npm test` | La lógica, con Vitest (`src/core.test.ts`) |
| `npm run test:e2e` | La aplicación ya construida en un navegador, con Playwright (`e2e/`). La primera vez, `npx playwright install chromium` |

Cada push y cada pull request pasan las cuatro en GitHub Actions, y lo que llega a `main` se publica como la demo de arriba.

Las imágenes de la portada son capturas de la herramienta, en los dos idiomas. Si cambia lo que enseñan, se vuelven a
sacar con `npm run build` y después `npm run shots` (las reduce si ImageMagick está instalado).

- **Idioma**: en español o en inglés. Sigue el del navegador y se cambia con el selector de la barra de arriba. Las plantillas están en inglés.

- **Añadir**: panel izquierdo, menú **Pipeline** de la pizarra (las seis básicas), teclas `1`–`6`, `/`, clic derecho o soltar una flecha en el vacío.
- **Piezas**: por función, en el orden del dato (las secciones se pliegan). En cada una van primero las genéricas y después las de Databricks, con su marca.
- **Flechas**: salen por la derecha, por arriba o por abajo, y entran por la izquierda, por arriba o por abajo. Los conectores se ven al pasar el ratón o cuando tienen flecha. Se pueden arrastrar por la punta para cambiarlas de lado, y en su panel se les da la vuelta (**Dar la vuelta**) y se elige si van con ángulos rectos (por defecto) o curvas. Con varias seleccionadas, el tipo (batch, stream o control) y la línea se cambian en todas a la vez. Si tienen una pieza en medio, la rodean; se quita en **Aspecto** con **Rodear las piezas**.
- **Descripción**: cualquier pieza, caja o zona puede llevar un texto de varias líneas, en una sección propia. Se escribe en su panel (**Descripción**) o en la pizarra, con el botón de las líneas que sale al seleccionarla. Dentro del texto, `Enter` hace un salto de línea; `Esc`, `⌘Enter` o un clic fuera lo guardan. Las notas funcionan igual.
- **Decisiones**: panel derecho, con una pieza, una flecha o una zona seleccionada. Las de una zona valen para todo lo que tiene dentro.
- **Forma**: cada pieza se puede dibujar como tarjeta horizontal, tarjeta vertical o caja, con el primer botón que sale al seleccionarla o en su panel (**Forma**). No se pierde nada de lo escrito. Las notas y las zonas solo tienen la suya.
- **Reemplazar**: para cambiar una pieza por otra sin rehacer sus flechas, tecla `R` o el botón de reemplazar que sale al seleccionarla; también se puede arrastrar una desde el panel izquierdo o el menú **Pipeline** y soltarla encima de otra, y pregunta si la reemplaza o la añade aparte. Se conserva todo lo escrito. Si la pieza tenía nombre propio, se queda, y el tipo nuevo pasa al detalle.
- **Soltar sobre una flecha**: una pieza arrastrada desde el panel izquierdo o el menú **Pipeline** y soltada sobre una flecha queda en medio, y la flecha pasa por ella. La primera mitad conserva la etiqueta y las decisiones.
- **Siguiente capa** (`L`): con una tabla bronze seleccionada añade su silver, y con una silver su gold, ya conectada, con las mismas columnas y con su nombre: `orders_raw` da `orders_curated` y luego `orders_serve`. Las terminaciones se cambian en el panel de la tabla (**Capas**) y se guardan con cada tablero. El nombre queda abierto para escribir otro encima, porque el de gold muchas veces no coincide.
- **Repetir para otros nombres**: con varias piezas seleccionadas, en el panel derecho. Se escribe `customers, products` y sale una copia de la selección por cada nombre, debajo, con el nombre reemplazado en nombres, descripciones, columnas y etiquetas.
- **Recomendado**: en **Decisiones**, el panel propone lo habitual para la pieza seleccionada (append en una tabla bronze, merge en una silver, watermark en un paso en streaming). Un clic lo apunta; nada se añade solo. Qué se propone a cada una está en `src/suggest.ts`.
- **Copiar decisiones**: los dos botones junto a **Decisiones**, o `⌥⌘C` y `⌥⌘V`, copian las de una pieza y las pegan en todas las seleccionadas.
- **Columnas de auditoría**: una decisión más, para apuntar las que lleva una tabla (`_ingested_at`, `_source_file`…).
- **Aspecto**: botón del pincel, junto al del panel derecho. Ordena el tablero, cambia todas las flechas a la vez y decide si rodean las piezas, muestra u oculta decisiones, columnas y detalles, baja los colores (solo capas o gris), pone una leyenda (sale también en el PNG) y ajusta la cuadrícula. Se guarda con cada tablero y no cambia el diseño.
- **Zonas**: se seleccionan y se mueven desde su franja superior o su borde; arrastrar por dentro mueve el tablero, igual que en un hueco vacío. Se mueven solas. Con el interruptor de la barra (o del panel de la zona) arrastran su contenido.
- **Colores**: una tabla con bronze, silver o gold en el nombre toma el color de su capa. El color de cualquier pieza se cambia en su panel, también el de varias seleccionadas a la vez; **Auto** le devuelve el suyo.
- **Paneles**: arrastra su borde para cambiar el tamaño; doble clic lo devuelve al de siempre.
- **Guías**: al arrastrar, la pieza se engancha a la altura o al centro de las que tiene cerca y una línea roja lo marca. Se quita en **Aspecto** con **Alinear al arrastrar**.
- **Seguir el dato** (`F`): con una pieza seleccionada, resalta todo lo que va antes y después de ella y atenúa el resto.
- **Etapas**: **Etapa nueva** (arriba a la derecha) sigue con una copia y deja la versión anterior como estaba. Doble clic en la abierta para cambiarle el nombre. Deshacer vuelve a la etapa donde se hizo el cambio. En el JSON, `nodes` y `edges` son la etapa abierta y las demás van en `stages`.
- **Presentar** (`P`): esconde los paneles y recorre el dibujo zona por zona con `←` `→`; con `↑` `↓` cambia de etapa y con `Esc` termina.
- **Practicar**: enunciado, notas, cálculo de volumen, checklist y cronómetro en el panel inferior.
- **Volumen**: de eventos y tamaño saca MB/s, TB al día y TB al año, y escribe el resultado en la flecha seleccionada. Son datos sin comprimir.
- **Exportar**: **PNG** (una imagen), **JSON** (el tablero, para volver a abrirlo) y **Doc** (un documento Markdown con las piezas, las decisiones y lo que el checklist aún echa en falta).
- **Copiar y pegar**: `⌘C`, `⌘X` y `⌘V` funcionan también entre tableros y entre pestañas del navegador.
- **Pantallas pequeñas**: en un móvil o una tablet pequeña, los paneles laterales se abren encima de la pizarra.
- **Checklist**: dice en cuántas piezas falta cada decisión y, al pulsar, lleva a ellas de una en una. Cuenta lo escrito en la pieza, en lo que tiene al lado o en la zona que la rodea. Qué se pide a cada una está en `src/review.ts`.

En Windows y Linux, Ctrl hace de `⌘`.

Los diagramas viven en el `localStorage` del navegador, solo para esa dirección. Si borras los datos del navegador se
pierden, así que guarda una copia fuera: **Copia de todos los tableros**, en la pestaña **Tableros**, los guarda todos
en un archivo, e **Importar** los recupera, ahí o en otro navegador. Un tablero suelto se exporta a JSON igual.

| Archivo | Qué hay |
| --- | --- |
| `src/model.ts` | Tipos, catálogo de piezas, opciones de cada decisión, lectura de archivos |
| `src/store.ts` | Estado, deshacer, guardado automático |
| `src/layout.ts` | Ordenar y alinear |
| `src/replace.ts` | Qué se conserva al cambiar una pieza por otra |
| `src/layers.ts` | La tabla de la capa siguiente y cómo se llama |
| `src/repeat.ts` | Una selección repetida para otros nombres |
| `src/suggest.ts` | Las decisiones habituales de cada tipo de pieza |
| `src/elbow.ts`, `src/route.ts` | Por dónde van las flechas |
| `src/walk.ts` | Orden de las zonas al presentar y recorrido del dato |
| `src/volume.ts` | Cálculo de volumen |
| `src/styles.css` | Colores (al principio del archivo) y aspecto |
| `index.html`, `src/Landing.tsx`, `src/landing.css` | La portada que presenta la herramienta |
| `src/shots/`, `scripts/shots.mjs` | Sus capturas, y el script que las saca |
| `src/databricks-icons.ts` | Iconos copiados de `@databricks/design-system` 2.0.21 (ver [NOTICE.md](NOTICE.md)) |
| `src/prompts.ts` | Enunciados de práctica |
| `src/document.ts` | El diseño como documento Markdown |
| `src/i18n.ts`, `src/es.ts` | Idioma, y el español de cada texto |

Para añadir piezas u opciones basta con editar las listas de `src/model.ts`. Los textos se escriben en inglés en el
código, dentro de `t('…')`, y su español va en `src/es.ts`: una prueba falla si falta alguno.

## Licencia

[MIT](LICENSE). No cubre los iconos de Databricks de `src/databricks-icons.ts`, ni su nombre y logo: ver
[NOTICE.md](NOTICE.md).

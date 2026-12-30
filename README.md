# Pizarra - Flow Builder

A whiteboard for designing data pipelines and practising data architecture questions. It runs entirely in your browser:
no server, no account, nothing sent anywhere.

**[Try it in your browser](https://roddesiqueira.github.io/pizarra-flow-builder/)** · [Léeme en español](README.es.md)

![A batch pipeline drawn in Pizarra](docs/screenshot.png)

## Run it

You need Node.js 24 or later, or 22.13 and later 22.x.

```bash
git clone https://github.com/roddesiqueira/pizarra-flow-builder.git
cd pizarra-flow-builder
npm install
npm run dev      # http://localhost:5199 is the home page, and /app/ the tool
```

`npm run build` creates a static site in `dist/` that works from any folder: the home page that presents the tool at
its root, and the tool in `app/`.

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | Types |
| `npm run lint` | [Biome](https://biomejs.dev), with the rules in `biome.json` |
| `npm test` | The logic, with Vitest (`src/core.test.ts`) |
| `npm run test:e2e` | The built app in a browser, with Playwright (`e2e/`). The first time, run `npx playwright install chromium` |

Every push and pull request runs all four on GitHub Actions, and what reaches `main` is published as the demo above.

The pictures on the home page are screenshots of the tool, in both languages. After changing what they show, take them
again with `npm run build` and then `npm run shots` (it shrinks them if ImageMagick is installed).

## What it does

**Draw**
- Components grouped by what they do: generic ones first, then the Databricks ones. Add them from the left panel, the **Pipeline** menu, keys `1`–`6`, `/`, a right click, or by dropping an arrow on empty space.
- Arrows for batch, streaming and control. They go around components in their way, with right angles or curves.
- Zones, notes, multi-line descriptions, and three shapes for each component. A zone is moved from its upper band or its edge; dragging inside it moves the board.
- **Replace** (`R`) swaps a component for another and keeps its arrows and everything you wrote. Dropping one from the left panel or the **Pipeline** menu on top of another offers the same.
- **Drop a component on an arrow** and it goes in the middle: the arrow now passes through it.
- **Next layer** (`L`): from a bronze table, its silver one, and from that its gold one. Connected, with the same columns and named after it: `orders_raw` gives `orders_curated`, then `orders_serve`. The endings are set per board in the table's panel, and the name is left open so you can write another.
- **Repeat for other names**: select a pipeline, type `customers, products`, and get a copy for each one below it, with the name replaced in names, descriptions, columns and labels.
- Tidy layout, alignment guides, and colours for the bronze, silver and gold layers.

**Think it through**
- Record decisions on components, arrows and zones, such as how data is loaded, how long it is kept or which audit columns a table carries.
- **Suggested** decisions: the panel offers what is usual for the selected piece (append for a bronze table, merge for a silver one, a watermark for a streaming step). One click writes them down; nothing is added on its own.
- **Copy decisions** from one piece and paste them on all the selected ones (`⌥⌘C`, `⌥⌘V`, or the two buttons next to **Decisions**).
- A checklist shows which decisions are missing and takes you to them.
- The volume calculator turns events and their size into MB/s, TB a day and TB a year.
- Practice prompts, notes and a timer.

**Explain it**
- **Follow the data** (`F`) highlights everything before and after a component.
- **Stages** keep earlier versions of a design next to the current one.
- **Present** (`P`) hides the panels and walks through the board zone by zone.
- Export to PNG, to JSON that you can open again, or to a Markdown document (**Doc**) with the components, the decisions and what the checklist still misses.

**Anywhere**
- In English or Spanish: it follows your browser, and the selector in the top bar changes it. Templates are in English.
- Copy, cut and paste work between boards and between browser tabs.
- On a phone or a small tablet the side panels open over the board.

Click the **?** button in the top bar for all the shortcuts. On Windows and Linux, Ctrl takes the place of ⌘.

## Where your boards are

In your browser's `localStorage`, for that address and that browser only. Clearing the browser's data deletes them, so
keep a copy outside it: **Back up all boards**, in the **Boards** tab, saves every board in one file, and **Import**
brings them back, there or in another browser. A single board can be exported to JSON the same way.

## Code

| File | What is in it |
| --- | --- |
| `src/model.ts` | Types, component catalogue, options for each decision, file reading |
| `src/store.ts` | State, undo, autosave |
| `src/layout.ts` | Tidy and align |
| `src/replace.ts` | What is kept when a component is replaced |
| `src/layers.ts` | The table of the next layer and how it is named |
| `src/repeat.ts` | A selection repeated for other names |
| `src/suggest.ts` | The decisions that are usual for each kind of piece |
| `src/elbow.ts`, `src/route.ts` | Arrow paths |
| `src/review.ts` | What the checklist asks of each component |
| `src/walk.ts` | Presenting order and following the data |
| `src/volume.ts` | Volume calculator |
| `src/prompts.ts` | Practice prompts |
| `src/document.ts` | The design as a Markdown document |
| `src/i18n.ts`, `src/es.ts` | Language, and the Spanish for every text |
| `src/styles.css` | Colours (top of the file) and appearance |
| `index.html`, `src/Landing.tsx`, `src/landing.css` | The home page that presents the tool |
| `src/shots/`, `scripts/shots.mjs` | Its screenshots, and the script that takes them |

To add components or decision options, edit the lists in `src/model.ts`. Text is written in English in the code, inside
`t('…')`, and its Spanish goes in `src/es.ts`: a test fails if one is missing.

## Credits

Built with [React Flow](https://reactflow.dev). Third-party material is listed in [NOTICE.md](NOTICE.md). Not affiliated
with Databricks.

## License

[MIT](LICENSE). It does not cover the Databricks icons in `src/databricks-icons.ts`, or the Databricks name and logo:
see [NOTICE.md](NOTICE.md).

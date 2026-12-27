# Pizarra - Flow Builder

A whiteboard for designing data pipelines and practising data architecture questions. It runs entirely in your browser:
no server, no account, nothing sent anywhere.

[Léeme en español](README.es.md)

![A batch pipeline drawn in Pizarra](docs/screenshot.png)

## Run it

You need Node.js 24 or later, or 22.13 and later 22.x.

```bash
git clone https://github.com/roddesiqueira/pizarra-flow-builder.git
cd pizarra-flow-builder
npm install
npm run dev      # http://localhost:5199
```

`npm test` runs the tests and `npm run build` creates a static site in `dist/`.

## What it does

**Draw**
- Components grouped by what they do: generic ones first, then the Databricks ones. Add them from the left panel, the **Pipeline** menu, keys `1`–`6`, `/`, a right click, or by dropping an arrow on empty space.
- Arrows for batch, streaming and control. They go around components in their way, with right angles or curves.
- Zones, notes, multi-line descriptions, and three shapes for each component.
- **Replace** (`R`) swaps a component for another and keeps its arrows and everything you wrote. Dropping one from the left panel or the **Pipeline** menu on top of another offers the same.
- Tidy layout, alignment guides, and colours for the bronze, silver and gold layers.

**Think it through**
- Record decisions on components, arrows and zones, such as how data is loaded or how long it is kept.
- A checklist shows which decisions are missing and takes you to them.
- The volume calculator turns events and their size into MB/s, TB a day and TB a year.
- Practice prompts, notes and a timer.

**Explain it**
- **Follow the data** (`F`) highlights everything before and after a component.
- **Stages** keep earlier versions of a design next to the current one.
- **Present** (`P`) hides the panels and walks through the board zone by zone.
- Export to PNG, or to JSON that you can open again.

Click the **?** button in the top bar for all the shortcuts. On Windows and Linux, Ctrl takes the place of ⌘.

## Where your boards are

In your browser's `localStorage`, for that address and that browser only. Clearing the browser's data deletes them, so
export to JSON anything you want to keep.

## Code

| File | What is in it |
| --- | --- |
| `src/model.ts` | Types, component catalogue, options for each decision, file reading |
| `src/store.ts` | State, undo, autosave |
| `src/layout.ts` | Tidy and align |
| `src/replace.ts` | What is kept when a component is replaced |
| `src/elbow.ts`, `src/route.ts` | Arrow paths |
| `src/review.ts` | What the checklist asks of each component |
| `src/walk.ts` | Presenting order and following the data |
| `src/volume.ts` | Volume calculator |
| `src/prompts.ts` | Practice prompts |
| `src/styles.css` | Colours (top of the file) and appearance |

To add components or decision options, edit the lists in `src/model.ts`.

## Credits

Built with [React Flow](https://reactflow.dev). Third-party material is listed in [NOTICE.md](NOTICE.md). Not affiliated
with Databricks.

## License

[MIT](LICENSE). It does not cover the Databricks icons in `src/databricks-icons.ts`, or the Databricks name and logo:
see [NOTICE.md](NOTICE.md).

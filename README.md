# Mathdoku Interactive Solver

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![License](https://img.shields.io/github/license/mnaoumov/mathdoku-interactive-solver)](https://github.com/mnaoumov/mathdoku-interactive-solver/blob/main/LICENSE)

Solve [Mathdoku](https://www.mathdoku.com/) puzzles step by step, and present each solve as slides. Each deduction comes with a note a person can check by eye.

It runs in three steps, from a YAML puzzle spec. [`mathdoku-ocr`](https://github.com/mnaoumov/mathdoku-ocr) writes that spec from a puzzle screenshot, or you can write it by hand.

1. The solver turns the spec into a solution YAML and records every step it can deduce.
2. A browser app lets you add steps by hand and replays the whole solve as [Reveal.js](https://revealjs.com/) slides.
3. Export writes the slides to one HTML file that you can present, record or archive.

## Prerequisites

1. [Node.js](https://nodejs.org/) with npm.

## Setup

```bash
npm install
```

## Usage

### 1. Get a puzzle spec

Read a screenshot with [`mathdoku-ocr`](https://github.com/mnaoumov/mathdoku-ocr), which writes `screenshot.yaml`, or write the spec by hand (see [Puzzle YAML](#puzzle-yaml)).

### 2. Create the solution

```bash
npm run init-solution -- screenshot.yaml
```

This writes `screenshot.solution.yaml` next to the puzzle. It first checks the spec. It warns when the cages do not cover every cell exactly once, or when the puzzle has no solution or more than one. Either one usually means the OCR misread a cage. Then it fills in the candidates and applies every automated strategy until none makes progress.

### 3. Solve in the browser

```bash
npm run edit-solution -- screenshot.solution.yaml
```

This starts a local dev server and opens the app in your browser. The app replays the recorded steps as slides. To add a step:

1. Press **E**, or click **Edit**, to open the edit panel.
2. Click cells on the grid to select them. Clicking a row or column label, or a cage label, selects all of its cells.
3. Choose an operation: **Candidates** sets a cell's candidates, **Strike** eliminates candidates, and **Set Value** sets a cell's value.
4. Pick the digits, click **Add to Queue**, and repeat for other cells if needed.
5. Click **Submit**.

Each step makes two slides: one that shows the changes in green, and one that applies them. After every step the automated strategies run again. **Ctrl+Z** (or **Undo**) undoes the last step, and **Home** and **End** jump to the first and the last slide. You can edit the note of each step in the notes panel beside the grid.

The app saves every change back to the solution YAML file.

### 4. Export the presentation

```bash
npm run export-html -- screenshot.solution.yaml
```

This writes `screenshot.html`, one HTML file with every slide and its notes. It loads Reveal.js from a CDN.

## Puzzle YAML

```yaml
size: 5
difficulty: 3
hasOperators: true
cages:
- cells: [A1, B1, B2]
  value: 7
  op: +
- cells: [C1, D1]
  value: 2
  op: /
```

- `size`: the grid size, from 4 to 9.
- `difficulty`: the difficulty rating, shown on the slides.
- `hasOperators`: whether the puzzle shows its operators. When it is `false`, leave `op` out and the solver works out each cage's operator.
- `cages`: the cages, each with its cells, its target value and its operator (`+`, `-`, `x` or `/`).
- `title` and `meta` (optional): the slide title and subtitle. The defaults are `#Mathdoku <file name>` and a line built from the size, the difficulty and the operators.

A cell is named by its column letter and row number, so `A1` is column A, row 1.

[`puzzle.schema.json`](puzzle.schema.json) is the written contract for this format, as a JSON Schema. Its canonical copy lives in `mathdoku-ocr`, and this copy must stay identical. The tests check every sample in `samples/` against it, and parse each one. The samples are copies of the OCR's test fixtures.

The solution YAML holds this puzzle under `puzzle:` and every step under `steps:`. [`AGENTS.md`](AGENTS.md) describes its format.

## Development

```bash
npm test          # unit tests (vitest)
npm run check     # spellcheck, lint, format check and type check
npm run build     # production build of the browser app to dist/
```

## Project structure

```
puzzle.schema.json JSON Schema of the puzzle YAML (copy of mathdoku-ocr's)
samples/           Puzzle specs shared with mathdoku-ocr
scripts/           CLI entry points: init-solution, edit-solution, export-html, build
src/Puzzle.ts      Puzzle model and the strategy loop
src/strategies/    Solving strategies, one per file
src/SvgRenderer.ts SVG slide rendering
src/app/           Browser app: Reveal.js deck, edit panel, auto-save, export
__tests__/         Unit tests
```

## See also

| Tool | Features | How Mathdoku Interactive Solver differs |
| --- | --- | --- |
| [`anydoku-sudoku-solver`](https://github.com/MarcoVad/anydoku-sudoku-solver) | Console solver for many Sudoku types, Calcudoku included; deduction first, then guessing | Covers Mathdoku only; adds: screenshot OCR (through mathdoku-ocr), an explanation per step, slides; omits: other Sudoku types, guessing |
| [`calcudoku`](https://github.com/orottier/calcudoku) | Reads a Calcudoku from an image with OpenCV and Tesseract; solves it | Same input; adds: grid size detection, an explanation per step, interactive solving, slides |
| [`Calcudoku`](https://github.com/sen-ltd/calcudoku) | Browser game; generated puzzles; hints from a ladder of techniques; hidden operators | Solves puzzles from screenshots instead of generated ones; adds: an explanation per step, slides; omits: puzzle generation, trying out a value |
| [`Gauguin`](https://gauguin.app/) | Android game with generated calculation grids | Solves and presents puzzles instead of a game to play; omits: puzzle generation, mobile app |
| [`KenKen Solver`](https://www.cachesleuth.com/kenken.html) (CacheSleuth) | Solves by backtracking, 3 x 3 to 7 x 7; reports a puzzle with several solutions; share link | Solves by logic instead of backtracking; adds: screenshot OCR (through mathdoku-ocr), an explanation per step, grids up to 9 x 9, slides; omits: the check for several solutions, share link |
| [`KenKen Solver`](https://billabob.github.io/kenkensolver/kenkensolver.html) (billabob) | Solves and rates puzzles step by step; hints; batch mode; puzzle import; more operations, such as modulus | Same goal of solving by logic; adds: screenshot OCR (through mathdoku-ocr), manual steps with notes, slides; omits: rating, batch mode, the extra operations |
| [`KenKen Solver`](https://www.sudokuwiki.org/KenKen6x6.aspx) (SudokuWiki) | Solves 6 x 6 puzzles step by step; a long list of techniques, up to forcing chains | Same goal of solving by logic; adds: grids from 4 x 4 to 9 x 9, unknown operators, screenshot OCR (through mathdoku-ocr), slides; omits: chains |
| [`kenken.gg`](https://kenken.gg/) | Solves puzzles in the browser; reads a puzzle from a photo | Explains each step instead of giving the answer; reads screenshots, not photos; adds: slides |
| [`kenken-solver`](https://github.com/vivaansinghvi07/kenken-solver) | Reads a puzzle from an image; solves it by backtracking; writes the answer onto the image | Same input; adds: an explanation per step, interactive solving, slides; omits: writing on the original image |
| [`Mathdoku OCR`](https://github.com/mnaoumov/mathdoku-ocr) (my tool) | Reads a puzzle screenshot into the YAML puzzle spec | Solves the spec that it writes; omits: reading screenshots
| [`Mathdoku Online Calculator`](https://github.com/mnaoumov/mathdoku-online-calculator) (my tool) | Lists every number combination for one cage; possible values per cell | Solves whole puzzles instead of one cage; omits: the list of combinations for any cage shape |

Last searched for similar tools on 2026-12-03.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/mathdoku-interactive-solver/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/mathdoku-interactive-solver/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the version you used and your operating system.

## License

[MIT](LICENSE)

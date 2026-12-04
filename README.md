# Mathdoku OCR Slides Generator

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![License](https://img.shields.io/github/license/mnaoumov/mathdoku-ocr-slides-generator)](https://github.com/mnaoumov/mathdoku-ocr-slides-generator/blob/main/LICENSE)

Solve [Mathdoku](https://www.mathdoku.com/) puzzles step by step, and turn each solve into a slide presentation. Each deduction comes with a note a person can check by eye.

It runs in three steps:

1. OCR reads a puzzle screenshot into a YAML puzzle spec.
2. The solver turns the spec into a solution YAML and records every step it can deduce. A browser app lets you add steps by hand and replays the whole solve as [Reveal.js](https://revealjs.com/) slides.
3. Export writes the slides to one HTML file that you can present, record or archive.

## Prerequisites

1. [Node.js](https://nodejs.org/) with npm, for the solver, the browser app and the export.
2. [uv](https://docs.astral.sh/uv/) and Python 3.10 or later, for the OCR.
3. [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) on the `PATH`, for the OCR.

## Setup

```bash
npm install
```

The OCR has its own Python project in `ocr-python/`. `uv run` installs its dependencies on first use.

## Usage

### 1. OCR a puzzle screenshot

```bash
uv run --project ocr-python python ocr-python/ocr_mathdoku.py screenshot.png
```

This writes `screenshot.yaml` next to the image. It holds the grid size, the cages, and whether the puzzle shows operators. Pass `--debug` to save debug images. The OCR leaves `difficulty: '?'` for you to fill in.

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

The solution YAML holds this puzzle under `puzzle:` and every step under `steps:`. [`AGENTS.md`](AGENTS.md) describes its format.

## Development

```bash
npm test          # unit tests (vitest)
npm run check     # spellcheck, lint, format check and type check
npm run build     # production build of the browser app to dist/
```

The OCR tests run with `uv run pytest` from `ocr-python/`. Their fixtures, screenshots with their expected YAML, are in `ocr-python/tests/fixtures/`.

## Project structure

```
ocr-python/        Screenshot -> puzzle YAML (OpenCV + Tesseract), with its tests and fixtures
scripts/           CLI entry points: init-solution, edit-solution, export-html, build
src/Puzzle.ts      Puzzle model and the strategy loop
src/strategies/    Solving strategies, one per file
src/SvgRenderer.ts SVG slide rendering
src/app/           Browser app: Reveal.js deck, edit panel, auto-save, export
__tests__/         Unit tests
```

## See also

| Tool | Features | How Mathdoku OCR Slides Generator differs |
| --- | --- | --- |
| [`anydoku-sudoku-solver`](https://github.com/MarcoVad/anydoku-sudoku-solver) | Console solver for many Sudoku types, Calcudoku included; deduction first, then guessing | Covers Mathdoku only; adds: screenshot OCR, an explanation per step, slides; omits: other Sudoku types, guessing |
| [`calcudoku`](https://github.com/orottier/calcudoku) | Reads a Calcudoku from an image with OpenCV and Tesseract; solves it | Same input; adds: grid size detection, an explanation per step, interactive solving, slides |
| [`Calcudoku`](https://github.com/sen-ltd/calcudoku) | Browser game; generated puzzles; hints from a ladder of techniques; hidden operators | Solves puzzles from screenshots instead of generated ones; adds: an explanation per step, slides; omits: puzzle generation, trying out a value |
| [`Gauguin`](https://gauguin.app/) | Android game with generated calculation grids | Solves and presents puzzles instead of a game to play; omits: puzzle generation, mobile app |
| [`KenKen Solver`](https://www.cachesleuth.com/kenken.html) (CacheSleuth) | Solves by backtracking, 3 x 3 to 7 x 7; reports a puzzle with several solutions; share link | Solves by logic instead of backtracking; adds: screenshot OCR, an explanation per step, grids up to 9 x 9, slides; omits: the check for several solutions, share link |
| [`KenKen Solver`](https://billabob.github.io/kenkensolver/kenkensolver.html) (billabob) | Solves and rates puzzles step by step; hints; batch mode; puzzle import; more operations, such as modulus | Same goal of solving by logic; adds: screenshot OCR, manual steps with notes, slides; omits: rating, batch mode, the extra operations |
| [`KenKen Solver`](https://www.sudokuwiki.org/KenKen6x6.aspx) (SudokuWiki) | Solves 6 x 6 puzzles step by step; a long list of techniques, up to forcing chains | Same goal of solving by logic; adds: grids from 4 x 4 to 9 x 9, unknown operators, screenshot OCR, slides; omits: chains |
| [`kenken.gg`](https://kenken.gg/) | Solves puzzles in the browser; reads a puzzle from a photo | Explains each step instead of giving the answer; reads screenshots, not photos; adds: slides |
| [`kenken-solver`](https://github.com/vivaansinghvi07/kenken-solver) | Reads a puzzle from an image; solves it by backtracking; writes the answer onto the image | Same input; adds: an explanation per step, interactive solving, slides; omits: writing on the original image |
| [`Mathdoku Online Calculator`](https://github.com/mnaoumov/mathdoku-online-calculator) (my tool) | Lists every number combination for one cage; possible values per cell | Solves whole puzzles instead of one cage; omits: the list of combinations for any cage shape |

Last searched for similar tools on 2026-12-03.

## Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/mathdoku-ocr-slides-generator/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/mathdoku-ocr-slides-generator/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the version you used and your operating system.

## License

[MIT](LICENSE)

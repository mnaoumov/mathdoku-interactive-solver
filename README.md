# Mathdoku OCR + Google Slides Generator

Generate interactive Google Slides presentations for [Mathdoku](https://www.mathdoku.com/) puzzles, with Apps Script for step-by-step solving.

## Prerequisites

- Python 3.10+
- [uv](https://docs.astral.sh/uv/) (package manager)
- [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) (for screenshot OCR)

## Setup

```bash
uv sync
```

### Google Cloud Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project (or select an existing one)
3. Enable APIs: **Google Slides API**, **Google Drive API**, **Apps Script API**
4. Go to **APIs & Services > OAuth consent screen**, configure it (External, add your email as test user)
5. Go to **APIs & Services > Credentials**, create an **OAuth 2.0 Client ID** (Desktop app)
6. Download the JSON and save it as `credentials.json` in this directory

On first run, the script opens a browser to authorize. The token is cached in `token.json`.

## Usage

### 1. OCR a puzzle screenshot

```bash
uv run ocr_mathdoku.py screenshot.png
```

Outputs `screenshot.yaml` with puzzle structure (grid size, cages, whether operators are shown).

### 2. Generate a Google Slides presentation

```bash
uv run make_mathdoku_slides.py puzzle.yaml
```

Creates a Google Slides presentation named after the YAML file, binds the Apps Script solver, embeds the puzzle data, and prints the URL.

### 3. Solve in Google Slides

Open the presentation URL. Click **Mathdoku > Init** once; it will request the permissions it needs, build the puzzle grid, then remove itself from the menu. After that, use the **Mathdoku** menu:

#### Enter

Opens a dialog with two fields:
- **Cells**: Space-separated cell references (e.g., `A1 B2 C3`), or `@A1` to select all cells in a cage
- **Operations**: What to do with those cells:
  - `=N` - Set the cell's final value (single cell only)
  - `digits` - Set candidates (e.g., `123` sets 1, 2, 3)
  - `-digits` - Mark candidates for removal (e.g., `-45` crosses out 4 and 5)

All changes appear in **green** to indicate they are pending.

#### MakeNextSlide

Duplicates the current slide and finalizes all green changes:
- Green values become the normal gray color
- Green candidates become the normal dark red color
- Green strikethrough candidates are removed

This creates a step-by-step solving history where each slide is one logical step.

## YAML Spec Format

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

- `size`: Grid dimension (4-9)
- `difficulty`: Difficulty rating (set by user after OCR)
- `hasOperators`: Whether operation symbols are shown on cages
- `cages`: List of cages, each with cell references, target value, and operation (`+`, `-`, `x`, `/`)

Cell references use column letter + row number (e.g., `A1` = column A, row 1).

## Project Structure

```
make_mathdoku_slides.py        # YAML -> Google Slides generator (thin wrapper)
ocr_mathdoku.py                # Screenshot -> YAML OCR
apps-script/                   # Bound Apps Script files
  Code.gs                      # Menu, helpers, importPuzzle (grid generation)
  Enter.gs                     # Enter command
  MakeNextSlide.gs             # MakeNextSlide command
  EnterDialog.html             # Enter dialog UI
  appsscript.json              # Apps Script manifest
tests/fixtures/                # Test YAML specs and screenshots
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
| [`KenKen Solver`](https://www.sudokuwiki.org/KenKen6x6.aspx) (SudokuWiki) | Solves 6 x 6 puzzles step by step; a long list of techniques, up to forcing chains | Same goal of solving by logic; adds: grids from 4 x 4 to 9 x 9, unknown operators, screenshot OCR, slides; omits: chains, the product and parity rules |
| [`kenken.gg`](https://kenken.gg/) | Solves puzzles in the browser; reads a puzzle from a photo | Explains each step instead of giving the answer; reads screenshots, not photos; adds: slides |
| [`kenken-solver`](https://github.com/vivaansinghvi07/kenken-solver) | Reads a puzzle from an image; solves it by backtracking; writes the answer onto the image | Same input; adds: an explanation per step, interactive solving, slides; omits: writing on the original image |
| [`Mathdoku Online Calculator`](https://github.com/mnaoumov/mathdoku-online-calculator) (my tool) | Lists every number combination for one cage; possible values per cell | Solves whole puzzles instead of one cage; omits: the list of combinations for any cage shape |

Last searched for similar tools on 2026-12-03.

## Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/mathdoku-ocr-slides-generator/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/mathdoku-ocr-slides-generator/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the version you used and your operating system.

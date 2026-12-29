import type { Cell } from '../Puzzle.ts';
import type { PuzzleRenderer } from '../Puzzle.ts';

export abstract class CellChange {
  public readonly cell: Cell;

  protected constructor(cell: Cell) {
    this.cell = cell;
  }

  public abstract applyToModel(): void;
  public abstract renderPending(renderer: PuzzleRenderer): void;
}

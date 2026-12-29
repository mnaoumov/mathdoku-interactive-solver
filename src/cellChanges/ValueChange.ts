import type { Cell } from '../Puzzle.ts';
import type { PuzzleRenderer } from '../Puzzle.ts';

import { CellChange } from './CellChange.ts';

export class ValueChange extends CellChange {
  public readonly value: number;

  public constructor(cell: Cell, value: number) {
    super(cell);
    this.value = value;
  }

  public applyToModel(): void {
    this.cell.setValue(this.value);
    this.cell.clearCandidates();
  }

  public renderPending(renderer: PuzzleRenderer): void {
    renderer.renderPendingValue(this);
  }
}

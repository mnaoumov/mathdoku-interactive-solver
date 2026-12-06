import {
  describe,
  expect,
  it
} from 'vitest';

import type { CageRaw } from '../../src/Puzzle.ts';

import { CandidatesStrikethrough } from '../../src/cellChanges/CandidatesStrikethrough.ts';
import { ValueChange } from '../../src/cellChanges/ValueChange.ts';
import { Operator } from '../../src/Puzzle.ts';
import { InniesOutiesProductStrategy } from '../../src/strategies/InniesOutiesProductStrategy.ts';
import {
  ensureInstanceOf,
  ensureNonNullable
} from '../../src/typeGuards.ts';
import {
  createTestPuzzle,
  fillRemainingCells
} from '../puzzleTestHelper.ts';

const RANDOM_TEST_TIMEOUT_MS = 60_000;
const SIZE = 6;

function createPuzzle(cages: readonly CageRaw[], puzzleSize = SIZE, fill = true): ReturnType<typeof createTestPuzzle> {
  const puzzle = createTestPuzzle({ cages: fill ? fillRemainingCells(cages, puzzleSize) : cages, hasOperators: true, puzzleSize });
  for (const cell of puzzle.cells) {
    cell.setCandidates(Array.from({ length: puzzleSize }, (_, i) => i + 1));
  }
  return puzzle;
}

function eliminated(puzzle: ReturnType<typeof createTestPuzzle>): Record<string, readonly number[]> {
  const group = new InniesOutiesProductStrategy().tryApply(puzzle)?.changeGroups[0];
  const entries = (group?.changes ?? []).filter((c) => c instanceof CandidatesStrikethrough).map((c) => [c.cell.ref, c.values] as const);
  return Object.fromEntries(entries);
}

describe('InniesOutiesProductStrategy', () => {
  const strategy = new InniesOutiesProductStrategy();

  it('has correct name', () => {
    expect(strategy.name).toBe('Innies/Outies product');
  });

  it('sets the single cell that is left', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'B1', 'C1'], operator: Operator.Times, value: 6 },
      { cells: ['D1', 'E1'], operator: Operator.Times, value: 24 },
      { cells: ['F1', 'F2'], operator: Operator.Plus, value: 8 }
    ]);
    const group = ensureNonNullable(ensureNonNullable(strategy.tryApply(puzzle)).changeGroups[0]);
    const change = ensureNonNullable(group.changes[0]);
    expect(change).toBeInstanceOf(ValueChange);
    expect(change.cell.ref).toBe('F1');
    expect(ensureInstanceOf(change, ValueChange).value).toBe(5);
    expect(group.reason).toBe('Row 1 720/(6@A1 x 24@D1)=5 (F1)');
  });

  it('eliminates candidates that do not divide the remaining product', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'B1', 'C1'], operator: Operator.Times, value: 18 },
      { cells: ['D1', 'D2'], operator: Operator.Plus, value: 8 },
      { cells: ['E1', 'E2'], operator: Operator.Plus, value: 8 },
      { cells: ['F1', 'F2'], operator: Operator.Plus, value: 8 }
    ]);
    expect(eliminated(puzzle)).toEqual({ D1: [3, 6], E1: [3, 6], F1: [3, 6] });
    expect(strategy.tryApply(puzzle)?.details).toBe('Row 1 720/18@A1=40 (D1 E1 F1): 3, 6 don\'t divide 40');
  });

  it('keeps the clue of a whole cage among the remaining cells of two rows', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'A2', 'B1', 'B2'], operator: Operator.Times, value: 24 },
      { cells: ['C1', 'C2', 'D1'], operator: Operator.Times, value: 48 },
      { cells: ['D2', 'E1', 'E2'], operator: Operator.Times, value: 25 },
      { cells: ['F1', 'F2'], operator: Operator.Divide, value: 2 }
    ]);
    expect(eliminated(puzzle)).toEqual({ F1: [4, 5], F2: [4, 5] });
    puzzle.getCell('F1').setCandidates([1, 2, 3, 6]);
    puzzle.getCell('F2').setCandidates([1, 2, 3, 6]);
    expect(eliminated(puzzle)).toEqual({ F1: [1, 2], F2: [1, 2] });
    expect(strategy.tryApply(puzzle)?.details).toBe('Rows 1-2 720^2/(24@A1 x 48@C1 x 25@E1)=18 (F1 F2): only {36}');
  });
  it('uses solved outside cells, locked sets and single-combination cages', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'A2'], operator: Operator.Times, value: 10 },
      { cells: ['B1', 'C1'], operator: Operator.Minus, value: 5 },
      { cells: ['D1', 'D2'], operator: Operator.Plus, value: 8 },
      { cells: ['E1', 'E2'], operator: Operator.Plus, value: 8 },
      { cells: ['F1', 'F2'], operator: Operator.Plus, value: 8 }
    ]);
    puzzle.getCell('A2').setValue(2);
    puzzle.getCell('D1').setCandidates([2, 4]);
    puzzle.getCell('E1').setCandidates([2, 4]);
    expect(strategy.tryApply(puzzle)?.details).toBe('Row 1 720/(5@A1 x 6@B1 x 8@(D1 E1))=3 (F1)');
  });

  it('finds the outside product', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'B1', 'C1', 'D1'], operator: Operator.Times, value: 120 },
      { cells: ['E1', 'F1', 'F2'], operator: Operator.Times, value: 30 }
    ]);
    puzzle.getCell('E1').setCandidates([1, 6]);
    puzzle.getCell('F1').setCandidates([1, 6, 2]);
    expect(strategy.tryApply(puzzle)?.details).toBe('Row 1 720/120@A1=6 (E1 F1): only {16}');
    puzzle.getCell('F1').setCandidates([1, 2, 3, 6]);
    puzzle.getCell('E1').setCandidates([1, 2, 3, 6]);
    expect(strategy.tryApply(puzzle)?.details).toBe('Row 1 720/120@A1=6 (E1 F1), outside 30/6=5 (F2)');
  });

  it('works on columns', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'A2', 'A3'], operator: Operator.Times, value: 6 },
      { cells: ['A4', 'A5'], operator: Operator.Times, value: 24 },
      { cells: ['A6', 'B6'], operator: Operator.Plus, value: 8 }
    ]);
    expect(strategy.tryApply(puzzle)?.details).toBe('Column A 720/(6@A1 x 24@A4)=5 (A6)');
  });

  it('does nothing when no product is known', () => {
    const plain = createTestPuzzle({
      cages: [1, 2, 3, 4, 5, 6].flatMap((row) =>
        [['A', 'B'], ['C', 'D'], ['E', 'F']].map((pair) => ({ cells: pair.map((column) => `${column}${String(row)}`), operator: Operator.Plus, value: 7 }))
      ),
      hasOperators: true,
      puzzleSize: SIZE
    });
    for (const cell of plain.cells) {
      cell.setCandidates([1, 2, 3, 4, 5, 6]);
    }
    expect(strategy.tryApply(plain)).toBeNull();
  });

  it('never removes a solution value from random puzzles', () => {
    let stepCount = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const random = createRandom(seed);
      const size = 4 + seed % 6;
      const { cages, solution } = createRandomPuzzle(size, random);
      const puzzle = createPuzzle(cages, size, false);
      // Thin the candidates at random, as other strategies would
      for (const cell of puzzle.cells) {
        const answer = ensureNonNullable(solution.get(cell.ref));
        cell.setCandidates(cell.getCandidates().filter((v) => v === answer || random() < 0.5));
      }
      for (let result = strategy.tryApply(puzzle); result; result = strategy.tryApply(puzzle)) {
        stepCount++;
        for (const change of result.changeGroups.flatMap((g) => g.changes)) {
          const answer = ensureNonNullable(solution.get(change.cell.ref));
          if (change instanceof ValueChange) {
            expect(change.value, result.details).toBe(answer);
          } else if (change instanceof CandidatesStrikethrough && !change.cell.isSolved) {
            expect(change.values, result.details).not.toContain(answer);
          }
          change.applyToModel();
        }
      }
    }
    expect(stepCount).toBeGreaterThan(200);
  }, RANDOM_TEST_TIMEOUT_MS);
});

function createCage(cells: string[], solution: ReadonlyMap<string, number>, random: () => number): CageRaw {
  const values = cells.map((ref) => ensureNonNullable(solution.get(ref)));
  const sum = values.reduce((a, b) => a + b, 0);
  if (cells.length === 1) {
    return { cells, operator: Operator.Exact, value: sum };
  }
  if (random() < 0.7) {
    return { cells, operator: Operator.Times, value: values.reduce((a, b) => a * b, 1) };
  }
  const difference = Math.max(...values) * 2 - sum;
  return cells.length === 2 && random() < 0.5
    ? { cells, operator: Operator.Minus, value: difference }
    : { cells, operator: Operator.Plus, value: sum };
}

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

function createRandomPuzzle(size: number, random: () => number): { cages: CageRaw[]; solution: Map<string, number> } {
  const indexes = Array.from({ length: size }, (_, i) => i);
  function shuffle(): number[] {
    return indexes.map((i) => ({ i, key: random() })).sort((a, b) => a.key - b.key).map(({ i }) => i);
  }
  const [rowOrder, columnOrder, values] = [shuffle(), shuffle(), shuffle()];
  function getRef(row: number, column: number): string {
    return String.fromCharCode(65 + column) + String(row + 1);
  }
  const solution = new Map<string, number>();
  for (const row of indexes) {
    for (const column of indexes) {
      const index = (ensureNonNullable(rowOrder[row]) + ensureNonNullable(columnOrder[column])) % size;
      solution.set(getRef(row, column), ensureNonNullable(values[index]) + 1);
    }
  }

  const free = new Set(solution.keys());
  const cages: CageRaw[] = [];
  for (const row of indexes) {
    for (const column of indexes) {
      if (!free.delete(getRef(row, column))) {
        continue;
      }
      const cells = [getRef(row, column)];
      const right = getRef(row, column + 1);
      const below = getRef(row + 1, column);
      for (const ref of [right, below]) {
        if (random() < 0.6 && free.delete(ref)) {
          cells.push(ref);
        }
      }
      cages.push(createCage(cells, solution, random));
    }
  }
  return { cages, solution };
}

import {
  describe,
  expect,
  it
} from 'vitest';

import type { CageRaw } from '../../src/Puzzle.ts';

import { CandidatesStrikethrough } from '../../src/cellChanges/CandidatesStrikethrough.ts';
import { Operator } from '../../src/Puzzle.ts';
import { ParityStrategy } from '../../src/strategies/ParityStrategy.ts';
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
  const group = new ParityStrategy().tryApply(puzzle)?.changeGroups[0];
  const entries = (group?.changes ?? []).filter((c) => c instanceof CandidatesStrikethrough).map((c) => [c.cell.ref, c.values] as const);
  return Object.fromEntries(entries);
}

describe('ParityStrategy', () => {
  const strategy = new ParityStrategy();

  it('has correct name', () => {
    expect(strategy.name).toBe('Parity');
  });

  it('picks the cage combination of the right parity in one row', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'B1'], operator: Operator.Minus, value: 1 },
      { cells: ['C1', 'D1'], operator: Operator.Minus, value: 1 },
      { cells: ['E1', 'F1'], operator: Operator.Times, value: 12 }
    ]);
    expect(eliminated(puzzle)).toEqual({ E1: [1, 2, 5, 6], F1: [1, 2, 5, 6] });
    expect(strategy.tryApply(puzzle)?.details).toBe('Row 1 sum 21; odd 1-@A1, 1-@C1; so 12x@E1 odd: only {34}');
  });

  it('keeps the candidates of the known parity in a lone cell', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'B1', 'C1'], operator: Operator.Plus, value: 9 },
      { cells: ['D1', 'E1'], operator: Operator.Divide, value: 4 },
      { cells: ['F1', 'F2'], operator: Operator.Times, value: 12 }
    ]);
    expect(eliminated(puzzle)).toEqual({ F1: [2, 4, 6] });
    expect(strategy.tryApply(puzzle)?.details).toBe('Row 1 sum 21; odd 9+@A1, 4/@D1 {14}; so 12x@F1(F1) odd');
  });

  it('uses solved cells, outside cells and locked sets', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'A2'], operator: Operator.Plus, value: 7 },
      { cells: ['B1', 'B2'], operator: Operator.Times, value: 12 },
      { cells: ['C1', 'C2', 'C3'], operator: Operator.Times, value: 24 },
      { cells: ['D1', 'D2', 'D3'], operator: Operator.Times, value: 24 },
      { cells: ['E1', 'E2'], operator: Operator.Times, value: 15 },
      { cells: ['F1', 'F2', 'F3'], operator: Operator.Times, value: 24 }
    ]);
    puzzle.getCell('A2').setCandidates([1, 3]);
    puzzle.getCell('B1').setCandidates([2, 4, 6]);
    puzzle.getCell('C1').setCandidates([1, 4]);
    puzzle.getCell('D1').setCandidates([1, 4]);
    puzzle.getCell('E1').setValue(5);
    expect(strategy.tryApply(puzzle)?.details).toBe(
      'Row 1 sum 21; odd solved cells 5, {14}@(C1 D1); even 7+@A1(A1) with A2 {13}, 12x@B1(B1) {2}{4}{6}; so 24x@F1(F1) odd'
    );
  });

  it('works on two columns', () => {
    const puzzle = createPuzzle([
      { cells: ['A1', 'A2', 'A3', 'B1'], operator: Operator.Plus, value: 15 },
      { cells: ['A5', 'A6', 'B5', 'B6'], operator: Operator.Plus, value: 14 },
      { cells: ['A4', 'B2', 'B3', 'B4'], operator: Operator.Times, value: 72 },
      ...[1, 2, 3, 4, 5, 6].flatMap((row) =>
        [['C', 'D'], ['E', 'F']].map((pair) => ({ cells: pair.map((column) => `${column}${String(row)}`), operator: Operator.Times, value: 12 }))
      )
    ]);
    for (const ref of ['A4', 'B2', 'B3', 'B4']) {
      puzzle.getCell(ref).setCandidates([2, 3, 4, 6]);
    }
    expect(eliminated(puzzle)).toEqual({ A4: [4], B2: [4], B3: [4], B4: [4] });
    expect(strategy.tryApply(puzzle)?.details).toBe('Columns A-B sum 42; odd 15+@A1; even 14+@A5; so 72x@B2 odd: only {2236}');
  });

  it('does nothing when two parts have an unknown parity', () => {
    const puzzle = createPuzzle(
      [1, 2, 3, 4, 5, 6].flatMap((row) =>
        [['A', 'B'], ['C', 'D'], ['E', 'F']].map((pair) => ({ cells: pair.map((column) => `${column}${String(row)}`), operator: Operator.Times, value: 12 }))
      )
    );
    expect(strategy.tryApply(puzzle)).toBeNull();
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
        if (random() < 0.2) {
          cell.clearCandidates();
          cell.setValue(answer);
        }
      }
      for (let result = strategy.tryApply(puzzle); result; result = strategy.tryApply(puzzle)) {
        stepCount++;
        for (const change of result.changeGroups.flatMap((g) => g.changes)) {
          expect(change).toBeInstanceOf(CandidatesStrikethrough);
          expect(ensureInstanceOf(change, CandidatesStrikethrough).values, result.details).not.toContain(solution.get(change.cell.ref));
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
  if (random() < 0.3) {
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

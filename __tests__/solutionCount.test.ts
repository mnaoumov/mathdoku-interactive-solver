import {
  describe,
  expect,
  it
} from 'vitest';

import type { CageRaw } from '../src/Puzzle.ts';

import { Operator } from '../src/Puzzle.ts';
import {
  countSolutions,
  formatSolutionCountWarning,
  SolutionCountStatus
} from '../src/solutionCount.ts';

// Blog34 (7x7) as the screenshot shows it: the A3-A4 cage is 1-.
const BLOG34_CAGES: readonly CageRaw[] = [
  { cells: ['A1', 'A2'], operator: Operator.Minus, value: 1 },
  { cells: ['B1', 'C1', 'C2'], operator: Operator.Times, value: 8 },
  { cells: ['D1', 'D2', 'E2'], operator: Operator.Times, value: 14 },
  { cells: ['E1', 'F1', 'F2'], operator: Operator.Times, value: 84 },
  { cells: ['G1', 'G2', 'G3'], operator: Operator.Times, value: 126 },
  { cells: ['B2', 'B3', 'B4'], operator: Operator.Times, value: 140 },
  { cells: ['A3', 'A4'], operator: Operator.Minus, value: 1 },
  { cells: ['C3', 'C4', 'D4'], operator: Operator.Times, value: 36 },
  { cells: ['D3', 'E3'], operator: Operator.Minus, value: 1 },
  { cells: ['F3', 'F4', 'G4'], operator: Operator.Times, value: 20 },
  { cells: ['E4', 'E5', 'F5'], operator: Operator.Times, value: 6 },
  { cells: ['A5', 'B5', 'A6'], operator: Operator.Times, value: 126 },
  { cells: ['C5', 'C6'], operator: Operator.Minus, value: 1 },
  { cells: ['D5', 'D6'], operator: Operator.Times, value: 12 },
  { cells: ['G5', 'G6'], operator: Operator.Minus, value: 2 },
  { cells: ['B6', 'A7', 'B7'], operator: Operator.Times, value: 12 },
  { cells: ['E6', 'F6', 'F7'], operator: Operator.Times, value: 210 },
  { cells: ['C7', 'D7', 'E7'], operator: Operator.Times, value: 70 },
  { cells: ['G7'], operator: Operator.Exact, value: 1 }
];

const SIZE_7 = 7;
const SIZE_2 = 2;
const SIZE_4 = 4;
const TIME_LIMIT_MS = 5;
const CLOCK_STEP_MS = 1000;

function withA3Cage(value: number): CageRaw[] {
  return BLOG34_CAGES.map((cage) => cage.cells[0] === 'A3' ? { ...cage, value } : cage);
}

describe('countSolutions', () => {
  it('finds the one solution of a correctly read puzzle', () => {
    const result = countSolutions({ cages: BLOG34_CAGES, puzzleSize: SIZE_7 });
    expect(result.status).toBe(SolutionCountStatus.Unique);
    expect(result.solutions).toHaveLength(1);
    expect(formatSolutionCountWarning(result, SIZE_7)).toBeNull();
  });

  it('reports no solution for a misread cage', () => {
    // The OCR fixture read the 1- cage as 4-.
    const result = countSolutions({ cages: withA3Cage(4), puzzleSize: SIZE_7 });
    expect(result.status).toBe(SolutionCountStatus.None);
    expect(formatSolutionCountWarning(result, SIZE_7)).toContain('no solution');
  });

  it('stops at two solutions and shows both', () => {
    // A 2x2 Latin square without cage information has exactly two solutions.
    const cages: CageRaw[] = [
      { cells: ['A1', 'B1'], operator: Operator.Plus, value: 3 },
      { cells: ['A2', 'B2'], operator: Operator.Plus, value: 3 }
    ];
    const result = countSolutions({ cages, puzzleSize: SIZE_2 });
    expect(result.status).toBe(SolutionCountStatus.Multiple);
    expect(result.solutions).toEqual([[1, 2, 2, 1], [2, 1, 1, 2]]);
    expect(formatSolutionCountWarning(result, SIZE_2)).toBe(
      [
        'WARNING: the puzzle has more than one solution. A cage may be misread; check the puzzle YAML against the screenshot.',
        'Two of the solutions:',
        '  1 2',
        '  2 1',
        '',
        '  2 1',
        '  1 2'
      ].join('\n')
    );
  });

  it('tries every operator for a cage without one', () => {
    const cages: CageRaw[] = [
      { cells: ['A1', 'B1'], operator: Operator.Unknown, value: 2 },
      { cells: ['A2', 'B2'], operator: Operator.Unknown, value: 2 }
    ];
    // Without an operator, {1,2} still makes 2 by x and by /, so both Latin squares remain.
    expect(countSolutions({ cages, puzzleSize: SIZE_2 }).status).toBe(SolutionCountStatus.Multiple);
  });

  it('reports cages that leave a cell uncovered or cover it twice', () => {
    const uncovered: CageRaw[] = [{ cells: ['A1', 'B1'], operator: Operator.Plus, value: 3 }];
    const result = countSolutions({ cages: uncovered, puzzleSize: SIZE_2 });
    expect(result.status).toBe(SolutionCountStatus.InvalidLayout);
    expect(formatSolutionCountWarning(result, SIZE_2)).toContain('exactly once');

    const twice: CageRaw[] = [
      { cells: ['A1', 'B1'], operator: Operator.Plus, value: 3 },
      { cells: ['B1', 'A2', 'B2'], operator: Operator.Plus, value: 4 }
    ];
    expect(countSolutions({ cages: twice, puzzleSize: SIZE_2 }).status).toBe(SolutionCountStatus.InvalidLayout);
  });

  it('rejects a cell outside the grid', () => {
    const cages: CageRaw[] = [{ cells: ['A1', 'C1'], operator: Operator.Plus, value: 3 }];
    expect(() => countSolutions({ cages, puzzleSize: SIZE_2 })).toThrow('outside');
  });

  it('gives up at the time limit', () => {
    let clock = 0;
    const cages: CageRaw[] = [];
    for (let row = 1; row <= SIZE_4; row++) {
      cages.push({ cells: ['A', 'B', 'C', 'D'].map((column) => `${column}${String(row)}`), operator: Operator.Plus, value: 10 });
    }
    const result = countSolutions({
      cages,
      now: () => {
        clock += CLOCK_STEP_MS;
        return clock;
      },
      puzzleSize: SIZE_4,
      timeLimitMs: TIME_LIMIT_MS
    });
    expect(result.status).toBe(SolutionCountStatus.TimedOut);
    expect(formatSolutionCountWarning(result, SIZE_4)).toContain('gave up');
  });
});

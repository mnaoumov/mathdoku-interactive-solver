/**
 * Counts a puzzle's solutions, up to two, by a bounded backtracking search.
 *
 * This is a quick check only. It never touches a Puzzle, never eliminates candidates and never adds slides,
 * so the Traceability Rule is not involved: its only output is a warning that the puzzle spec itself
 * (usually a cage misread by OCR) has no solution or more than one.
 */

import type { CageRaw } from './Puzzle.ts';

import { evaluateTuple } from './combinatorics.ts';
import { parseCellRef } from './parsers.ts';
import { Operator } from './Puzzle.ts';
import { ensureNonNullable } from './typeGuards.ts';

export const SolutionCountStatus = {
  InvalidLayout: 'invalidLayout',
  Multiple: 'multiple',
  None: 'none',
  TimedOut: 'timedOut',
  Unique: 'unique'
} as const;

export interface CountSolutionsParams {
  readonly cages: readonly CageRaw[];
  /** Clock used for the time limit; injectable for tests. */
  readonly now?: () => number;
  readonly puzzleSize: number;
  readonly timeLimitMs?: number;
}

export interface SolutionCountResult {
  readonly elapsedMs: number;
  /** The solutions found, at most two; each is a row-major array of values. */
  readonly solutions: readonly (readonly number[])[];
  readonly status: SolutionCountStatus;
}

export type SolutionCountStatus = (typeof SolutionCountStatus)[keyof typeof SolutionCountStatus];

interface CageSearchData {
  readonly cellIndices: readonly number[];
  readonly columns: readonly number[];
  readonly rows: readonly number[];
  readonly tuples: readonly (readonly number[])[];
}

const BINARY_CELL_COUNT = 2;
const BINARY_OPERATORS: readonly Operator[] = [Operator.Divide, Operator.Minus, Operator.Plus, Operator.Times];
const DEADLINE_CHECK_INTERVAL = 1024;
const DEFAULT_TIME_LIMIT_MS = 10_000;
const MAX_SOLUTIONS = 2;
const MS_PER_SECOND = 1000;
const MULTI_CELL_OPERATORS: readonly Operator[] = [Operator.Plus, Operator.Times];

class SearchTimedOutError extends Error {}

export function countSolutions(params: CountSolutionsParams): SolutionCountResult {
  const now = params.now ?? Date.now;
  const timeLimitMs = params.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
  const startTime = now();
  const deadline = startTime + timeLimitMs;
  const n = params.puzzleSize;

  let steps = 0;
  function checkDeadline(): void {
    const isCheckStep = steps % DEADLINE_CHECK_INTERVAL === 0;
    steps++;
    if (isCheckStep && now() > deadline) {
      throw new SearchTimedOutError();
    }
  }

  const solutions: number[][] = [];
  const grid: number[] = new Array<number>(n * n).fill(0);
  // Whether a value is already used in a row or column, indexed by usedIndex(house, value).
  const rowUsed = new Array<boolean>(n * (n + 1)).fill(false);
  const columnUsed = new Array<boolean>(n * (n + 1)).fill(false);
  function usedIndex(house: number, value: number): number {
    return house * (n + 1) + value;
  }

  function finish(status: SolutionCountStatus): SolutionCountResult {
    return { elapsedMs: now() - startTime, solutions, status };
  }

  let cages: CageSearchData[];
  try {
    cages = buildCageSearchData(params.cages, n, checkDeadline);
  } catch (e: unknown) {
    if (e instanceof SearchTimedOutError) {
      return finish(SolutionCountStatus.TimedOut);
    }
    throw e;
  }

  if (!coversGridExactlyOnce(cages, n)) {
    return finish(SolutionCountStatus.InvalidLayout);
  }

  const placed = new Array<boolean>(cages.length).fill(false);

  function isCompatible(cage: CageSearchData, tuple: readonly number[]): boolean {
    for (let i = 0; i < tuple.length; i++) {
      const value = ensureNonNullable(tuple[i]);
      if (rowUsed[usedIndex(ensureNonNullable(cage.rows[i]), value)] || columnUsed[usedIndex(ensureNonNullable(cage.columns[i]), value)]) {
        return false;
      }
    }
    return true;
  }

  function setTuple(cage: CageSearchData, tuple: readonly number[], isPlacing: boolean): void {
    for (let i = 0; i < tuple.length; i++) {
      const value = ensureNonNullable(tuple[i]);
      rowUsed[usedIndex(ensureNonNullable(cage.rows[i]), value)] = isPlacing;
      columnUsed[usedIndex(ensureNonNullable(cage.columns[i]), value)] = isPlacing;
      grid[ensureNonNullable(cage.cellIndices[i])] = isPlacing ? value : 0;
    }
  }

  /** Branches on the unplaced cage with the fewest compatible tuples; records a solution when every cage is placed. */
  function search(): void {
    checkDeadline();
    let bestIndex = -1;
    let bestTuples: (readonly number[])[] = [];
    for (let cageIndex = 0; cageIndex < cages.length; cageIndex++) {
      if (placed[cageIndex]) {
        continue;
      }
      const cage = ensureNonNullable(cages[cageIndex]);
      const compatible = cage.tuples.filter((tuple) => isCompatible(cage, tuple));
      if (compatible.length === 0) {
        return;
      }
      if (bestIndex === -1 || compatible.length < bestTuples.length) {
        bestIndex = cageIndex;
        bestTuples = compatible;
      }
    }

    if (bestIndex === -1) {
      solutions.push([...grid]);
      return;
    }

    const cage = ensureNonNullable(cages[bestIndex]);
    placed[bestIndex] = true;
    for (const tuple of bestTuples) {
      setTuple(cage, tuple, true);
      search();
      setTuple(cage, tuple, false);
      if (solutions.length >= MAX_SOLUTIONS) {
        break;
      }
    }
    placed[bestIndex] = false;
  }

  try {
    search();
  } catch (e: unknown) {
    if (e instanceof SearchTimedOutError) {
      return finish(SolutionCountStatus.TimedOut);
    }
    throw e;
  }

  if (solutions.length === 0) {
    return finish(SolutionCountStatus.None);
  }
  return finish(solutions.length === 1 ? SolutionCountStatus.Unique : SolutionCountStatus.Multiple);
}

/**
 * Returns the warning to print for a count, or null when the puzzle has exactly one solution.
 */
export function formatSolutionCountWarning(result: SolutionCountResult, puzzleSize: number): null | string {
  const seconds = (result.elapsedMs / MS_PER_SECOND).toFixed(1);
  switch (result.status) {
    case SolutionCountStatus.InvalidLayout:
      return 'WARNING: the cages do not cover every cell exactly once. Check the puzzle YAML against the screenshot.';
    case SolutionCountStatus.Multiple: {
      const [first, second] = result.solutions;
      return [
        'WARNING: the puzzle has more than one solution. A cage may be misread; check the puzzle YAML against the screenshot.',
        'Two of the solutions:',
        formatGrid(ensureNonNullable(first), puzzleSize),
        '',
        formatGrid(ensureNonNullable(second), puzzleSize)
      ].join('\n');
    }
    case SolutionCountStatus.None:
      return 'WARNING: the puzzle has no solution. A cage may be misread; check the puzzle YAML against the screenshot.';
    case SolutionCountStatus.TimedOut:
      return `Note: the solution count check gave up after ${seconds} s, so the puzzle was not checked for a misread cage.`;
    case SolutionCountStatus.Unique:
      return null;
    default:
      throw new Error(`Unknown solution count status: ${String(result.status)}`);
  }
}

function buildCageSearchData(cages: readonly CageRaw[], n: number, checkDeadline: () => void): CageSearchData[] {
  return cages.map((cage) => {
    const rows: number[] = [];
    const columns: number[] = [];
    const cellIndices: number[] = [];
    for (const ref of cage.cells) {
      const { columnId, rowId } = parseCellRef(ref);
      if (rowId < 1 || rowId > n || columnId < 1 || columnId > n) {
        throw new Error(`Cell ${ref} is outside the ${String(n)}x${String(n)} grid`);
      }
      rows.push(rowId - 1);
      columns.push(columnId - 1);
      cellIndices.push((rowId - 1) * n + columnId - 1);
    }

    const operators = getCandidateOperators(cage);
    const tuples: number[][] = [];
    const tuple: number[] = [];

    function generate(depth: number): void {
      checkDeadline();
      if (depth === rows.length) {
        if (operators.some((operator) => evaluateTuple(tuple, operator) === cage.value)) {
          tuples.push([...tuple]);
        }
        return;
      }
      for (let value = 1; value <= n; value++) {
        if (conflictsWithinCage(depth, value)) {
          continue;
        }
        tuple.push(value);
        generate(depth + 1);
        tuple.pop();
      }
    }

    function conflictsWithinCage(depth: number, value: number): boolean {
      for (let i = 0; i < depth; i++) {
        if (tuple[i] === value && (rows[i] === rows[depth] || columns[i] === columns[depth])) {
          return true;
        }
      }
      return false;
    }

    generate(0);
    return { cellIndices, columns, rows, tuples };
  });
}

function coversGridExactlyOnce(cages: readonly CageSearchData[], n: number): boolean {
  const seen = new Array<boolean>(n * n).fill(false);
  for (const cage of cages) {
    for (const index of cage.cellIndices) {
      if (seen[index]) {
        return false;
      }
      seen[index] = true;
    }
  }
  return seen.every(Boolean);
}

function formatGrid(solution: readonly number[], n: number): string {
  const lines: string[] = [];
  for (let row = 0; row < n; row++) {
    lines.push(`  ${solution.slice(row * n, (row + 1) * n).join(' ')}`);
  }
  return lines.join('\n');
}

function getCandidateOperators(cage: CageRaw): readonly Operator[] {
  if (cage.cells.length === 1) {
    return [Operator.Exact];
  }
  if (cage.operator !== Operator.Unknown && cage.operator !== Operator.Exact) {
    return [cage.operator];
  }
  return cage.cells.length === BINARY_CELL_COUNT ? BINARY_OPERATORS : MULTI_CELL_OPERATORS;
}

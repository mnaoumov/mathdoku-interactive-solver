import type {
  Cage,
  Cell,
  House,
  Puzzle
} from '../Puzzle.ts';
import type {
  ChangeGroup,
  Strategy,
  StrategyResult
} from './Strategy.ts';

import { CandidatesStrikethrough } from '../cellChanges/CandidatesStrikethrough.ts';
import {
  evaluateTuple,
  generateSubsets
} from '../combinatorics.ts';
import {
  HouseType,
  Operator
} from '../Puzzle.ts';
import { ensureNonNullable } from '../typeGuards.ts';
import { getOperatorsForCage } from './cageTupleAnalysis.ts';

const Parity = {
  Even: 'even',
  Odd: 'odd'
} as const;

interface Block {
  readonly cells: ReadonlySet<Cell>;
  readonly label: string;
  readonly sum: number;
}

interface CageParams {
  readonly cage: Cage;
  readonly cells: readonly Cell[];
  readonly puzzleSize: number;
}

interface ConclusionParams {
  readonly block: Block;
  readonly puzzleSize: number;
  readonly remaining: ReadonlySet<Cell>;
  readonly units: readonly Unit[];
}

type GetTuples = (cage: Cage) => null | readonly number[][];

type Parity = (typeof Parity)[keyof typeof Parity];

interface Unit {
  readonly cells: readonly Cell[];
  readonly label: string;
  readonly parity: Parity;
}

/**
 * The sum of a block of adjacent rows or columns is known, so is its parity.
 * When the parity of every part of the block but one is known, the parity of the last part follows.
 */
export class ParityStrategy implements Strategy {
  public readonly name = 'Parity';

  public tryApply(puzzle: Puzzle): null | StrategyResult {
    const tuplesByCage = new Map<Cage, null | readonly number[][]>();

    function getTuples(cage: Cage): null | readonly number[][] {
      let tuples = tuplesByCage.get(cage);
      if (tuples === undefined) {
        tuples = enumerateCageTuples(cage, puzzle.puzzleSize);
        tuplesByCage.set(cage, tuples);
      }
      return tuples;
    }

    for (let lineCount = 1; lineCount <= puzzle.puzzleSize; lineCount++) {
      for (const lines of [puzzle.rows, puzzle.columns]) {
        for (let start = 0; start + lineCount <= lines.length; start++) {
          const block = buildBlock(lines.slice(start, start + lineCount), puzzle.puzzleSize);
          const group = analyzeBlock(block, puzzle, getTuples);
          if (group) {
            return { changeGroups: [group], details: group.reason };
          }
        }
      }
    }
    return null;
  }
}

const LOCKED_PAIR_SIZE = 2;
const LOCKED_TRIPLE_SIZE = 3;
const LOCKED_SET_SIZES = [LOCKED_PAIR_SIZE, LOCKED_TRIPLE_SIZE];
const MAX_COMBINATIONS = 3;
const MAX_ENUMERATED_CELLS = 4;
const PARITY_DIVISOR = 2;

function analyzeBlock(block: Block, puzzle: Puzzle, getTuples: GetTuples): ChangeGroup | null {
  const { puzzleSize } = puzzle;
  const remaining = new Set([...block.cells].filter((c) => !c.isSolved));
  if ([...remaining].some((c) => c.candidateCount === 0)) {
    return null;
  }

  const units: Unit[] = [];
  function take(unit: Unit): void {
    units.push(unit);
    for (const cell of unit.cells) {
      remaining.delete(cell);
    }
  }

  const solvedCells = [...block.cells].filter((c) => c.isSolved);
  if (solvedCells.length > 0) {
    const solvedSum = sum(solvedCells.map((c) => ensureNonNullable(c.value)));
    take({ cells: solvedCells, label: `solved cells ${String(solvedSum)}`, parity: getParity(solvedSum) });
  }

  for (const cage of puzzle.cages) {
    const cells = cage.cells.filter((c) => remaining.has(c));
    const unit = cells.length === 0 ? null : findCageUnit({ cage, cells, puzzleSize }, getTuples);
    if (unit) {
      take(unit);
    }
  }
  const group = concludeParity({ block, puzzleSize, remaining, units }, getTuples);
  if (group) {
    return group;
  }

  for (const cell of [...remaining]) {
    const parity = findCommonParity(cell.getCandidates());
    if (parity) {
      take({ cells: [cell], label: `{${cell.getCandidates().join('')}}@${cell.ref}`, parity });
    }
  }
  takeLockedSets(puzzle, remaining, take);
  return concludeParity({ block, puzzleSize, remaining, units }, getTuples);
}

function buildBlock(lines: readonly House[], puzzleSize: number): Block {
  const first = ensureNonNullable(lines[0]);
  const last = ensureNonNullable(lines[lines.length - 1]);
  const typeLabel = first.type === HouseType.Row ? 'Row' : 'Column';
  let lineSum = 0;
  for (let value = 1; value <= puzzleSize; value++) {
    lineSum += value;
  }
  return {
    cells: new Set(lines.flatMap((line) => line.cells)),
    label: lines.length === 1 ? `${typeLabel} ${first.label}` : `${typeLabel}s ${first.label}-${last.label}`,
    sum: lineSum * lines.length
  };
}

function concludeParity({ block, puzzleSize, remaining, units }: ConclusionParams, getTuples: GetTuples): ChangeGroup | null {
  const cells = [...remaining];
  const cage = cells[0]?.cage;
  if (!cage || units.length === 0 || cells.some((c) => c.cage !== cage)) {
    return null;
  }

  const oddUnits = units.filter((unit) => unit.parity === Parity.Odd);
  const parity = getParity(block.sum - oddUnits.length);
  const lists = [Parity.Odd, Parity.Even].flatMap((listParity) => {
    const labels = units.filter((unit) => unit.parity === listParity).map((unit) => unit.label);
    return labels.length === 0 ? [] : [`${listParity} ${labels.join(', ')}`];
  });
  const explanation = `${block.label} sum ${String(block.sum)}; ${lists.join('; ')}; so ${formatCageCells({ cage, cells, puzzleSize })} ${parity}`;

  if (cells.length === 1) {
    const cell = ensureNonNullable(cells[0]);
    const values = cell.getCandidates().filter((v) => getParity(v) !== parity);
    return values.length === 0 || values.length === cell.candidateCount
      ? null
      : { changes: [new CandidatesStrikethrough(cell, values)], reason: explanation };
  }

  const tuples = projectTuples(cage, cells, getTuples)?.filter((tuple) => getParity(sum(tuple)) === parity);
  if (!tuples || tuples.length === 0) {
    return null;
  }
  const combinations = getCombinations(tuples);
  if (combinations.length > MAX_COMBINATIONS) {
    return null;
  }
  const possibleValues = new Set(tuples.flat());
  const changes = cells.flatMap((cell) => {
    const values = cell.getCandidates().filter((v) => !possibleValues.has(v));
    return values.length === 0 ? [] : [new CandidatesStrikethrough(cell, values)];
  });
  return changes.length === 0 ? null : { changes, reason: `${explanation}: only ${combinations.join(' ')}` };
}

function enumerateCageTuples(cage: Cage, puzzleSize: number): null | readonly number[][] {
  const unsolvedCells = cage.cells.filter((c) => !c.isSolved);
  if (unsolvedCells.length > MAX_ENUMERATED_CELLS || unsolvedCells.some((c) => c.candidateCount === 0)) {
    return null;
  }
  const solvedValues = cage.cells.filter((c) => c.isSolved).map((c) => ensureNonNullable(c.value));
  const operators = getOperatorsForCage(cage, puzzleSize);
  const tuples: number[][] = [];

  function search(tuple: readonly number[]): void {
    const cell = unsolvedCells[tuple.length];
    if (!cell) {
      const values = [...solvedValues, ...tuple];
      if (operators.some((operator) => evaluateTuple(values, operator) === cage.value)) {
        tuples.push([...tuple]);
      }
      return;
    }
    for (const value of cell.getCandidates()) {
      if (!tuple.some((other, i) => other === value && cell.isPeer(ensureNonNullable(unsolvedCells[i])))) {
        search([...tuple, value]);
      }
    }
  }

  search([]);
  return tuples;
}

function findCageUnit(params: CageParams, getTuples: GetTuples): null | Unit {
  const { cage, cells, puzzleSize } = params;
  const label = formatCageCells(params);

  const operators = getOperatorsForCage(cage, puzzleSize);
  // A difference has the same parity as the sum
  if (operators.length > 0 && operators.every((operator) => operator === Operator.Plus || operator === Operator.Minus)) {
    const otherCells = cage.cells.filter((c) => !cells.includes(c));
    const otherParities = otherCells.map((c) => findCommonParity(c.isSolved ? [ensureNonNullable(c.value)] : c.getCandidates()));
    if (!otherParities.includes(null)) {
      const oddCount = otherParities.filter((parity) => parity === Parity.Odd).length;
      const otherLabels = otherCells.filter((c) => !c.isSolved).map((c) => `${c.ref} {${c.getCandidates().join('')}}`);
      return {
        cells,
        label: otherLabels.length === 0 ? label : `${label} with ${otherLabels.join(' ')}`,
        parity: getParity(cage.value - oddCount)
      };
    }
  }

  const tuples = projectTuples(cage, cells, getTuples);
  if (!tuples) {
    return null;
  }
  const parity = findCommonParity(tuples.map((tuple) => sum(tuple)));
  const combinations = getCombinations(tuples);
  return parity && combinations.length <= MAX_COMBINATIONS ? { cells, label: `${label} ${combinations.join('')}`, parity } : null;
}

function findCommonParity(values: readonly number[]): null | Parity {
  const parities = new Set(values.map((value) => getParity(value)));
  const [parity] = parities;
  return parities.size === 1 && parity ? parity : null;
}

function formatCageCells({ cage, cells, puzzleSize }: CageParams): string {
  const operators = getOperatorsForCage(cage, puzzleSize);
  const [operator] = operators;
  const symbol = operators.length === 1 && operator && operator !== Operator.Exact ? operator : '';
  const cageLabel = `${String(cage.value)}${symbol}@${cage.topLeft.ref}`;
  return cells.length === cage.cells.length ? cageLabel : `${cageLabel}(${cells.map((c) => c.ref).join(' ')})`;
}

function getCombinations(tuples: readonly number[][]): string[] {
  return [...new Set(tuples.map((tuple) => `{${[...tuple].sort((a, b) => a - b).join('')}}`))].sort();
}

function getParity(value: number): Parity {
  return value % PARITY_DIVISOR === 0 ? Parity.Even : Parity.Odd;
}

function projectTuples(cage: Cage, cells: readonly Cell[], getTuples: GetTuples): null | number[][] {
  const unsolvedCells = cage.cells.filter((c) => !c.isSolved);
  const indexes = cells.map((c) => unsolvedCells.indexOf(c));
  return getTuples(cage)?.map((tuple) => indexes.map((i) => ensureNonNullable(tuple[i]))) ?? null;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function takeLockedSets(puzzle: Puzzle, remaining: ReadonlySet<Cell>, take: (unit: Unit) => void): void {
  for (const size of LOCKED_SET_SIZES) {
    for (const house of puzzle.houses) {
      const lockable = house.cells.filter((c) => remaining.has(c) && c.candidateCount <= size);
      for (const cells of generateSubsets(lockable, size)) {
        const values = [...new Set(cells.flatMap((c) => c.getCandidates()))].sort((a, b) => a - b);
        if (values.length === size && cells.every((c) => remaining.has(c))) {
          take({ cells, label: `{${values.join('')}}@(${cells.map((c) => c.ref).join(' ')})`, parity: getParity(sum(values)) });
        }
      }
    }
  }
}

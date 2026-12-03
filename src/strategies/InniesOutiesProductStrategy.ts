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

import { buildAutoEliminateGroup } from '../cageConstraints.ts';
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
import { getEffectiveOperator } from './cageOperationBounds.ts';
import {
  enumerateValidTuples,
  getOperatorsForCage
} from './cageTupleAnalysis.ts';

interface Block {
  readonly cells: ReadonlySet<Cell>;
  readonly label: string;
  readonly lineCount: number;
}

interface Factor {
  readonly label: string;
  readonly product: number;
}

interface KnownUnits {
  readonly factors: readonly Factor[];
  readonly unknownCells: readonly Cell[];
}

interface Outies {
  readonly cageProduct: number;
  readonly cells: readonly Cell[];
}

interface ProductConstraint {
  readonly cells: readonly Cell[];
  readonly explanation: string;
  readonly product: number;
  readonly puzzleSize: number;
}

/**
 * The product of a row or column is n!, so the product of a block of adjacent rows or columns is a power of n!.
 * Dividing it by the known products inside the block gives the product of the remaining cells.
 */
export class InniesOutiesProductStrategy implements Strategy {
  public readonly name = 'Innies/Outies product';

  public tryApply(puzzle: Puzzle): null | StrategyResult {
    for (let lineCount = 1; lineCount <= MAX_BLOCK_LINES; lineCount++) {
      for (const lines of [puzzle.rows, puzzle.columns]) {
        for (let start = 0; start + lineCount <= lines.length; start++) {
          const block = this.buildBlock(lines.slice(start, start + lineCount));
          const group = this.analyzeBlock(block, puzzle);
          if (group) {
            return { changeGroups: [group], details: group.reason };
          }
        }
      }
    }
    return null;
  }

  private analyzeBlock(block: Block, puzzle: Puzzle): ChangeGroup | null {
    const { puzzleSize } = puzzle;
    const { factors, unknownCells } = this.collectKnownUnits(block, puzzle);
    if (unknownCells.length === 0 || factors.length === 0 || unknownCells.some((c) => c.candidateCount === 0)) {
      return null;
    }

    // BigInt because 9!^3 is above the largest safe integer
    const lineProduct = factorial(puzzleSize);
    const blockProduct = BigInt(lineProduct) ** BigInt(block.lineCount);
    const knownProduct = factors.reduce((product, factor) => product * BigInt(factor.product), BigInt(1));
    if (blockProduct % knownProduct !== BigInt(0)) {
      return null;
    }
    const product = Number(blockProduct / knownProduct);

    const power = block.lineCount === 1 ? '' : `^${String(block.lineCount)}`;
    const labels = factors.map((factor) => factor.label).join(' x ');
    const divisor = factors.length === 1 ? labels : `(${labels})`;
    const explanation = `${block.label} ${String(lineProduct)}${power}/${divisor}=${String(product)} (${formatRefs(unknownCells)})`;

    const innieGroup = this.applyProduct({ cells: unknownCells, explanation, product, puzzleSize });
    if (innieGroup) {
      return innieGroup;
    }

    const outies = this.collectOuties(block, unknownCells, puzzleSize);
    if (!outies || outies.cageProduct % product !== 0) {
      return null;
    }
    const outieProduct = outies.cageProduct / product;
    return this.applyProduct({
      cells: outies.cells,
      explanation: `${explanation}, outside ${String(outies.cageProduct)}/${String(product)}=${String(outieProduct)} (${formatRefs(outies.cells)})`,
      product: outieProduct,
      puzzleSize
    });
  }

  private applyProduct(constraint: ProductConstraint): ChangeGroup | null {
    const { cells, explanation, product, puzzleSize } = constraint;

    if (cells.length === 1) {
      const cell = ensureNonNullable(cells[0]);
      return cell.hasCandidate(product) ? buildAutoEliminateGroup({ cell, value: product }, explanation) : null;
    }

    return this.eliminateNonDivisors(constraint) ?? this.eliminateByCombinations(cells, product, puzzleSize, explanation);
  }

  private buildBlock(lines: readonly House[]): Block {
    const first = ensureNonNullable(lines[0]);
    const last = ensureNonNullable(lines[lines.length - 1]);
    const typeLabel = first.type === HouseType.Row ? 'Row' : 'Column';
    return {
      cells: new Set(lines.flatMap((line) => line.cells)),
      label: lines.length === 1 ? `${typeLabel} ${first.label}` : `${typeLabel}s ${first.label}-${last.label}`,
      lineCount: lines.length
    };
  }

  private collectKnownUnits(block: Block, puzzle: Puzzle): KnownUnits {
    const factors: Factor[] = [];
    const remaining = new Set(block.cells);

    for (const cage of puzzle.cages) {
      const innerCells = cage.cells.filter((c) => remaining.has(c));
      if (innerCells.every((c) => c.isSolved)) {
        continue;
      }
      const product = this.getInnerProduct(cage, innerCells, puzzle.puzzleSize);
      if (product !== null) {
        factors.push({ label: `${String(product)}@${cage.topLeft.ref}`, product });
        for (const cell of innerCells) {
          remaining.delete(cell);
        }
      }
    }

    for (const cell of block.cells) {
      if (remaining.has(cell) && cell.isSolved) {
        remaining.delete(cell);
        const value = ensureNonNullable(cell.value);
        if (value > 1) {
          factors.push({ label: String(value), product: value });
        }
      }
    }

    for (const size of LOCKED_SET_SIZES) {
      for (const house of puzzle.houses) {
        const lockable = house.cells.filter((c) => remaining.has(c) && c.candidateCount > 0 && c.candidateCount <= size);
        for (const subset of generateSubsets(lockable, size)) {
          const values = new Set(subset.flatMap((c) => c.getCandidates()));
          if (values.size !== size || !subset.every((c) => remaining.has(c))) {
            continue;
          }
          const product = multiply([...values]);
          factors.push({ label: `${String(product)}@(${formatRefs(subset)})`, product });
          for (const cell of subset) {
            remaining.delete(cell);
          }
        }
      }
    }

    return { factors, unknownCells: [...remaining] };
  }

  private collectOuties(block: Block, unknownCells: readonly Cell[], puzzleSize: number): null | Outies {
    const cages = new Set(unknownCells.map((c) => c.cage));
    let cageProduct = 1;
    const cells: Cell[] = [];

    for (const cage of cages) {
      if (getEffectiveOperator(cage, puzzleSize) !== Operator.Times) {
        return null;
      }
      const solvedProduct = multiply(cage.cells.filter((c) => c.isSolved).map((c) => ensureNonNullable(c.value)));
      if (cage.value % solvedProduct !== 0) {
        return null;
      }
      cageProduct *= cage.value / solvedProduct;
      for (const cell of cage.cells) {
        if (cell.isSolved) {
          continue;
        }
        if (block.cells.has(cell)) {
          // A locked set already took this cell, so the cage does not split into innies and outies
          if (!unknownCells.includes(cell)) {
            return null;
          }
        } else {
          cells.push(cell);
        }
      }
    }

    return cells.length > 0 && cells.every((c) => c.candidateCount > 0) ? { cageProduct, cells } : null;
  }

  private eliminateByCombinations(
    cells: readonly Cell[],
    product: number,
    puzzleSize: number,
    explanation: string
  ): ChangeGroup | null {
    if (cells.length > MAX_COMBINATION_CELLS) {
      return null;
    }

    // A cage with all its unsolved cells here must also keep its own clue
    const wholeCages = [...new Set(cells.map((c) => c.cage))].filter((cage) => cage.cells.every((c) => c.isSolved || cells.includes(c)));
    const tuples = enumerateValidTuples(cells, product, Operator.Times).filter((tuple) =>
      wholeCages.every((cage) => {
        const cageTuple = cage.cells.map((c) => c.isSolved ? ensureNonNullable(c.value) : ensureNonNullable(tuple[cells.indexOf(c)]));
        return getOperatorsForCage(cage, puzzleSize).some((operator) => evaluateTuple(cageTuple, operator) === cage.value);
      })
    );

    const combinations = [...new Set(tuples.map((tuple) => formatCombination(tuple)))].sort();
    if (combinations.length === 0 || combinations.length > MAX_COMBINATIONS) {
      return null;
    }

    const possibleValues = new Set(tuples.flat());
    const changes = buildStrikethroughs(cells, (v) => !possibleValues.has(v));
    return changes.length > 0 ? { changes, reason: `${explanation}: only ${combinations.join(' ')}` } : null;
  }

  private eliminateNonDivisors({ cells, explanation, product }: ProductConstraint): ChangeGroup | null {
    const changes = buildStrikethroughs(cells, (v) => product % v !== 0);
    if (changes.length === 0) {
      return null;
    }
    const values = [...new Set(changes.flatMap((change) => change.values))].sort((a, b) => a - b);
    const verb = values.length === 1 ? 'doesn\'t' : 'don\'t';
    return { changes, reason: `${explanation}: ${values.join(', ')} ${verb} divide ${String(product)}` };
  }

  private getInnerProduct(cage: Cage, innerCells: readonly Cell[], puzzleSize: number): null | number {
    const outerCells = cage.cells.filter((c) => !innerCells.includes(c));
    if (getEffectiveOperator(cage, puzzleSize) === Operator.Times) {
      if (!outerCells.every((c) => c.isSolved)) {
        return null;
      }
      const outerProduct = multiply(outerCells.map((c) => ensureNonNullable(c.value)));
      return cage.value % outerProduct === 0 ? cage.value / outerProduct : null;
    }

    // Another cage has a known product when only one combination fits it
    if (outerCells.length > 0 || cage.cells.some((c) => c.isSolved || c.candidateCount === 0)) {
      return null;
    }
    const tuples = getOperatorsForCage(cage, puzzleSize).flatMap((operator) => enumerateValidTuples(cage.cells, cage.value, operator));
    const combinations = new Set(tuples.map((tuple) => formatCombination(tuple)));
    return combinations.size === 1 ? multiply(ensureNonNullable(tuples[0])) : null;
  }
}

const LOCKED_PAIR_SIZE = 2;
const LOCKED_TRIPLE_SIZE = 3;
const LOCKED_SET_SIZES = [LOCKED_PAIR_SIZE, LOCKED_TRIPLE_SIZE];
const MAX_BLOCK_LINES = 3;
const MAX_COMBINATION_CELLS = 4;
const MAX_COMBINATIONS = 3;

function buildStrikethroughs(cells: readonly Cell[], shouldEliminate: (value: number) => boolean): CandidatesStrikethrough[] {
  const changes: CandidatesStrikethrough[] = [];
  for (const cell of cells) {
    const values = cell.getCandidates().filter((v) => shouldEliminate(v));
    if (values.length > 0) {
      changes.push(new CandidatesStrikethrough(cell, values));
    }
  }
  return changes;
}

function factorial(n: number): number {
  let product = 1;
  for (let i = 1; i <= n; i++) {
    product *= i;
  }
  return product;
}

function formatCombination(values: readonly number[]): string {
  return `{${[...values].sort((a, b) => a - b).join('')}}`;
}

function formatRefs(cells: readonly Cell[]): string {
  return cells.map((c) => c.ref).join(' ');
}

function multiply(values: readonly number[]): number {
  return values.reduce((product, value) => product * value, 1);
}

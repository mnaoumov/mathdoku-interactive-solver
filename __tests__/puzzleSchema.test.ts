import { Ajv2020 } from 'ajv/dist/2020.js';
import yaml from 'js-yaml';
import {
  readdirSync,
  readFileSync
} from 'node:fs';
import {
  basename,
  join
} from 'node:path';
import {
  describe,
  expect,
  it
} from 'vitest';

import type { YamlSpec } from '../src/puzzleYamlParser.ts';

import { buildPuzzleJson } from '../src/puzzleYamlParser.ts';

// The puzzle YAML contract with mathdoku-ocr, which holds the canonical copy of the schema.
const CANONICAL_SCHEMA_ID = 'https://raw.githubusercontent.com/mnaoumov/mathdoku-ocr/main/puzzle.schema.json';
const ROOT = join(import.meta.dirname, '..');
const SAMPLES_DIR = join(ROOT, 'samples');

interface PuzzleSchema {
  $id: string;
}

const schema = JSON.parse(readFileSync(join(ROOT, 'puzzle.schema.json'), 'utf8')) as PuzzleSchema;
const validate = new Ajv2020({ allErrors: true }).compile(schema);
const sampleFiles = readdirSync(SAMPLES_DIR).filter((file) => file.endsWith('.yaml')).sort();

function schemaErrors(spec: unknown): string[] {
  if (validate(spec)) {
    return [];
  }
  return (validate.errors ?? []).map((error) => `${error.instancePath || '<root>'}: ${error.message ?? ''}`);
}

describe('puzzle.schema.json', () => {
  it('is the copy of the canonical schema in mathdoku-ocr', () => {
    expect(schema.$id).toBe(CANONICAL_SCHEMA_ID);
  });

  it('rejects specs that break the contract', () => {
    expect(schemaErrors({ size: 4 })).not.toEqual([]);
    expect(schemaErrors({ cages: [{ cells: ['A1'], value: 1 }], size: 10 })).not.toEqual([]);
    expect(schemaErrors({ cages: [{ cells: ['A1', 'B1'], op: '%', value: 3 }], size: 4 })).not.toEqual([]);
    expect(schemaErrors({ cages: [{ cells: ['A1'], value: 1 }], difficulty: '?', hasOperators: false, size: 4 })).toEqual([]);
  });
});

describe('shared puzzle samples', () => {
  it('has samples', () => {
    expect(sampleFiles.length).toBeGreaterThan(0);
  });

  it.each(sampleFiles)('%s matches the schema and parses', (file) => {
    const spec = yaml.load(readFileSync(join(SAMPLES_DIR, file), 'utf8'));
    expect(schemaErrors(spec)).toEqual([]);
    const puzzleJson = buildPuzzleJson(spec as YamlSpec, basename(file, '.yaml'));
    expect(puzzleJson.puzzleSize).toBe((spec as YamlSpec).size);
    expect(puzzleJson.cages.length).toBeGreaterThan(0);
  });
});

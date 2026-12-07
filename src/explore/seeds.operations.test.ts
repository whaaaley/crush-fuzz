import { type ExportCallOutput, uncloned } from '@whaaaley/crush/api'
import { describe, expect, it } from 'vite-plus/test'
import { coveredOf, seedsOf, unreplayableOf } from './seeds.operations.ts'

// One call of `a.ts#f` straight from the test that returned, with what a test changes laid over it.
const callOf = (call: Partial<ExportCallOutput>): ExportCallOutput => ({
  exportKey: 'a.ts#f',
  testKey: 'a.test.ts::t',
  parent: null,
  depth: 0,
  args: [],
  outcome: 'returned',
  result: null,
  thrownAt: null,
  steps: [],
  isPathCut: false,
  file: 'a.ts',
  position: 0,
  path: [],
  ...call,
})

describe('seedsOf', () => {
  it('keeps the seeds of each export in the order the baselines kept them', { meta: { steps: 0 } }, () => {
    expect(seedsOf([callOf({ args: [1] }), callOf({ args: [2] })])).toEqual(new Map([['a.ts#f', [[1], [2]]]]))
  })

  it('leaves out a call with an uncloned argument, keeping the export the rest of its calls seed', { meta: { steps: 0 } }, () => {
    expect(seedsOf([callOf({ args: [1] }), callOf({ args: [uncloned] })])).toEqual(new Map([['a.ts#f', [[1]]]]))
  })
})

describe('unreplayableOf', () => {
  it('names an export whose every call has an uncloned argument, and no export with one replayable call', { meta: { steps: 0 } }, () => {
    const calls = [callOf({ args: [1] }), callOf({ args: [uncloned] }), callOf({ exportKey: 'a.ts#g', args: [uncloned] })]
    expect(unreplayableOf(calls)).toEqual(['a.ts#g'])
  })
})

describe('coveredOf', () => {
  it('counts each site a baseline call threw from as covered', { meta: { steps: 0 } }, () => {
    expect(coveredOf([callOf({ args: [1], outcome: 'threw', thrownAt: 'a.ts:3' }), callOf({ args: [2] })])).toEqual(new Set(['a.ts:3']))
  })
})

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterAll, assert, beforeAll, describe, expect, it } from 'vite-plus/test'
import { z } from 'zod'

// One project in a temporary folder installs crush-fuzz as a user would, records with crush, runs the fuzz command, and reads what crush's questions report asks.

const fuzzRoot = join(import.meta.dirname, '..')
const manifest = z.object({ devDependencies: z.object({ '@whaaaley/crush': z.string(), 'vite-plus': z.string() }) }).parse(JSON.parse(readFileSync(join(fuzzRoot, 'package.json'), 'utf8')))

const runKeys: ReadonlySet<string> = new Set(['HOME', 'TMPDIR'])

// The variables Vitest and Vite+ set for this run, and the `.bin` folders `vp run` puts on the path, would run the project on crush-fuzz's own copies, so the spawned run gets only the shell's basics.
const runPath = String(process.env.PATH)
  .split(delimiter)
  .filter((folder) => !folder.includes('node_modules'))
  .join(delimiter)
const runEnv = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => runKeys.has(key))), PATH: runPath }

// A gold order of 100 or more reads a discount only basic orders have, which no test passes.
const sourceLines = [
  'const discounts: Record<string, { amount: number }> = { basic: { amount: 5 } }',
  '',
  'export const priceOf = (order: { tier: string; total: number }): number => {',
  "  if (order.total < 0) throw new Error('negative total')",
  '  if (order.total < 100) return order.total',
  '  const discount = discounts[order.tier] as { amount: number }',
  '  return order.total - discount.amount',
  '}',
  '',
]

// A property that fails on a negative input, whose test body leaves a mark if it runs, which the fuzz run must never do.
const testLines = [
  "import { writeFileSync } from 'node:fs'",
  "import { expect, inject, it } from 'vite-plus/test'",
  "import { priceOf } from './price.ts'",
  '',
  "export const positive = (n: number): string => n >= 0 ? 'passed' : 'failed'",
  '',
  "it('declares a property', { meta: { explores: 'positive' } }, () => {",
  "  if (inject('crushPhase') === 'property') writeFileSync('property-ran', '')",
  "  expect(positive(1)).toBe('passed')",
  '})',
  '',
  "it('keeps a small gold total', () => {",
  "  expect(priceOf({ tier: 'gold', total: 3 })).toBe(3)",
  '})',
  '',
  "it('discounts a large basic total', () => {",
  "  expect(priceOf({ tier: 'basic', total: 100 })).toBe(95)",
  '})',
  '',
]

// An edges file that marks every call to it but the one its test makes, so a mark shows the fuzz run called into it.
const markLines = ["import { writeFileSync } from 'node:fs'", '', 'export const mark = (n: number): number => {', "  if (n !== 1) writeFileSync('edge-called', '')", '  return n', '}', '']

// A property whose calls reach the marking edges file, which the fuzz run must never call.
const edgePropertyLines = [
  "import { expect, it } from 'vite-plus/test'",
  "import { mark } from './edges/mark.ts'",
  '',
  "export const touches = (input: number): string => (mark(input) === input ? 'passed' : 'failed')",
  '',
  "it('marks its input', { meta: { explores: 'touches' } }, () => {",
  "  expect(touches(1)).toBe('passed')",
  '})',
  '',
]

const configLines = [
  "import { questionsProject, recordProject } from '@whaaaley/crush'",
  "import { fuzzProject } from '@whaaaley/crush-fuzz'",
  '',
  "const options = { root: import.meta.dirname, include: ['src/**/*.test.ts'], entries: ['src/price.ts'], fuzz: { maxTotalTime: 5 } }",
  'const projects = { record: recordProject, fuzz: fuzzProject, questions: questionsProject }',
  'export default ({ mode }) => ({ test: { projects: [projects[mode](options)] } })',
  '',
]

const runTimeoutMs = 120_000

type Run = { status: number | null; output: string }

describe('crush-fuzz', () => {
  let root = ''
  const runs = new Map<string, Run>()
  const run = (args: string[]): Run => {
    const { status, stdout, stderr, error } = spawnSync('vp', args, { cwd: root, env: runEnv, encoding: 'utf8', timeout: runTimeoutMs })
    return { status, output: `${stdout}${stderr}${error ? `\n${error.message}` : ''}` }
  }

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'crush-fuzz-'))
    // A packed tarball installs as a user's copy does, so crush-fuzz resolves the project's one crush rather than its own.
    const packed = spawnSync('pnpm', ['pack', '--pack-destination', root], { cwd: fuzzRoot, encoding: 'utf8', timeout: runTimeoutMs })
    assert(packed.status === 0, `pnpm pack failed: ${packed.stderr}`)
    const tarball = readdirSync(root).find((name) => name.endsWith('.tgz'))
    assert(tarball, `pnpm pack left no tarball in ${root}`)
    const devDependencies = { '@whaaaley/crush': manifest.devDependencies['@whaaaley/crush'], '@whaaaley/crush-fuzz': `file:./${tarball}`, 'vite-plus': manifest.devDependencies['vite-plus'] }
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'fuzz-demo', private: true, type: 'module', devDependencies }))
    writeFileSync(join(root, 'vite.config.ts'), configLines.join('\n'))
    mkdirSync(join(root, 'src/edges'), { recursive: true })
    writeFileSync(join(root, 'src/price.ts'), sourceLines.join('\n'))
    writeFileSync(join(root, 'src/price.test.ts'), testLines.join('\n'))
    writeFileSync(join(root, 'src/edges/mark.ts'), markLines.join('\n'))
    writeFileSync(join(root, 'src/edge.test.ts'), edgePropertyLines.join('\n'))
    const install = spawnSync('vp', ['install', '--prefer-offline'], { cwd: root, env: runEnv, encoding: 'utf8', timeout: runTimeoutMs })
    assert(install.status === 0, `vp install failed in ${root}: ${install.stderr}`)
    runs.set('record', run(['test', '--run', '--mode', 'record', '--project', 'record']))
    runs.set('fuzz', run(['test', '--run', '--mode', 'fuzz', '--project', 'fuzz', '--sequence.seed', '7']))
    runs.set('questions', run(['test', '--run', '--mode', 'questions', '--project', 'questions']))
  }, 600_000)

  afterAll(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('finds the planted bug and asks about it in questions, naming crush-fuzz', () => {
    expect(runs.get('fuzz')?.status, runs.get('fuzz')?.output).toBe(0)
    expect(runs.get('questions')?.output).toContain('crush-fuzz called `priceOf`')
  })

  it('searches a declared property without running its test body', () => {
    expect(runs.get('questions')?.output).toContain('crush-fuzz called `positive`')
    expect(existsSync(join(root, 'property-ran'))).toBe(false)
  })

  it('never calls a declared property whose calls reach an edges file', () => {
    expect(existsSync(join(root, 'edge-called'))).toBe(false)
  })
})

import { join } from 'node:path'
import { describe, expect, inject, it } from 'vite-plus/test'
import { type LoadedTestFile, capturedCallsOf, plannedSourcesOf, reachGraphOf, rootProvideKey, saveFindings, testFilePattern, unitFieldsOf, unitKeyOf } from '@whaaaley/crush/api'
import { exploreExport, exploreProperty, exploresMeta, type ExploreSlice, type ExploreTarget } from './explore/edges/explore.ts'
import { coveredOf, seedsOf, unreplayableOf } from './explore/seeds.operations.ts'
import { explorableOf, graphOf, skippedOf, unexploredOf } from './explore/targets.operations.ts'
import { shareOf } from './explore/explore.operations.ts'
import { type Compared, comparedOf, joinCompared } from './explore/utils/compared.ts'
import { exploreBudgetOf, targetSliceOf } from './explore/limits.operations.ts'
import { fuzzLimitsProvideKey, fuzzPathsProvideKey, fuzzSeedProvideKey } from './edges/vitest.ts'

// crush-fuzz's search of every export the record's baselines called with data it kept, each for a throw from a site no test covered, in what the step's cap leaves after the property pass.
const root = inject(rootProvideKey)
const seed = inject(fuzzSeedProvideKey)
const { data: calls, error: callsError } = capturedCallsOf(root)
if (callsError) throw callsError
const seeds = seedsOf(calls)
const covered = coveredOf(calls)
const limits = inject(fuzzLimitsProvideKey)
// The paths a related explore names, or null for a full one, as the plugin provides them.
const paths = inject(fuzzPathsProvideKey)
const { data: reach, error: reachError } = reachGraphOf(root)
if (reachError) throw reachError
const graph = graphOf(reach)
const { data: planned, error: plannedError } = plannedSourcesOf(root)
if (plannedError) throw plannedError
// The literals each planned source compares against, read once, and a target's as those of every file its calls reach.
const comparedByFile = new Map(planned.map(({ path, code }) => [path, comparedOf(path, code)]))
const comparedFor = (key: string): Compared => joinCompared(explorableOf({ ...graph, keys: [key], paths: null }).flatMap(({ files }) => files.flatMap((file) => comparedByFile.get(file) ?? [])))
// Export search excludes edge-reaching targets and respects related paths.
const candidates = [...seeds.keys()].filter((key) => !testFilePattern.test(unitFieldsOf(key)[0]))
const explorable = new Set(explorableOf({ ...graph, keys: candidates, paths: paths && new Set(paths) }).map(({ key }) => key))
const exports = [...seeds].filter(([key]) => explorable.has(key))

// Each property a loaded test file declares through `{ meta: { explores } }`, explorable from the related paths, with the seeds the record kept for it.
const propertiesOf = (files: LoadedTestFile[]): ExploreTarget[] => {
  const related = paths && new Set(paths)
  return files.flatMap(({ file, source, module, tests }) => {
    return tests.flatMap(({ meta: written }) => {
      const declared = exploresMeta.safeParse(written)
      if (!declared.success) return []
      const meta = declared.data
      const key = unitKeyOf(file, meta.explores)
      const lists = seeds.get(key)
      if (!lists || !explorableOf({ ...graph, keys: [key], paths: related }).length) return []
      if (meta.twin && !explorableOf({ ...graph, keys: [unitKeyOf(file, meta.twin.related)], paths: null }).length) return []
      return [{ key, search: exploreProperty({ file, source, module, meta, seeds: lists, seed, compared: comparedFor(key) }) }]
    })
  })
}

describe('crush-fuzz', () => {
  it('explores every replayable export', { timeout: 0 }, async ({ annotate, crushLoadedTestFiles, task }) => {
    const now = (): number => performance.now()
    const budget = exploreBudgetOf(limits, now)
    const budgetStarted = now()
    const targets = [
      ...propertiesOf(crushLoadedTestFiles ?? []),
      ...exports.map(([key, lists]) => {
        let resume: ReturnType<typeof exploreExport> | undefined
        return {
          key,
          search: async (slice: ExploreSlice): Promise<ReturnType<ReturnType<typeof exploreExport>>> => {
            resume ??= exploreExport({ root, key, module: await import(join(root, unitFieldsOf(key)[0])), seeds: lists, covered, seed, compared: comparedFor(key) })
            return resume(slice)
          },
        }
      }),
    ]
    const found = new Map<string, { ms: number; targetMs: number; input: string }>()
    const stopped: { key: string; reason: string }[] = []
    const spent = new Map<string, number>()
    const searched = new Set<string>()
    // The time each target has had, so one with a per-target limit stops at it.
    const tookMs = new Map<string, number>()
    const targetMs = limits.targetTime * 1000
    let active = targets
    while (active.length && budget.isLeft()) {
      const again: typeof targets = []
      for (const [index, target] of active.entries()) {
        if (!budget.isLeft()) break
        const { key } = target
        const started = now()
        const used = budget.used()
        // A finite run shares its remaining time. An unlimited one uses slices so every target gets a turn.
        const leftMs = budget.remainingMs()
        const sharedMs = Number.isFinite(leftMs) ? Math.max(1, shareOf({ leftMs, count: active.length - index })) : 2000
        const limitMs = targetSliceOf({ sharedMs, targetMs, tookMs: tookMs.get(key) ?? 0 })
        const takeRun = (): boolean => now() - started < limitMs && budget.takeRun()
        // oxlint-disable-next-line no-await-in-loop -- each target shares the same budget and saves its own result before the next one runs
        const explored = await target.search({ limitMs, now, takeRun })
        const ms = Math.round(now() - started)
        tookMs.set(key, (tookMs.get(key) ?? 0) + now() - started)
        const isTargetSpent = targetMs > 0 && (tookMs.get(key) ?? 0) >= targetMs
        const reason = explored instanceof Error ? explored.message : explored.stopped
        if (explored instanceof Error) throw explored
        if (reason) stopped.push({ key, reason })
        if (explored.isSearched) {
          searched.add(key)
          spent.set(key, (spent.get(key) ?? 0) + ms)
        }
        if (explored.finding) {
          const saveError = saveFindings({ root, plugin: 'crush-fuzz', targets: [key], findings: [explored.finding] })
          if (saveError) throw saveError
          found.set(key, { ms: Math.round(now() - budgetStarted), targetMs: Math.round(tookMs.get(key) ?? 0), input: explored.finding.input })
        } else if (!reason && !isTargetSpent && (explored.isSearched || budget.used() > used || now() - started >= limitMs)) again.push(target)
      }
      active = again
    }

    const clearError = saveFindings({ root, plugin: 'crush-fuzz', targets: [...searched].filter((key) => !found.has(key)), findings: [] })
    if (clearError) throw clearError
    await annotate(`${searched.size} of ${targets.length} targets explored from seed ${seed}, ${budget.used()} runs, ${found.size} findings`, 'explore')
    const isStopped = (key: string): boolean => stopped.some((each) => each.key === key)
    const unsearched = targets.map(({ key }) => key).filter((key) => !searched.has(key) && !isStopped(key))
    const unexplorable = candidates.filter((key) => !explorable.has(key))
    const skipped = { unreplayable: unreplayableOf(calls), unexplorable, stopped, unsearched }
    await annotate(['explored:', ...[...spent].map(([key, ms]) => `${key}: ${ms} ms`), 'skipped:', ...skippedOf(skipped)].join('\n'), 'targets')
    // Each finding's input, its time from the start of the budget and the time its own target had searched, calibration included, which a JSON report carries for a benchmark to check and read as its search time.
    task.meta.fuzzFindings = Object.fromEntries(found)
    if (limits.runs !== 0) expect(searched.size || budget.used(), unexploredOf(skipped)).toBeGreaterThan(0)
  })
})

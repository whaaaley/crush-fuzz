import { type ExportCallOutput, uncloned } from '@whaaaley/crush/api'

// Replayable argument lists in baseline order, leaving out only calls with an uncloned argument.
export const seedsOf = (calls: readonly ExportCallOutput[]): Map<string, unknown[][]> => {
  const seeds = new Map<string, unknown[][]>()
  for (const { exportKey, args } of calls) {
    if (args.includes(uncloned)) continue
    const lists = seeds.get(exportKey) ?? []
    lists.push(args)
    seeds.set(exportKey, lists)
  }

  return seeds
}

// Exports with captured calls and no replayable argument list.
export const unreplayableOf = (calls: readonly ExportCallOutput[]): string[] => {
  const byExport = Map.groupBy(calls, ({ exportKey }) => exportKey)
  return [...byExport].flatMap(([key, exported]) => (exported.every(({ args }) => args.includes(uncloned)) ? [key] : [])).toSorted()
}

// Each throw site a baseline's call raised, as `path:line`, which explore counts as covered; a thrown value that is no Error has no site.
export const coveredOf = (calls: readonly ExportCallOutput[]): Set<string> => new Set(calls.flatMap(({ thrownAt }) => thrownAt ?? []))

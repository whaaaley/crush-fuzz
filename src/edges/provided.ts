import type { ExploreLimits } from '../explore/limits.operations.ts'
import { fuzzLimitsProvideKey, fuzzPathsProvideKey, fuzzSeedProvideKey } from './vitest.ts'

// JSR refuses a published module that extends another package's types, so only the npm entry imports this and jsr.json excludes it.
declare module 'vite-plus/test' {
  interface ProvidedContext {
    [fuzzSeedProvideKey]: number
    [fuzzPathsProvideKey]: string[] | null
    [fuzzLimitsProvideKey]: Required<ExploreLimits>
  }

  // A test names the export of its own file that crush-fuzz explores as a property, with its two sides for a two-run one.
  interface TaskMeta {
    explores?: string
    twin?: { first: string; second: string; related: string }
    // The coordinator's own: each finding's key, its time in milliseconds from the start of the budget and the time its target had searched.
    fuzzFindings?: Record<string, { ms: number; targetMs: number; input: string }>
  }
}

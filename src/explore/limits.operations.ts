import { z } from 'zod'

const maximumSeconds = Math.floor(Number.MAX_SAFE_INTEGER / 1000)
// `maxTotalTime` bounds the whole run and `targetTime` each target alone, both in seconds and open at 0.
export const exploreLimitsInput = z.strictObject({ maxTotalTime: z.int().min(0).max(maximumSeconds).default(0), targetTime: z.int().min(0).max(maximumSeconds).default(0), runs: z.int().min(-1).default(-1) })
export type ExploreLimits = z.input<typeof exploreLimitsInput>

type ExploreBudget = { remainingMs: () => number; isLeft: () => boolean; used: () => number; takeRun: () => boolean }

export const exploreBudgetOf = ({ maxTotalTime, runs }: Pick<z.output<typeof exploreLimitsInput>, 'maxTotalTime' | 'runs'>, now: () => number): ExploreBudget => {
  const deadline = maxTotalTime === 0 ? Infinity : now() + maxTotalTime * 1000
  let used = 0
  const remainingMs = (): number => Math.max(0, deadline - now())
  const isLeft = (): boolean => (runs < 0 || used < runs) && remainingMs() > 0
  return {
    remainingMs,
    isLeft,
    used: (): number => used,
    takeRun: (): boolean => {
      if (!isLeft()) return false
      used++
      return true
    },
  }
}

type TargetSliceInput = { sharedMs: number; targetMs: number; tookMs: number }

// The time one target's next turn gets: its share of what the run has left, cut to what its own limit leaves, or the share alone when it has none.
export const targetSliceOf = ({ sharedMs, targetMs, tookMs }: TargetSliceInput): number => (targetMs ? Math.min(sharedMs, targetMs - tookMs) : sharedMs)

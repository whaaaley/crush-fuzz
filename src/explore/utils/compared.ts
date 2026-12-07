import { parseSync } from 'oxc-parser'
import { z } from 'zod'

// The number literals a source compares against, which an input must often hit exactly to take a branch.
// Strings stay out, since a compared string such as a tag another type uses would land in a field typed to a closed set and build a value the code never accepts.
export type Compared = { numbers: number[] }

const comparisonOperators: ReadonlySet<string> = new Set(['===', '!==', '==', '!=', '<', '<=', '>', '>='])

const comparisonNode = z.object({ type: z.literal('BinaryExpression'), operator: z.string(), left: z.unknown(), right: z.unknown() })
const literalNode = z.object({ type: z.literal('Literal'), value: z.number() })
const negatedNode = z.object({ type: z.literal('UnaryExpression'), operator: z.literal('-'), argument: z.object({ type: z.literal('Literal'), value: z.number() }) })

// Each comparison's number operands in one source, a negated number literal included, walked on a stack of its own so a deep tree never overflows the call stack.
export const comparedOf = (file: string, code: string): Compared => {
  const numbers = new Set<number>()
  const note = (operand: unknown): void => {
    const literal = literalNode.safeParse(operand)
    if (literal.success) {
      numbers.add(literal.data.value)
      return
    }
    const negated = negatedNode.safeParse(operand)
    if (negated.success) numbers.add(-negated.data.argument.value)
  }
  const stack: unknown[] = [parseSync(file, code).program]
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (typeof node !== 'object' || node === null) continue
    const comparison = comparisonNode.safeParse(node)
    if (comparison.success && comparisonOperators.has(comparison.data.operator)) {
      note(comparison.data.left)
      note(comparison.data.right)
    }
    for (const key of Object.keys(node)) {
      const child: unknown = Reflect.get(node, key)
      stack.push(child)
    }
  }
  return { numbers: [...numbers] }
}

// The operands of several sources together, each once.
export const joinCompared = (all: readonly Compared[]): Compared => ({ numbers: [...new Set(all.flatMap(({ numbers }) => numbers))] })

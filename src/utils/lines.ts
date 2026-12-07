import { itemAt } from './lookup.ts'

// Matches each line terminator JavaScript reads, a carriage return and line feed as one.
export const lineBreakPattern = /\r\n|[\n\r\u2028\u2029]/g

type Position = { line: number; column: number }

export const locate = (source: string): ((offset: number) => Position) => {
  const starts = [0, ...Array.from(source.matchAll(lineBreakPattern), (match) => match.index + match[0].length)]
  // A lookup per export, so the last line start at or before the offset is found by halving.
  return (offset: number) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if (itemAt(starts, middle) <= offset) low = middle
      else high = middle - 1
    }

    return { line: low + 1, column: offset - itemAt(starts, low) }
  }
}

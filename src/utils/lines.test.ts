import { describe, expect, it } from 'vite-plus/test'
import { lineBreakPattern, locate } from './lines.ts'

describe('lineBreakPattern', () => {
  it('matches each line terminator, a carriage return and line feed as one', { meta: { steps: 0 } }, () => {
    expect('a\rb\r\nc\nd\u2028e\u2029f'.match(lineBreakPattern)).toEqual(['\r', '\r\n', '\n', '\u2028', '\u2029'])
  })
})

describe('locate', () => {
  it('gives each offset its line and column, counting from line 1 and column 0', { meta: { steps: 0 } }, () => {
    expect([0, 1, 2, 4, 5, 6, 7].map(locate('a\nbc\n\nd'))).toEqual([
      { line: 1, column: 0 },
      { line: 1, column: 1 },
      { line: 2, column: 0 },
      { line: 2, column: 2 },
      { line: 3, column: 0 },
      { line: 4, column: 0 },
      { line: 4, column: 1 },
    ])
  })

  it('starts a line after every line terminator, a carriage return and line feed counting once', { meta: { steps: 0 } }, () => {
    expect([2, 5, 7, 9].map(locate('a\rb\r\nc\u2028d\u2029e'))).toEqual([
      { line: 2, column: 0 },
      { line: 3, column: 0 },
      { line: 4, column: 0 },
      { line: 5, column: 0 },
    ])
  })
})

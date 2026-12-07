import { describe, expect, it } from 'vite-plus/test'
import { comparedOf, joinCompared } from './compared.ts'

describe('All Compared Tests', () => {
  describe('comparedOf', () => {
    it('keeps a number a comparison reads', () => {
      expect(comparedOf('a.ts', 'const f = (n) => n === 100').numbers).toEqual([100])
    })

    it('leaves out a string a comparison reads', () => {
      expect(comparedOf('a.ts', "const f = (s) => s !== 'gold'")).toEqual({ numbers: [] })
    })

    it('keeps a negated number', () => {
      expect(comparedOf('a.ts', 'const f = (n) => -3 < n').numbers).toEqual([-3])
    })

    it('keeps each ordering comparison', () => {
      // Arrange
      const source = 'const f = (n) => n < 1 || n <= 2 || n > 3 || n >= 4 || n == 5 || n != 6'

      // Act & Assert
      expect(comparedOf('a.ts', source).numbers.toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6])
    })

    it('leaves out a literal outside a comparison', () => {
      expect(comparedOf('a.ts', "const f = (n) => n + 7 && 'x'")).toEqual({ numbers: [] })
    })

    it('leaves out a literal another operator negates', () => {
      expect(comparedOf('a.ts', 'const f = (n) => n === +8').numbers).toEqual([])
    })

    it('finds a comparison nested in a function', () => {
      expect(comparedOf('a.ts', 'export const f = (o) => { if (o.total === 100) return 2; return 0 }').numbers).toEqual([100])
    })
  })

  describe('joinCompared', () => {
    it('keeps each operand once', () => {
      // Arrange
      const first = { numbers: [1, 2] }
      const second = { numbers: [2, 3] }

      // Act & Assert
      expect(joinCompared([first, second])).toEqual({ numbers: [1, 2, 3] })
    })
  })
})

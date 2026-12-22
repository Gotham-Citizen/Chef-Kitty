import { describe, expect, it } from 'vitest'
import { isSimilarEnough, levenshteinDistance, similarity } from './levenshtein'

describe('levenshteinDistance', () => {
  it('returns the length when one string is empty', () => {
    expect(levenshteinDistance('', 'abc')).toBe(3)
    expect(levenshteinDistance('abc', '')).toBe(3)
  })

  it('returns zero for equal strings', () => {
    expect(levenshteinDistance('tomato', 'tomato')).toBe(0)
  })

  it('counts substitutions, insertions and deletions', () => {
    expect(levenshteinDistance('kitten', 'sitting')).toBe(3)
    expect(levenshteinDistance('onion', 'onin')).toBe(1)
  })
})

describe('similarity', () => {
  it('returns 1 for equal strings and 0 for very different ones', () => {
    expect(similarity('olive oil', 'olive oil')).toBe(1)
    expect(similarity('abc', 'xyz')).toBe(0)
  })
})

describe('isSimilarEnough', () => {
  it('accepts close spellings and rejects short or missing values', () => {
    expect(isSimilarEnough('tomato', 'tomatoe')).toBe(true)
    expect(isSimilarEnough('tomato', 'onion')).toBe(false)
    expect(isSimilarEnough('', 'onion')).toBe(false)
    expect(isSimilarEnough('egg', 'eggplant')).toBe(false)
  })
})

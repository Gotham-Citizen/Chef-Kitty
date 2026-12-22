import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildFileName, downloadRecipe, extractTitle, shareRecipe, slugifyTitle } from './recipeShare'

const MARKDOWN = '# Egg Soup\n\n- 1 egg'

function setNavigatorValue(name: string, value: unknown) {
  Object.defineProperty(navigator, name, { value, configurable: true, writable: true })
}

function removeNavigatorValue(name: string) {
  Reflect.deleteProperty(navigator, name)
}

afterEach(() => {
  removeNavigatorValue('share')
  removeNavigatorValue('canShare')
  removeNavigatorValue('clipboard')
  removeNavigatorValue('userAgentData')
  vi.restoreAllMocks()
})

describe('extractTitle', () => {
  it('reads the first markdown heading', () => {
    expect(extractTitle('Some text\n\n## Tomato Egg Rice\n\nsteps')).toBe('Tomato Egg Rice')
  })

  it('returns an empty string when there is no heading', () => {
    expect(extractTitle('no heading here')).toBe('')
    expect(extractTitle('')).toBe('')
  })
})

describe('slugifyTitle', () => {
  it('lowercases and joins words with dashes', () => {
    expect(slugifyTitle('Tomato Egg Rice')).toBe('tomato-egg-rice')
  })

  it('keeps Chinese characters and drops symbols', () => {
    expect(slugifyTitle('番茄炒蛋 (米饭)')).toBe('番茄炒蛋-米饭')
  })

  it('falls back to "recipe" for an empty title', () => {
    expect(slugifyTitle('!!!')).toBe('recipe')
  })
})

describe('buildFileName', () => {
  it('uses the given title', () => {
    expect(buildFileName('# Ignored', 'Egg Soup')).toBe('egg-soup.md')
  })

  it('uses the heading when no title is given', () => {
    expect(buildFileName('# Egg Soup\n\nsteps')).toBe('egg-soup.md')
  })
})

describe('downloadRecipe', () => {
  it('clicks a temporary link that downloads the markdown file', () => {
    const click = vi.fn()
    const anchor = document.createElement('a')
    anchor.click = click
    vi.spyOn(document, 'createElement').mockReturnValue(anchor)

    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:recipe')
    const revokeObjectURL = vi.fn<(url: string) => void>()
    Object.assign(URL, { createObjectURL, revokeObjectURL })

    downloadRecipe(MARKDOWN, 'Egg Soup')

    const blob = createObjectURL.mock.calls[0][0] as Blob
    expect(blob.type).toBe('text/markdown;charset=utf-8')
    expect(anchor.download).toBe('egg-soup.md')
    expect(anchor.href).toBe('blob:recipe')
    expect(click).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:recipe')
    expect(document.body.contains(anchor)).toBe(false)
  })
})

describe('shareRecipe', () => {
  it('shares the markdown as text when the browser cannot share files', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    setNavigatorValue('share', share)

    await expect(shareRecipe(MARKDOWN, 'Egg Soup')).resolves.toBe('shared')

    const data = share.mock.calls[0][0] as ShareData
    expect(data.title).toBe('Egg Soup')
    expect(data.text).toBe(MARKDOWN)
    expect(data.files).toBeUndefined()
  })

  it('shares a markdown file when the browser supports file sharing', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    setNavigatorValue('share', share)
    setNavigatorValue('canShare', () => true)
    setNavigatorValue('userAgentData', { platform: 'Linux' })

    await expect(shareRecipe(MARKDOWN, 'Egg Soup')).resolves.toBe('shared')

    const data = share.mock.calls[0][0] as ShareData
    expect(data.files).toHaveLength(1)
    expect(data.files?.[0].name).toBe('egg-soup.md')
  })

  it('returns canceled when the user closes the share sheet', async () => {
    const abort = new Error('cancelled')
    abort.name = 'AbortError'
    setNavigatorValue('share', vi.fn().mockRejectedValue(abort))

    await expect(shareRecipe(MARKDOWN, 'Egg Soup')).resolves.toBe('canceled')
  })

  it('copies to the clipboard when sharing fails', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setNavigatorValue('share', vi.fn().mockRejectedValue(new Error('share is blocked')))
    setNavigatorValue('clipboard', { writeText })

    await expect(shareRecipe(MARKDOWN, 'Egg Soup')).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalledWith(MARKDOWN)
  })

  it('copies to the clipboard when the browser has no share API', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setNavigatorValue('clipboard', { writeText })

    await expect(shareRecipe(MARKDOWN, 'Egg Soup')).resolves.toBe('copied')
  })

  it('returns an empty result when copying fails', async () => {
    setNavigatorValue('clipboard', { writeText: vi.fn().mockRejectedValue(new Error('denied')) })

    await expect(shareRecipe(MARKDOWN, 'Egg Soup')).resolves.toBe('')
  })
})

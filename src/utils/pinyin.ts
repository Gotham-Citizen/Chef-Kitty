type PinyinFunction = typeof import("pinyin-pro").pinyin

let pinyinFn: PinyinFunction | null = null
let libPromise: Promise<void> | null = null

export function loadPinyin(): Promise<void> {
  if (!libPromise) {
    libPromise = import("pinyin-pro").then(m => {
      pinyinFn = m.pinyin
    })
  }
  return libPromise
}

const pinyinCache = new Map<string, string>()
const initialsCache = new Map<string, string>()

export function getPinyin(text: string): string {
  if (!pinyinFn) return ""
  const cached = pinyinCache.get(text)
  if (cached !== undefined) return cached
  const value = pinyinFn(text, { toneType: "none", type: "array", nonZh: "consecutive" })
    .join("")
    .toLowerCase()
  pinyinCache.set(text, value)
  return value
}

export function getPinyinInitials(text: string): string {
  if (!pinyinFn) return ""
  const cached = initialsCache.get(text)
  if (cached !== undefined) return cached
  const value = pinyinFn(text, { toneType: "none", type: "array" })
    .map(syllable => syllable[0])
    .join("")
    .toLowerCase()
  initialsCache.set(text, value)
  return value
}

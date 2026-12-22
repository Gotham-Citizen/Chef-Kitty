import { useState, useRef, useEffect, useCallback } from "react"
import type { ChangeEvent, FormEvent, KeyboardEvent as ReactKeyboardEvent } from "react"
import KittyRecipe from "./KittyRecipe"
import IngredientsList from "./IngredientsList"
import RecipesModal from "./RecipesModal"
import SavedLimitModal from "./SavedLimitModal"
import RecipeViewer from "./RecipeViewer"
import CelebrationEffect from "./CelebrationEffect"
import PromptDialog from "./PromptDialog"
import { RefreshIcon, DownloadIcon, ShareIcon } from "./Icons"
import { getRecipeFromGroq, isRateLimitedError } from "../src/ai"
import { getDishImage } from "../src/utils/dishImage"
import { downloadRecipe, shareRecipe, extractTitle } from "../src/utils/recipeShare"
import { useTranslation } from 'react-i18next';
import INGREDIENTS from "../src/ingredients"
import useLocalStorage from "../src/utils/useLocalStorage"
import { cleanupSavedRecipeTags } from "../src/utils/savedRecipeTags"
import { prefersReducedMotion } from "../src/utils/reducedMotion"
import { detectInputLanguage } from "../src/utils/i18n"
import { similarity, isSimilarEnough } from "../src/utils/levenshtein"
import { getPinyin, getPinyinInitials, loadPinyin } from "../src/utils/pinyin"
import type {
  DuplicateIngredientPrompt,
  DuplicateRecipePrompt,
  PendingSave,
  RecipeEntry,
  RecipeLanguage,
  RecipeMeta,
  ViewingRecipe,
} from "../src/types"

const SAVED_LIMIT = 50

const SUGGESTIONS_ID = "ingredient-suggestions"
const suggestionOptionId = (index: number) => `ingredient-option-${index}`

interface MainProps {
  isRecipesModalOpen: boolean
  onCloseRecipesModal: () => void
  isHistory: boolean
}

function normalizeIngredients(ingredients?: string[]): string[] {
  return (ingredients || []).map(i => i.trim().toLowerCase()).sort()
}

export default function Main({ isRecipesModalOpen, onCloseRecipesModal, isHistory }: MainProps) {
  const { t, i18n } = useTranslation();
  const [recipe, setRecipe] = useState("")
  const [ingredients, setIngredients] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [errorIsInput, setErrorIsInput] = useState(false)
  const [inputValue, setInputValue] = useState("")
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [highlightIndex, setHighlightIndex] = useState(-1)
  const recipeSection = useRef<HTMLElement | null>(null)
  const blurTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  // One-time cleanup for saved recipes written before duplicate tags were blocked.
  // Runs before useLocalStorage reads the saved list.
  useState(() => {
    cleanupSavedRecipeTags()
  })

  const [history, setHistory] = useLocalStorage<RecipeEntry[]>("chef-kitty-history", [])
  const [savedRecipes, setSavedRecipes] = useLocalStorage<RecipeEntry[]>("chef-kitty-saved", [])

  const [recipeMeta, setRecipeMeta] = useState<RecipeMeta | null>(null)
  const [viewingRecipe, setViewingRecipe] = useState<ViewingRecipe | null>(null)
  const [pendingSave, setPendingSave] = useState<PendingSave | null>(null)
  const [duplicateIngredientPrompt, setDuplicateIngredientPrompt] = useState<DuplicateIngredientPrompt | null>(null)
  const [pendingIngredients, setPendingIngredients] = useState<string[] | null>(null)
  const [duplicateRecipePrompt, setDuplicateRecipePrompt] = useState<DuplicateRecipePrompt | null>(null)
  const [photoUrl, setPhotoUrl] = useState("")
  const [generatedDishNames, setGeneratedDishNames] = useState<string[]>([])
  const [shareFeedback, setShareFeedback] = useState("")
  const [shareFeedbackIsError, setShareFeedbackIsError] = useState(false)
  const shareFeedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [celebrationKey, setCelebrationKey] = useState(0)
  const [showCelebration, setShowCelebration] = useState(false)
  const celebrationTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (blurTimeout.current) clearTimeout(blurTimeout.current)
    if (shareFeedbackTimer.current) clearTimeout(shareFeedbackTimer.current)
    if (celebrationTimer.current) clearTimeout(celebrationTimer.current)
  }, [])

  const recipeRequestRef = useRef(0)

  function makeHistoryEntryWithoutPhoto(recipe: string, ingredients: string[], language: RecipeLanguage, dishName: string, dishNameEn: string): RecipeEntry {
    return { id: Date.now(), recipe, ingredients, language, dishName, dishNameEn, photo: null, savedAt: new Date().toISOString() }
  }

  function saveToHistory(entry: RecipeEntry) {
    setHistory(prev => [entry, ...prev].slice(0, 5))
  }

  function updateHistoryPhoto(id: number, photo: string | null) {
    setHistory(prev => prev.map(r => (r.id === id ? { ...r, photo } : r)))
  }

  const storeSavedRecipe = useCallback((recipe: string, ingredients: string[], language: RecipeLanguage, dishName: string, dishNameEn: string, photo: string | null) => {
    setSavedRecipes(prev => {
      if (prev.some(r => r.recipe === recipe)) return prev
      const entry: RecipeEntry = { id: Date.now(), recipe, ingredients, language, tags: [], dishName, dishNameEn, photo, savedAt: new Date().toISOString() }
      return [entry, ...prev].slice(0, SAVED_LIMIT)
    })
    setCelebrationKey(k => k + 1)
    setShowCelebration(true)
    if (celebrationTimer.current) clearTimeout(celebrationTimer.current)
    celebrationTimer.current = setTimeout(() => setShowCelebration(false), 4500)
  }, [setSavedRecipes])

  const saveToSaved = useCallback((recipe: string, ingredients: string[], language: RecipeLanguage, dishName: string, dishNameEn: string, photo: string | null) => {
    if (savedRecipes.length >= SAVED_LIMIT) {
      setPendingSave({ recipe, ingredients, language, dishName, dishNameEn, photo })
      return
    }
    storeSavedRecipe(recipe, ingredients, language, dishName, dishNameEn, photo)
  }, [savedRecipes, storeSavedRecipe])

  const handleReplaceForPendingSave = useCallback((id: number) => {
    setSavedRecipes(prev => prev.filter(r => r.id !== id))
    if (pendingSave) {
      storeSavedRecipe(pendingSave.recipe, pendingSave.ingredients, pendingSave.language, pendingSave.dishName, pendingSave.dishNameEn, pendingSave.photo)
    }
    setPendingSave(null)
  }, [pendingSave, storeSavedRecipe, setSavedRecipes])

  const deleteSavedRecipe = useCallback((id: number) => {
    setSavedRecipes(prev => prev.filter(r => r.id !== id))
  }, [setSavedRecipes])

  const deleteHistoryItem = useCallback((id: number) => {
    setHistory(prev => prev.filter(r => r.id !== id))
  }, [setHistory])

  const updateSavedTags = useCallback((id: number, tags: string[]) => {
    setSavedRecipes(prev => prev.map(r => (r.id === id ? { ...r, tags } : r)))
  }, [setSavedRecipes])

  const renameSavedTag = useCallback((oldTag: string, newTag: string) => {
    const oldKey = oldTag.trim().toLowerCase()
    setSavedRecipes(prev => prev.map(r => {
      const tags: string[] = []
      const seen = new Set<string>()
      for (const x of r.tags || []) {
        const mapped = x.trim().toLowerCase() === oldKey ? newTag : x
        const key = mapped.trim().toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        tags.push(mapped)
      }
      return { ...r, tags }
    }))
  }, [setSavedRecipes])

  const viewRecipeFromList = useCallback((entry: RecipeEntry) => {
    setViewingRecipe({ recipe: entry.recipe, ingredients: entry.ingredients, language: entry.language, dishName: entry.dishName, dishNameEn: entry.dishNameEn, photo: entry.photo, fromSaved: !isHistory })
  }, [isHistory])

  function isValidIngredient(str: string): boolean {
    const trimmed = str.trim()
    if (trimmed.length === 0) return false
    if (!/\p{L}/u.test(trimmed)) return false
    if (/^\d+$/.test(trimmed)) return false
    if (trimmed.length < 2 && !/^\p{Script=Han}$/u.test(trimmed)) return false
    return true
  }

  function isSimilarIngredient(newIngredient: string, existingIngredients: string[]): boolean {
    const normalized = newIngredient.trim().toLowerCase()
    for (const existing of existingIngredients) {
      const existingNorm = existing.trim().toLowerCase()
      if (normalized === existingNorm) return true

      const shorter = normalized.length <= existingNorm.length ? normalized : existingNorm
      const longer = normalized.length <= existingNorm.length ? existingNorm : normalized
      const escaped = shorter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const pattern = new RegExp(`\\b${escaped}\\b`)
      if (pattern.test(longer)) return true

      if (isSimilarEnough(normalized, existingNorm, 0.8)) return true
    }
    return false
  }

  // A generated recipe is stale as soon as the ingredient list changes.
  function clearStaleRecipe() {
    setRecipe("")
    setRecipeMeta(null)
    setPhotoUrl("")
    setGeneratedDishNames([])
  }

  function addIngredient(ingredient: string) {
    if (!isValidIngredient(ingredient)) {
      setError(t("errorInvalidIngredient"))
      setErrorIsInput(true)
      return
    }
    if (isSimilarIngredient(ingredient, ingredients)) {
      setError(t("errorDuplicateIngredient"))
      setErrorIsInput(true)
      return
    }
    setIngredients(prevIngredients => [...prevIngredients, ingredient.trim()])
    clearStaleRecipe()
  }

  const filterSuggestions = useCallback((value: string) => {
    if (value.trim().length === 0) {
      setSuggestions([])
      setShowSuggestions(false)
      setHighlightIndex(-1)
      return
    }
    const uiLang = (i18n.language || "en").toLowerCase().split("-")[0]
    const inputLang: RecipeLanguage = uiLang === "zh" ? "zh" : uiLang === "es" ? "es" : "en"
    const isZh = inputLang === "zh"
    const items = INGREDIENTS[inputLang] || INGREDIENTS.en
    const lowerValue = value.toLowerCase()

    const matchesText = (item: string) => {
      if (item.toLowerCase().includes(lowerValue)) return true
      if (isZh && (getPinyin(item).includes(lowerValue) || getPinyinInitials(item).includes(lowerValue))) {
        return true
      }
      return false
    }
    const matched = items.filter(matchesText)

    let final: string[]
    if (matched.length === 0) {
      final = items
        .map(item => {
          let score = similarity(item.toLowerCase(), lowerValue)
          if (isZh) {
            score = Math.max(score, similarity(getPinyin(item), lowerValue))
          }
          return { item, score }
        })
        .filter(({ score }) => score >= 0.6)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
        .map(({ item }) => item)
    } else {
      const hasExact = matched.some(item =>
        item.toLowerCase() === lowerValue || (isZh && getPinyin(item) === lowerValue)
      )
      const deduped = hasExact
        ? matched.filter(item => {
          if (item.toLowerCase() === lowerValue || (isZh && getPinyin(item) === lowerValue)) return true
          const words = item.toLowerCase().split(/\s+/)
          return words[words.length - 1] !== lowerValue
        })
        : matched

      final = deduped.slice(0, 10)
    }
    setSuggestions(final)
    setShowSuggestions(final.length > 0)
    setHighlightIndex(-1)
  }, [i18n])

  useEffect(() => {
    if (!(i18n.language || "").toLowerCase().startsWith("zh")) return
    loadPinyin().then(() => {
      setInputValue(prev => {
        if (prev.trim()) filterSuggestions(prev)
        return prev
      })
    })
  }, [i18n.language, filterSuggestions])

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (highlightIndex >= 0 && suggestions[highlightIndex]) {
      addIngredient(suggestions[highlightIndex])
      setInputValue("")
      setSuggestions([])
      setShowSuggestions(false)
      setHighlightIndex(-1)
      return
    }
    addIngredient(inputValue)
    setInputValue("")
    setSuggestions([])
    setShowSuggestions(false)
    setHighlightIndex(-1)
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    const value = e.target.value
    setInputValue(value)
    filterSuggestions(value)
  }

  function handleKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setHighlightIndex(prev =>
        prev < suggestions.length - 1 ? prev + 1 : 0
      )
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setHighlightIndex(prev =>
        prev > 0 ? prev - 1 : suggestions.length - 1
      )
    } else if (e.key === "Escape") {
      setShowSuggestions(false)
      setSuggestions([])
      setHighlightIndex(-1)
    }
  }

  function selectSuggestion(item: string) {
    addIngredient(item)
    setInputValue("")
    setSuggestions([])
    setShowSuggestions(false)
    setHighlightIndex(-1)
  }

  function handleInputFocus() {
    if (inputValue.trim().length > 0) {
      filterSuggestions(inputValue)
    }
  }

  function handleInputBlur() {
    if (blurTimeout.current) {
      clearTimeout(blurTimeout.current)
    }
    blurTimeout.current = setTimeout(() => {
      setShowSuggestions(false)
      setSuggestions([])
      setHighlightIndex(-1)
    }, 150)
  }

  function removeIngredient(index: number) {
    setIngredients(prevIngredients => prevIngredients.filter((_, i) => i !== index))
    clearStaleRecipe()
  }

  useEffect(() => {
    if (recipeSection.current && recipe)
      recipeSection.current.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" })
  }, [recipe])

  function handleGetRecipe(ingredients: string[]) {
    const normalized = normalizeIngredients(ingredients)

    const savedMatch = savedRecipes.find(r => {
      const rNorm = normalizeIngredients(r.ingredients)
      return JSON.stringify(normalized) === JSON.stringify(rNorm)
    })
    if (savedMatch) {
      setDuplicateIngredientPrompt({ ...savedMatch, source: "saved" })
      setPendingIngredients(ingredients)
      return
    }

    const historyMatch = history.find(r => {
      const rNorm = normalizeIngredients(r.ingredients)
      return JSON.stringify(normalized) === JSON.stringify(rNorm)
    })
    if (historyMatch) {
      setDuplicateIngredientPrompt({ ...historyMatch, source: "history" })
      setPendingIngredients(ingredients)
      return
    }

    getRecipe(ingredients)
  }

  function handleDuplicateIngredientChoice(viewSaved: boolean) {
    const prompt = duplicateIngredientPrompt
    if (viewSaved && prompt) {
      setViewingRecipe({
        recipe: prompt.recipe,
        ingredients: prompt.ingredients,
        language: prompt.language,
        dishName: prompt.dishName,
        dishNameEn: prompt.dishNameEn,
        photo: prompt.photo,
      })
    } else if (pendingIngredients) {
      getRecipe(pendingIngredients, prompt?.dishName ? [prompt.dishName] : [])
    }
    setDuplicateIngredientPrompt(null)
    setPendingIngredients(null)
  }

  function handleViewDuplicateRecipe() {
    if (!duplicateRecipePrompt) return
    const { recipeMarkdown, ingredients, language, dishName, dishNameEn } = duplicateRecipePrompt
    const entry = makeHistoryEntryWithoutPhoto(recipeMarkdown, ingredients, language, dishName, dishNameEn)
    saveToHistory(entry)
    setGeneratedDishNames(prev => [...prev, dishName].filter(Boolean).slice(-10))
    setViewingRecipe({ recipe: recipeMarkdown, photo: "", ingredients, language, dishName, dishNameEn })
    setDuplicateRecipePrompt(null)
    getDishImage(dishName, dishNameEn)
      .catch(() => null)
      .then(photo => {
        updateHistoryPhoto(entry.id, photo)
        setViewingRecipe(prev =>
          prev && prev.recipe === recipeMarkdown ? { ...prev, photo } : prev
        )
      })
  }

  async function getRecipe(ingredients: string[], existingDishes: string[] = []) {
    setRecipe("")
    setRecipeMeta(null)
    setPhotoUrl("")
    setLoading(true)
    setError("")
    setErrorIsInput(false)
    try {
      const recipeLanguage = detectInputLanguage(ingredients, i18n.language)
      let recipeData = await getRecipeFromGroq(ingredients, recipeLanguage, existingDishes)
      let recipeMarkdown = recipeData.recipe
      let dishName = recipeData.dishName || extractTitle(recipeMarkdown) || ""
      let dishNameEn = recipeData.dishNameEn || ""
      if (!recipeMarkdown) throw new Error(t("errorNoRecipe"))
      if (existingDishes.length > 0) {
        let retries = 0
        const retryDelays = [800, 1600]
        const isDuplicateRecipe = () =>
          dishName && existingDishes.some(name => name.trim().toLowerCase() === dishName.trim().toLowerCase())
        while (isDuplicateRecipe() && retries < 2) {
          await new Promise(resolve => setTimeout(resolve, retryDelays[retries] ?? 1600))
          recipeData = await getRecipeFromGroq(ingredients, recipeLanguage, existingDishes)
          recipeMarkdown = recipeData.recipe
          dishName = recipeData.dishName || extractTitle(recipeMarkdown) || ""
          dishNameEn = recipeData.dishNameEn || ""
          retries++
        }
        if (isDuplicateRecipe()) {
          setLoading(false)
          setDuplicateRecipePrompt({ recipeMarkdown, ingredients, language: recipeLanguage, dishName, dishNameEn })
          return
        }
      }
      const requestId = ++recipeRequestRef.current
      setRecipe(recipeMarkdown)
      setRecipeMeta({ ingredients: [...ingredients], language: recipeLanguage, dishName, dishNameEn })
      setGeneratedDishNames([...existingDishes, dishName].filter(Boolean).slice(-10))
      const entry = makeHistoryEntryWithoutPhoto(recipeMarkdown, ingredients, recipeLanguage, dishName, dishNameEn)
      saveToHistory(entry)
      getDishImage(dishName, dishNameEn)
        .catch(() => null)
        .then(photo => {
          if (recipeRequestRef.current !== requestId) return
          setPhotoUrl(photo ?? "")
          updateHistoryPhoto(entry.id, photo)
        })
    } catch (err) {
      const isRateLimited = isRateLimitedError(err)
      const message = err instanceof Error ? err.message : ""
      setError(isRateLimited ? t("errorBusy") : (message || t("errorNoRecipe")))
      setErrorIsInput(false)
    } finally {
      setLoading(false)
    }
  }

  // The listbox only exists while suggestions show; a dangling aria-controls
  // would point at an element that is not in the DOM.
  const isSuggestionListOpen = showSuggestions && suggestions.length > 0

  const isDuplicateIngredientFromHistory = duplicateIngredientPrompt?.source === "history"
  const viewingRecipeFromHistory = !viewingRecipe?.fromSaved

  const handleDeleteRecipe = useCallback((recipe: RecipeEntry) => {
    if (isHistory) {
      deleteHistoryItem(recipe.id)
    } else {
      deleteSavedRecipe(recipe.id)
    }
  }, [isHistory, deleteHistoryItem, deleteSavedRecipe])

  const closeRecipeViewer = useCallback(() => setViewingRecipe(null), [])

  const handleSaveViewingRecipe = useCallback(() => {
    if (!viewingRecipe) return
    saveToSaved(viewingRecipe.recipe, viewingRecipe.ingredients, viewingRecipe.language, viewingRecipe.dishName, viewingRecipe.dishNameEn, viewingRecipe.photo)
  }, [viewingRecipe, saveToSaved])

  const showShareFeedback = useCallback((message: string, isError = false) => {
    setShareFeedback(message)
    setShareFeedbackIsError(isError)
    if (shareFeedbackTimer.current) clearTimeout(shareFeedbackTimer.current)
    shareFeedbackTimer.current = setTimeout(() => setShareFeedback(""), 3000)
  }, [])

  async function handleShareRecipe() {
    const title = recipeMeta?.dishName || extractTitle(recipe) || ""
    const result = await shareRecipe(recipe, title)
    if (result === "copied") showShareFeedback(t("copiedToClipboard"))
    else if (!result) showShareFeedback(t("copyFailed"), true)
  }

  const viewerOnSave = viewingRecipe && viewingRecipeFromHistory ? handleSaveViewingRecipe : null

  return (
    <main id="main-content" tabIndex={-1}>
      <form className="add-ingredient-form" onSubmit={handleSubmit} autoComplete="off">
        <div className="input-wrapper">
          <input
            type="text"
            placeholder={t("ingredientPlaceholder")}
            aria-label={t("addIngredient")}
            role="combobox"
            aria-expanded={isSuggestionListOpen}
            aria-controls={isSuggestionListOpen ? SUGGESTIONS_ID : undefined}
            aria-invalid={errorIsInput || undefined}
            aria-describedby={errorIsInput ? "ingredient-error" : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              highlightIndex >= 0 && suggestions[highlightIndex] ? suggestionOptionId(highlightIndex) : undefined
            }
            name="ingredient"
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={handleInputFocus}
            onBlur={handleInputBlur}
            autoComplete="off"
          />
          {showSuggestions && suggestions.length > 0 && (
            <ul
              className="suggestions-dropdown"
              id={SUGGESTIONS_ID}
              role="listbox"
              aria-label={t("suggestions")}
            >
              {suggestions.map((item, index) => (
                <li
                  key={`${item}-${index}`}
                  id={suggestionOptionId(index)}
                  role="option"
                  aria-selected={index === highlightIndex}
                  className={index === highlightIndex ? "highlighted" : ""}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    selectSuggestion(item)
                  }}
                  onMouseEnter={() => setHighlightIndex(index)}
                >
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit">{t("addIngredient")}</button>
      </form>
      {ingredients.length ?
        <IngredientsList
          ingredients={ingredients}
          getRecipe={handleGetRecipe}
          removeIngredient={removeIngredient}
          loading={loading}
          hasRecipe={Boolean(recipe)}
        /> : null}
      <section className="loading-container" aria-live="polite" aria-atomic="true">
        {loading && <p>{t("generatingRecipe")}</p>}
      </section>
      <section className="error-container" aria-live="assertive" aria-atomic="true">
        {error && (
          <>
            <p id="ingredient-error" className="error-message">{error}</p>
            <button type="button" onClick={() => { setError(""); setErrorIsInput(false) }}>{t("errorClose")}</button>
          </>
        )}
      </section>
      {recipe ? (
        <div className="recipe-section">
          <KittyRecipe recipe={recipe} photo={photoUrl} dishName={recipeMeta?.dishName} dishNameEn={recipeMeta?.dishNameEn} sectionRef={recipeSection} />
          <div className="recipe-actions">
            <button type="button" className="btn btn--secondary" onClick={() => recipeMeta && getRecipe(recipeMeta.ingredients, generatedDishNames)} disabled={loading}>
              <RefreshIcon />
              {t("regenerate")}
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => downloadRecipe(recipe, recipeMeta?.dishName)}>
              <DownloadIcon />
              {t("downloadRecipe")}
            </button>
            <button type="button" className="btn btn--secondary" onClick={handleShareRecipe}>
              <ShareIcon />
              {t("shareRecipe")}
            </button>
            {shareFeedback && (
              <p role="status" className={shareFeedbackIsError ? "recipe-action-feedback error" : "recipe-action-feedback"}>{shareFeedback}</p>
            )}
            {!savedRecipes.some(r => r.recipe === recipe) && recipeMeta && (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => recipeMeta && saveToSaved(recipe, recipeMeta.ingredients, recipeMeta.language, recipeMeta.dishName, recipeMeta.dishNameEn, photoUrl)}
              >
                {t("saveRecipe")}
              </button>
            )}
          </div>
        </div>
      ) : null}

      {duplicateIngredientPrompt && (
        <PromptDialog
          title={t("duplicateIngredientTitle")}
          message={isDuplicateIngredientFromHistory ? t("duplicateIngredientHistoryMessage") : t("duplicateIngredientSavedMessage")}
          onClose={() => { setDuplicateIngredientPrompt(null); setPendingIngredients(null) }}
          t={t}
        >
          <button type="button" className="btn btn--primary" onClick={() => handleDuplicateIngredientChoice(true)}>
            {isDuplicateIngredientFromHistory ? t("duplicateIngredientViewHistory") : t("duplicateIngredientViewSaved")}
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => handleDuplicateIngredientChoice(false)}>
            {t("duplicateIngredientGenerateNew")}
          </button>
        </PromptDialog>
      )}

      {duplicateRecipePrompt && (
        <PromptDialog
          title={t("duplicateRecipeTitle")}
          message={t("duplicateRecipeMessage")}
          onClose={() => setDuplicateRecipePrompt(null)}
          t={t}
        >
          <button type="button" className="btn btn--primary" onClick={handleViewDuplicateRecipe}>
            {t("duplicateRecipeView")}
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => setDuplicateRecipePrompt(null)}>
            {t("duplicateRecipeCancel")}
          </button>
        </PromptDialog>
      )}

      {isRecipesModalOpen && (
        <RecipesModal
          isHistory={isHistory}
          recipes={isHistory ? history : savedRecipes}
          savedLimit={SAVED_LIMIT}
          onDelete={handleDeleteRecipe}
          onViewRecipe={viewRecipeFromList}
          onUpdateTags={updateSavedTags}
          onRenameTag={renameSavedTag}
          onClose={onCloseRecipesModal}
          t={t}
        />
      )}

      {pendingSave && (
        <SavedLimitModal
          recipes={savedRecipes}
          limit={SAVED_LIMIT}
          onDelete={handleReplaceForPendingSave}
          onCancel={() => setPendingSave(null)}
          t={t}
        />
      )}

      <RecipeViewer
        recipe={viewingRecipe?.recipe}
        photo={viewingRecipe?.photo}
        dishName={viewingRecipe?.dishName}
        dishNameEn={viewingRecipe?.dishNameEn}
        isSaved={viewingRecipe ? viewingRecipeFromHistory && savedRecipes.some(r => r.recipe === viewingRecipe.recipe) : false}
        onSave={viewerOnSave}
        onClose={closeRecipeViewer}
        t={t}
      />

      {showCelebration && !prefersReducedMotion() && <CelebrationEffect key={celebrationKey} />}
    </main>
  )
}

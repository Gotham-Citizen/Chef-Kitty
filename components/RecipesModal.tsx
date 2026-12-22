import { useState, useMemo, memo } from "react"
import type { FocusEvent, KeyboardEvent as ReactKeyboardEvent } from "react"
import { TrashIcon, EditIcon } from "./Icons"
import DialogCloseButton from "./DialogCloseButton"
import Modal from "./Modal"
import PromptDialog from "./PromptDialog"
import { formatIngredientsPreview, formatRecipeDate } from "../src/utils/recipePreview"
import type { RecipeEntry, Translate } from "../src/types"

interface RecipesModalProps {
  recipes: RecipeEntry[]
  isHistory: boolean
  savedLimit: number
  onDelete: (recipe: RecipeEntry) => void
  onViewRecipe: (recipe: RecipeEntry) => void
  onUpdateTags: (id: number, tags: string[]) => void
  onRenameTag: (oldTag: string, newTag: string) => void
  onClose: () => void
  t: Translate
}

type DuplicateTagPrompt = {
  recipeId: number
  typedTag: string
  existingTag: string
} & ({ mode: "add" } | { mode: "rename"; oldTag: string } | { mode: "onRecipe" })

function RecipesModal({ recipes, isHistory, savedLimit, onDelete, onViewRecipe, onUpdateTags, onRenameTag, onClose, t }: RecipesModalProps) {
  const title = isHistory ? t("history") : t("savedRecipes")
  const emptyMessage = isHistory ? t("noHistory") : t("noSavedRecipes")
  const dateKey = isHistory ? "searchedOn" : "savedOn"
  const showTags = !isHistory
  const [activeTags, setActiveTags] = useState<string[]>([])
  const [editingRecipeId, setEditingRecipeId] = useState<number | null>(null)
  const [editingTag, setEditingTag] = useState<string | null>(null)
  const [draftTag, setDraftTag] = useState("")
  const [tagRenameDraft, setTagRenameDraft] = useState("")
  const [duplicateTagPrompt, setDuplicateTagPrompt] = useState<DuplicateTagPrompt | null>(null)

  const allTags = useMemo(() => {
    const seen = new Map<string, string>()
    for (const recipe of recipes) {
      for (const tag of recipe.tags || []) {
        const trimmed = tag.trim()
        const key = trimmed.toLowerCase()
        if (key && !seen.has(key)) seen.set(key, trimmed)
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b))
  }, [recipes])

  const tagFilteredRecipes = useMemo(() => {
    if (activeTags.length === 0) return recipes
    return recipes.filter(recipe =>
      activeTags.every(tag => (recipe.tags || []).some(t => t.trim().toLowerCase() === tag.toLowerCase()))
    )
  }, [recipes, activeTags])

  const isEmptyFiltered = activeTags.length > 0 && tagFilteredRecipes.length === 0

  function toggleTag(tag: string) {
    setActiveTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])
  }

  function startTagEditing(recipe: RecipeEntry, tag?: string) {
    setEditingRecipeId(recipe.id)
    setEditingTag(tag ?? null)
    setTagRenameDraft(tag ?? "")
    if (!tag) setDraftTag("")
  }

  function findExistingTag(tag: string, excludeKey?: string): string | undefined {
    const key = tag.trim().toLowerCase()
    return recipes
      .flatMap(r => r.tags || [])
      .find(x => {
        const normalized = x.trim().toLowerCase()
        return normalized === key && normalized !== excludeKey
      })
  }

  function commitTag(recipe: RecipeEntry) {
    const tag = draftTag.trim()
    if (!tag) return
    const tagKey = tag.toLowerCase()
    const onRecipe = (recipe.tags || []).find(x => x.trim().toLowerCase() === tagKey)
    if (onRecipe) {
      setDuplicateTagPrompt({ mode: "onRecipe", recipeId: recipe.id, typedTag: tag, existingTag: onRecipe })
      setDraftTag("")
      setEditingRecipeId(null)
      return
    }
    const existingTag = findExistingTag(tag)
    if (existingTag) {
      setDuplicateTagPrompt({ mode: "add", recipeId: recipe.id, typedTag: tag, existingTag })
      setDraftTag("")
      setEditingRecipeId(null)
      return
    }
    onUpdateTags(recipe.id, [...(recipe.tags || []), tag])
    setDraftTag("")
  }

  function commitTagRename(recipe: RecipeEntry, oldTag: string) {
    const newTag = tagRenameDraft.trim()
    const oldKey = oldTag.trim().toLowerCase()
    if (!newTag || newTag === oldTag) {
      setEditingTag(null)
      setTagRenameDraft("")
      return
    }
    const existingTag = findExistingTag(newTag, oldKey)
    if (existingTag) {
      setDuplicateTagPrompt({ mode: "rename", recipeId: recipe.id, typedTag: newTag, existingTag, oldTag })
      setEditingTag(null)
      setTagRenameDraft("")
      return
    }
    onRenameTag(oldTag, newTag)
    setActiveTags(prev => prev.map(t => t.trim().toLowerCase() === oldKey ? newTag : t))
    setEditingTag(null)
    setTagRenameDraft("")
  }

  function handleKeyDown(e: ReactKeyboardEvent<HTMLElement>, onCommit: () => void) {
    if (e.key === "Enter") {
      e.preventDefault()
      onCommit()
      setEditingRecipeId(null)
    } else if (e.key === "Escape") {
      e.preventDefault()
      setEditingRecipeId(null)
      setEditingTag(null)
      setDraftTag("")
      setTagRenameDraft("")
    }
  }

  function handleTagKeyDown(e: ReactKeyboardEvent<HTMLInputElement>, recipe: RecipeEntry) {
    handleKeyDown(e, () => commitTag(recipe))
  }

  function handleRenameKeyDown(e: ReactKeyboardEvent<HTMLInputElement>, recipe: RecipeEntry, tag: string) {
    handleKeyDown(e, () => commitTagRename(recipe, tag))
  }

  function removeTag(recipe: RecipeEntry, tag: string) {
    const key = tag.trim().toLowerCase()
    onUpdateTags(recipe.id, (recipe.tags || []).filter(x => x.trim().toLowerCase() !== key))
    setActiveTags(prev => prev.filter(t => t.toLowerCase() !== key))
  }

  function handleTagBlur(e: FocusEvent<HTMLInputElement>, recipe: RecipeEntry) {
    const related = e.relatedTarget
    if (related instanceof Element && related.closest(".tag-input")) return
    commitTagRename(recipe, editingTag ?? "")
    setEditingRecipeId(null)
  }

  function handleDraftBlur(e: FocusEvent<HTMLInputElement>, recipe: RecipeEntry) {
    const related = e.relatedTarget
    if (related instanceof Element && related.closest(".recipes-modal-item-tags")) return
    commitTag(recipe)
    setEditingRecipeId(null)
  }

  return (
    <>
      <Modal
        overlayClassName="overlay recipes-modal-overlay"
        modalClassName="recipes-modal"
        ariaLabel={title}
        onClose={onClose}
      >
        <div className="recipes-modal-header">
          <div className="recipes-modal-title">
            <h2>{title}</h2>
            {isHistory ? (
              <span className="recipes-modal-subtitle">{t("recentHistoryLabel")}</span>
            ) : (
              <span className="recipes-modal-subtitle">{t("saveLimitSubtitle", { n: savedLimit })}</span>
            )}
          </div>
          <DialogCloseButton onClick={onClose} label={t("closeDialog")} />
        </div>

        {showTags && allTags.length > 0 && (
          <div className="recipes-modal-filter">
            <div className="recipes-modal-filter-chips">
              <button
                type="button"
                className={activeTags.length === 0 ? "tag-chip active" : "tag-chip"}
                aria-pressed={activeTags.length === 0}
                onClick={() => setActiveTags([])}
              >
                {t("allTags")}
              </button>
              {allTags.map(tag => (
                <button
                  type="button"
                  key={tag}
                  className={activeTags.includes(tag) ? "tag-chip active" : "tag-chip"}
                  aria-pressed={activeTags.includes(tag)}
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        {tagFilteredRecipes.length === 0 ? (
          <p className="recipes-modal-empty">{isEmptyFiltered ? t("noMatchingRecipes") : emptyMessage}</p>
        ) : (
          <ul className="recipes-modal-list">
            {tagFilteredRecipes.map(recipe => (
              <li key={recipe.id} className="recipes-modal-item">
                <div className="recipes-modal-item-content">
                  <button
                    type="button"
                    className="recipes-modal-item-open"
                    onClick={() => onViewRecipe(recipe)}
                  >
                    <span className="recipes-modal-item-ingredients">
                      {formatIngredientsPreview(recipe.ingredients)}
                    </span>
                  </button>
                  <div className="recipes-modal-item-meta">
                    <span className="recipes-modal-item-date">
                      {t(dateKey, { date: formatRecipeDate(recipe.savedAt) })}
                    </span>
                    {/* hidden, not removed, while editing: keeps the row height
                        so the date and tags do not move */}
                    {showTags && (
                      <button
                        type="button"
                        className={editingRecipeId === recipe.id ? "edit-tags-btn edit-tags-btn--hidden" : "edit-tags-btn"}
                        onClick={() => startTagEditing(recipe)}
                        aria-label={t("editTags")}
                      >
                        <EditIcon />
                      </button>
                    )}
                  </div>
                  {showTags && ((recipe.tags || []).length > 0 || editingRecipeId === recipe.id) && (
                    <div className="recipes-modal-item-tags">
                      {(recipe.tags || []).map(tag => (
                        editingRecipeId === recipe.id && editingTag === tag ? (
                          <input
                            key={tag}
                            className="tag-input"
                            aria-label={t("renameTag")}
                            value={tagRenameDraft}
                            onChange={e => setTagRenameDraft(e.target.value)}
                            onClick={e => e.stopPropagation()}
                            onKeyDown={e => handleRenameKeyDown(e, recipe, tag)}
                            onBlur={e => handleTagBlur(e, recipe)}
                            autoFocus
                          />
                        ) : editingRecipeId === recipe.id ? (
                          <span key={tag} className="tag-chip">
                            <button
                              type="button"
                              className="tag-rename-btn"
                              onMouseDown={e => e.preventDefault()}
                              onClick={() => startTagEditing(recipe, tag)}
                            >
                              {tag}
                            </button>
                            <button
                              type="button"
                              className="tag-remove"
                              onMouseDown={e => e.preventDefault()}
                              onClick={() => removeTag(recipe, tag)}
                              aria-label={t("removeTag")}
                            >
                              ×
                            </button>
                          </span>
                        ) : (
                          <span key={tag} className="tag-chip tag-chip-static">{tag}</span>
                        )
                      ))}
                      {editingRecipeId === recipe.id && (
                        <input
                          className="tag-input"
                          value={draftTag}
                          onChange={e => setDraftTag(e.target.value)}
                          onClick={e => e.stopPropagation()}
                          onKeyDown={e => handleTagKeyDown(e, recipe)}
                          onBlur={e => handleDraftBlur(e, recipe)}
                          placeholder={t("addTagsPlaceholder")}
                          aria-label={t("addTagsLabel")}
                          autoFocus
                        />
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="delete-recipe-btn"
                  onClick={() => onDelete(recipe)}
                  aria-label={t("deleteRecipeName", { recipe: formatIngredientsPreview(recipe.ingredients) })}
                >
                  <TrashIcon />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {duplicateTagPrompt && (
        <PromptDialog
          title={t("duplicateTagTitle")}
          singleLineTitle
          message={
            duplicateTagPrompt.mode === "onRecipe"
              ? t("duplicateTagOnRecipeMessage", { tag: duplicateTagPrompt.existingTag })
              : t("duplicateTagMessage", { typed: duplicateTagPrompt.typedTag, existing: duplicateTagPrompt.existingTag })
          }
          onClose={() => setDuplicateTagPrompt(null)}
          t={t}
        >
          {duplicateTagPrompt.mode === "onRecipe" ? (
            <button type="button" className="btn btn--secondary" onClick={() => setDuplicateTagPrompt(null)}>
              {t("errorClose")}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  if (duplicateTagPrompt.mode === "rename") {
                    onRenameTag(duplicateTagPrompt.oldTag, duplicateTagPrompt.existingTag)
                    const oldKey = duplicateTagPrompt.oldTag.trim().toLowerCase()
                    setActiveTags(prev => prev.map(t => t.trim().toLowerCase() === oldKey ? duplicateTagPrompt.existingTag : t))
                  } else {
                    const recipe = recipes.find(r => r.id === duplicateTagPrompt.recipeId)
                    const exists = recipe?.tags?.some(t => t.trim().toLowerCase() === duplicateTagPrompt.existingTag.trim().toLowerCase())
                    if (recipe && !exists) onUpdateTags(recipe.id, [...(recipe.tags || []), duplicateTagPrompt.existingTag])
                  }
                  setDuplicateTagPrompt(null)
                }}
              >
                {t("duplicateTagSaveUnder", { existing: duplicateTagPrompt.existingTag })}
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => setDuplicateTagPrompt(null)}>
                {t("duplicateTagCancel")}
              </button>
            </>
          )}
        </PromptDialog>
      )}
    </>
  )
}

export default memo(RecipesModal)

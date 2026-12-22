import { useEffect, useRef, useState } from "react"
import { TrashIcon } from "./Icons"
import DialogCloseButton from "./DialogCloseButton"
import Modal from "./Modal"
import { formatIngredientsPreview, formatRecipeDate } from "../src/utils/recipePreview"
import type { RecipeCard, Translate } from "../src/types"

interface SavedLimitModalProps {
  recipes: RecipeCard[]
  limit: number
  onDelete: (id: number) => void
  onCancel: () => void
  t: Translate
}

function SavedLimitModal({ recipes, limit, onDelete, onCancel, t }: SavedLimitModalProps) {
  const [step, setStep] = useState<"warning" | "pick">("warning")
  const headingRef = useRef<HTMLHeadingElement>(null)
  const ariaLabel = step === "warning" ? t("saveLimitTitle") : t("saveLimitPickTitle")

  // The button that changed the step is gone, so move focus to the new heading.
  useEffect(() => {
    if (step === "pick") headingRef.current?.focus()
  }, [step])

  return (
    <Modal
      overlayClassName="overlay saved-limit-overlay"
      modalClassName="saved-limit-modal"
      ariaLabel={ariaLabel}
      onClose={onCancel}
    >
      <DialogCloseButton onClick={onCancel} label={t("closeDialog")} />
      {step === "warning" ? (
        <>
          <h2>{t("saveLimitTitle")}</h2>
          <p>{t("saveLimitMessage", { n: limit })}</p>
          <div className="saved-limit-actions">
            <button type="button" className="btn btn--primary" onClick={() => setStep("pick")}>
              {t("saveLimitDeleteAction")}
            </button>
            <button type="button" className="btn btn--secondary" onClick={onCancel}>
              {t("saveLimitGiveUp")}
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 ref={headingRef} tabIndex={-1}>{t("saveLimitPickTitle")}</h2>
          <p>{t("saveLimitPickHint")}</p>
          <ul className="saved-limit-list">
            {recipes.map(recipe => (
              <li key={recipe.id} className="saved-limit-item">
                <div className="saved-limit-item-content">
                  <div className="saved-limit-item-ingredients">
                    {formatIngredientsPreview(recipe.ingredients)}
                  </div>
                  <div className="saved-limit-item-date">
                    {t("savedOn", { date: formatRecipeDate(recipe.savedAt) })}
                  </div>
                </div>
                <button
                  type="button"
                  className="delete-recipe-btn"
                  onClick={() => onDelete(recipe.id)}
                  aria-label={t("deleteRecipeName", { recipe: formatIngredientsPreview(recipe.ingredients) })}
                >
                  <TrashIcon />
                </button>
              </li>
            ))}
          </ul>
          <div className="saved-limit-actions">
            <button type="button" className="btn btn--secondary" onClick={onCancel}>
              {t("saveLimitCancel")}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

export default SavedLimitModal

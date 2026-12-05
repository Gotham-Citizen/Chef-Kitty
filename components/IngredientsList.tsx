import { useTranslation } from 'react-i18next';
import type { RefObject } from "react"

interface IngredientsListProps {
  ingredients: string[]
  getRecipe: (ingredients: string[]) => void
  removeIngredient: (index: number) => void
  loading: boolean
  sectionRef: RefObject<HTMLDivElement | null>
  hasRecipe: boolean
}

export default function IngredientsList({ ingredients, getRecipe, removeIngredient, loading, sectionRef, hasRecipe }: IngredientsListProps) {
  const { t } = useTranslation()
  const ingredientsListItems = ingredients.map((ingredientItem, index) => (
    <li key={`${ingredientItem}-${index}`}>
      {ingredientItem}
      <button
        className="remove-ingredient-btn"
        aria-label={t("removeAriaLabel", { item: ingredientItem })}
        onClick={() => removeIngredient(index)}
      >
        ✕
      </button>
    </li>
  ))

  return (
    <section className={hasRecipe ? "ingredients-section with-recipe" : "ingredients-section"}>
      <h2>{t("ingredientsOnHand")}</h2>
      <ul className="ingredients-list" aria-live="polite">
        {ingredientsListItems}
      </ul>
      {ingredients.length <= 3 ?
        <p className="min-ingredients-hint">{t("minIngredients", { n: 4 })}</p> : !hasRecipe ?
          <div className="get-recipe-container">
            <div ref={sectionRef}>
              <h3>{t("readyForRecipe")}</h3>
              <p>{t("generateRecipe")}</p>
            </div>
            <button
              disabled={loading}
              onClick={() => { getRecipe(ingredients) }}
            >
              {loading ? t("loading") : t("getRecipe")}
            </button>
          </div> : null}
    </section>
  )
}

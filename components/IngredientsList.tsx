import { useTranslation } from 'react-i18next';

interface IngredientsListProps {
  ingredients: string[]
  getRecipe: (ingredients: string[]) => void
  removeIngredient: (index: number) => void
  loading: boolean
  hasRecipe: boolean
}

export default function IngredientsList({ ingredients, getRecipe, removeIngredient, loading, hasRecipe }: IngredientsListProps) {
  const { t } = useTranslation()
  const ingredientsListItems = ingredients.map((ingredientItem, index) => (
    <li key={`${ingredientItem}-${index}`}>
      {ingredientItem}
      <button
        type="button"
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
      <p className="sr-only" role="status">{`${t("ingredientsOnHand")} ${ingredients.join(", ")}`}</p>
      <ul className="ingredients-list">
        {ingredientsListItems}
      </ul>
      {ingredients.length <= 3 ?
        <p className="min-ingredients-hint">{t("minIngredients", { n: 4 })}</p> : !hasRecipe ?
          <div className="get-recipe-container">
            <div>
              <h3>{t("readyForRecipe")}</h3>
              <p>{t("generateRecipe")}</p>
            </div>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={loading}
              aria-busy={loading}
              onClick={() => { getRecipe(ingredients) }}
            >
              {loading ? t("loading") : t("getRecipe")}
            </button>
          </div> : null}
    </section>
  )
}

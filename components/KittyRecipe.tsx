import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import { useTranslation } from 'react-i18next';
import type { RefObject } from "react"
import { normalizeMarkdown } from '../src/utils/markdown'

interface KittyRecipeProps {
  recipe: string
  photo: string
  dishName?: string
  dishNameEn?: string
  sectionRef: RefObject<HTMLElement | null>
}

function KittyRecipe({ recipe, photo, dishName, dishNameEn, sectionRef }: KittyRecipeProps) {
  const { t } = useTranslation()
  return (
    <section className='suggested-recipe-container' ref={sectionRef}>
      <h2>{t("chefRecommends")} </h2>
      {/* Short live region: announce that a recipe is ready, not the whole text. */}
      <p className='sr-only' role='status'>{t("recipeReady")}</p>
      {photo && (
        <img
          className="recipe-photo"
          src={photo}
          alt={dishName || dishNameEn || t("dishPhotoAlt")}
          loading="lazy"
          decoding="async"
        />
      )}
      {/* Map markdown h1 to h2: the page already has one h1 in the header. */}
      <ReactMarkdown components={{ h1: ({ children }) => <h2>{children}</h2> }}>
        {normalizeMarkdown(recipe)}
      </ReactMarkdown>
    </section>
  )
}

export default memo(KittyRecipe)

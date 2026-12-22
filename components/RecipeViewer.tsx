import { memo, useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import ReactMarkdown from "react-markdown"
import { BookmarkIcon, DownloadIcon, ShareIcon } from "./Icons"
import DialogCloseButton from "./DialogCloseButton"
import Modal from "./Modal"
import { downloadRecipe, shareRecipe, extractTitle } from "../src/utils/recipeShare"
import { normalizeMarkdown } from "../src/utils/markdown"
import type { Translate } from "../src/types"

const markdownCache = new Map<string, ReactNode>()
const MAX_CACHE = 50

function trimCache(): void {
  if (markdownCache.size > MAX_CACHE) {
    const oldest = markdownCache.keys().next().value
    if (oldest !== undefined) markdownCache.delete(oldest)
  }
}

function LazyMarkdown({ content, t }: { content: string; t: Translate }) {
  const [parsed, setParsed] = useState<ReactNode | null>(() => {
    const cached = markdownCache.get(normalizeMarkdown(content))
    return cached || null
  })

  useEffect(() => {
    if (parsed) return
    const normalized = normalizeMarkdown(content)
    const id = setTimeout(() => {
      const el = (
        <ReactMarkdown components={{ h1: ({ children }) => <h2>{children}</h2> }}>
          {normalized}
        </ReactMarkdown>
      )
      markdownCache.set(normalized, el)
      trimCache()
      setParsed(el)
    }, 0)
    return () => clearTimeout(id)
  }, [content, parsed])

  if (parsed) return parsed
  return (
    <div className="recipe-viewer-loading" role="status">
      <span className="recipe-viewer-spinner" aria-hidden="true" />
      {t("loading")}
    </div>
  )
}

interface RecipeViewerProps {
  recipe?: string
  onClose: () => void
  t: Translate
  isSaved: boolean
  onSave?: (() => void) | null
  photo?: string | null
  dishName?: string
  dishNameEn?: string
}

function RecipeViewer({ recipe, onClose, t, isSaved, onSave, photo, dishName, dishNameEn }: RecipeViewerProps) {
  const [shareFeedback, setShareFeedback] = useState("")
  const shareFeedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (shareFeedbackTimer.current) clearTimeout(shareFeedbackTimer.current)
  }, [])

  if (!recipe) return null

  async function handleShare() {
    if (!recipe) return
    const title = dishName || extractTitle(recipe) || ""
    const result = await shareRecipe(recipe, title)
    if (!result) {
      setShareFeedback(t("copyFailed"))
      if (shareFeedbackTimer.current) clearTimeout(shareFeedbackTimer.current)
      shareFeedbackTimer.current = setTimeout(() => setShareFeedback(""), 3000)
    }
  }

  return (
    <Modal
      overlayClassName="overlay overlay--strong recipe-viewer-overlay"
      modalClassName="recipe-viewer-modal"
      ariaLabel={t("chefRecommends")}
      onClose={onClose}
    >
      <DialogCloseButton onClick={onClose} label={t("closeDialog")} className="recipe-viewer-close" iconSize={24} />
      <div className="recipe-viewer-content">
        <div className="recipe-viewer-title-row">
          <h2>{t("chefRecommends")}</h2>
          {isSaved && (
            <span className="recipe-viewer-saved">
              <BookmarkIcon filled />
              {t("savedBadge")}
            </span>
          )}
        </div>
        {photo && (
          <img
            className="recipe-viewer-photo"
            src={photo}
            alt={dishName || dishNameEn || t("dishPhotoAlt")}
            loading="lazy"
            decoding="async"
          />
        )}
        <LazyMarkdown key={recipe} content={recipe} t={t} />
        <div className="recipe-viewer-actions">
          <button type="button" className="btn btn--secondary" onClick={() => downloadRecipe(recipe, dishName)}>
            <DownloadIcon />
            {t("downloadRecipe")}
          </button>
          <button type="button" className="btn btn--secondary" onClick={handleShare}>
            <ShareIcon />
            {t("shareRecipe")}
          </button>
          {!isSaved && onSave && (
            <button type="button" className="btn btn--primary" onClick={onSave}>
              {t("saveRecipe")}
            </button>
          )}
        </div>
        {/* Always mounted so screen readers announce the text when it appears. */}
        <p role="status" className="recipe-action-feedback error">{shareFeedback}</p>
      </div>
    </Modal>
  )
}

export default memo(RecipeViewer)

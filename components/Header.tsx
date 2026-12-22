import chefKittyLogo from "../media/chef_kitten.png"
import { useTranslation } from 'react-i18next';
import { BookmarkIcon, HistoryIcon } from "./Icons"

interface HeaderProps {
  onHistoryClick: () => void
  onSavedClick: () => void
}

export default function Header({ onHistoryClick, onSavedClick }: HeaderProps) {
  const { t } = useTranslation();

  return (
    <header>
      <div className="header-center">
        <img src={chefKittyLogo} alt={t("logoAlt")} width={347} height={395} />
        <h1>{t("appTitle")}</h1>
      </div>
      <nav className="header-actions" aria-label={t("headerNav")}>
        <button type="button" className="btn btn--secondary header-action-btn" onClick={onHistoryClick} aria-label={t("history")}>
          <HistoryIcon />
          <span className="action-label">{t("history")}</span>
        </button>
        <button type="button" className="btn btn--secondary header-action-btn" onClick={onSavedClick} aria-label={t("saved")}>
          <BookmarkIcon />
          <span className="action-label">{t("saved")}</span>
        </button>
      </nav>
    </header>
  )
}

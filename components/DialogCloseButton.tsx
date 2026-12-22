import { CloseIcon } from "./Icons"

interface DialogCloseButtonProps {
  onClick: () => void
  label: string
  className?: string
  iconSize?: number
}

export default function DialogCloseButton({ onClick, label, className, iconSize }: DialogCloseButtonProps) {
  return (
    <button
      type="button"
      className={className ? `dialog-close ${className}` : "dialog-close"}
      onClick={onClick}
      aria-label={label}
    >
      <CloseIcon size={iconSize} />
    </button>
  )
}

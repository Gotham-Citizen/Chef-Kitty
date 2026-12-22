import type { ReactNode } from "react"
import DialogCloseButton from "./DialogCloseButton"
import Modal from "./Modal"
import type { Translate } from "../src/types"

interface PromptDialogProps {
  title: string
  message: string
  onClose: () => void
  t: Translate
  children: ReactNode
}

export default function PromptDialog({ title, message, onClose, t, children }: PromptDialogProps) {
  return (
    <Modal
      overlayClassName="overlay duplicate-prompt-overlay"
      modalClassName="duplicate-prompt-modal"
      ariaLabel={title}
      onClose={onClose}
    >
      <DialogCloseButton onClick={onClose} label={t("closeDialog")} />
      <h2>{title}</h2>
      <p>{message}</p>
      <div className="duplicate-prompt-actions">{children}</div>
    </Modal>
  )
}

import { useSyncExternalStore, type FC } from 'react'
import { Frame } from 'lucide-react'
import type { GalleryItem } from '../gallery-store.js'
import { galleryLanding } from './gallery-image-transfer.js'
import { hasTlLandingConsumer, sendTlLandingToOpenCanvas, subscribeTlLandingAvailability } from './tl-canvas-bridge.js'

/** An explicit alternative to native dragging, including a visible unavailable state. */
export const GalleryCanvasButton: FC<{
  item: GalleryItem
  lang: 'ru' | 'en'
  disabled?: boolean
  className?: string
  onToast(message: string): void
}> = ({ item, lang, disabled, className, onToast }) => {
  const available = useSyncExternalStore(subscribeTlLandingAvailability, hasTlLandingConsumer, () => false)
  const open = lang === 'en' ? 'Open the infinite canvas first' : 'Сначала откройте бесконечный холст'
  const title = !available ? open : disabled
    ? lang === 'en' ? 'Wait for the image to load' : 'Дождитесь загрузки изображения'
    : lang === 'en' ? 'Send to canvas' : 'Отправить на холст'
  return <button type="button" className={className} title={title} aria-label={title} disabled={!available || disabled}
    onClick={event => {
      event.stopPropagation()
      const sent = sendTlLandingToOpenCanvas(galleryLanding(item))
      onToast(sent ? lang === 'en' ? 'Sent to canvas' : 'Отправлено на холст' : open)
    }}><Frame size={14} /></button>
}

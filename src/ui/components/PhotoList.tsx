import { Images, X } from 'lucide-react'
import { useI18n } from '../../i18n/context'
import type { PhotoItem } from '../../core/photo'


interface Props {
  photos: PhotoItem[]
  selectedId: string | null
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onClear: () => void
}

/** 左栏照片缩略图列表。 */
export function PhotoList({ photos, selectedId, onSelect, onRemove, onClear }: Props) {
  const { t } = useI18n()

  if (photos.length === 0) {
    return (
      <div className="empty-state">
        <Images size={24} aria-hidden />
        <p>{t('photos.empty')}</p>
      </div>
    )
  }

  return (
    <>
      <div className="list-toolbar">
        <span className="tnum">{t('photos.count', { n: photos.length })}</span>
        <button type="button" className="btn btn-ghost" onClick={onClear}>
          {t('photos.clear')}
        </button>
      </div>
      <div className="photo-grid">
        {photos.map((p) => (
          <div
            key={p.id}
            className={p.id === selectedId ? 'photo-card selected' : 'photo-card'}
            onClick={() => onSelect(p.id)}
          >
            <img src={p.thumbUrl} alt={p.name} draggable={false} />
            <span className="photo-name" title={p.name}>
              {p.name}
            </span>
            <button
              type="button"
              className="photo-remove"
              aria-label={`${t('photos.remove')} ${p.name}`}
              onClick={(e) => {
                e.stopPropagation()
                onRemove(p.id)
              }}
            >
              <X size={12} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}

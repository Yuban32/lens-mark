import { useRef, useState, type DragEvent } from 'react'
import { ImagePlus } from 'lucide-react'
import { useI18n } from '../../i18n/context'

interface Props {
  onImport: (files: File[]) => void
}

const ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'

/** 导入区:点击打开文件选择(原生 input,渲染进程直接获得 File),支持拖拽。 */
export function ImportZone({ onImport }: Props) {
  const { t } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const pickFiles = () => inputRef.current?.click()

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    onImport(Array.from(e.dataTransfer.files))
  }

  return (
    <button
      type="button"
      className={dragging ? 'dropzone dragging' : 'dropzone'}
      onClick={pickFiles}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <ImagePlus size={22} aria-hidden />
      <span className="dropzone-text">{t('import.drop')}</span>
      <span className="dropzone-hint">{t('import.hint')}</span>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          onImport(Array.from(e.target.files ?? []))
          e.target.value = '' // 允许重复选择同一文件
        }}
      />
    </button>
  )
}

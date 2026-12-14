import { useRef, useState } from 'react'
import { FolderOpen, Download } from 'lucide-react'
import { useI18n } from '../../i18n/context'
import type { PhotoItem } from '../../core/photo'
import type { WatermarkSettings } from '../../core/settings'
import { exportPhotos, type ExportOptions, type ExportResult } from '../../core/export'

interface Props {
  photos: PhotoItem[]
  settings: WatermarkSettings
}

interface Progress {
  i: number
  n: number
}

/** 导出选项持久化(与水印设置分开存) */
const EXPORT_KEY = 'lensmark.export.v1'

interface PersistedExportOptions {
  format: ExportOptions['format']
  quality: number
  suffix: string
  dir: string
}

function loadExportOptions(): PersistedExportOptions {
  const fallback: PersistedExportOptions = { format: 'jpeg', quality: 0.95, suffix: '-wm', dir: '' }
  try {
    const raw = localStorage.getItem(EXPORT_KEY)
    if (!raw) return fallback
    const d = JSON.parse(raw) as Partial<PersistedExportOptions>
    return {
      format: d.format === 'png' ? 'png' : 'jpeg',
      quality: typeof d.quality === 'number' ? Math.min(1, Math.max(0.5, d.quality)) : fallback.quality,
      suffix: typeof d.suffix === 'string' ? d.suffix : fallback.suffix,
      dir: typeof d.dir === 'string' ? d.dir : fallback.dir,
    }
  } catch {
    return fallback
  }
}

function saveExportOptions(o: PersistedExportOptions): void {
  try {
    localStorage.setItem(EXPORT_KEY, JSON.stringify(o))
  } catch {
    /* ignore */
  }
}

/** 导出面板:格式 / 质量 / 命名 / 目录 / 批量导出与进度;选项持久化。 */
export function ExportPanel({ photos, settings }: Props) {
  const { t } = useI18n()
  const [persisted, setPersisted] = useState<PersistedExportOptions>(loadExportOptions)
  const format = persisted.format
  const quality = persisted.quality
  const suffix = persisted.suffix
  const dir = persisted.dir
  const updateOptions = (patch: Partial<PersistedExportOptions>) => {
    setPersisted((prev) => {
      const next = { ...prev, ...patch }
      saveExportOptions(next)
      return next
    })
  }
  const [progress, setProgress] = useState<Progress | null>(null)
  const [result, setResult] = useState<ExportResult | null>(null)
  const [dirError, setDirError] = useState(false)
  const exportingRef = useRef(false)

  const setFormat = (v: PersistedExportOptions['format']) => updateOptions({ format: v })
  const setQuality = (v: number) => updateOptions({ quality: v })
  const setSuffix = (v: string) => updateOptions({ suffix: v })
  const setDir = (v: string) => updateOptions({ dir: v })

  const canExport = photos.length > 0 && dir !== '' && progress === null

  const pickDir = async () => {
    const picked = (await window.ipcRenderer.invoke('dialog:pick-dir')) as string | null
    if (picked) {
      setDir(picked)
      setDirError(false)
    }
  }

  const runExport = async () => {
    if (!canExport || exportingRef.current) return
    if (dir === '') {
      setDirError(true)
      return
    }
    exportingRef.current = true
    setResult(null)
    const opts: ExportOptions = { dir, format, quality, suffix }
    const res = await exportPhotos(photos, settings, opts, (i, n) => setProgress({ i, n }))
    exportingRef.current = false
    setProgress(null)
    setResult(res)
  }

  const busy = progress !== null

  return (
    <section className="settings-group">
      <h3 className="settings-group-title">{t('settings.export')}</h3>

      <div className="field">
        <span className="field-label">{t('export.format')}</span>
        <div className="option-grid">
          {(['jpeg', 'png'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={format === f ? 'option active' : 'option'}
              aria-pressed={format === f}
              disabled={busy}
              onClick={() => setFormat(f)}
            >
              {f === 'jpeg' ? 'JPG' : 'PNG'}
            </button>
          ))}
        </div>
      </div>

      {format === 'jpeg' && (
        <div className="field">
          <span className="field-label tnum">
            {t('export.quality')} {Math.round(quality * 100)}%
          </span>
          <input
            type="range"
            className="slider"
            min={0.5}
            max={1}
            step={0.05}
            value={quality}
            disabled={busy}
            onChange={(e) => setQuality(Number(e.target.value))}
          />
        </div>
      )}

      <div className="field">
        <span className="field-label">{t('export.suffix')}</span>
        <input
          type="text"
          className="control"
          value={suffix}
          placeholder="-wm"
          disabled={busy}
          onChange={(e) => setSuffix(e.target.value)}
        />
      </div>

      <div className="field">
        <span className="field-label">{t('export.dir')}</span>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => void pickDir()} disabled={busy}>
          <FolderOpen size={14} aria-hidden />
          <span className="ellipsis" title={dir || undefined}>
            {dir || t('export.pickDir')}
          </span>
        </button>
        {dirError && dir === '' && <p className="hint warn">{t('export.noDir')}</p>}
      </div>

      <button type="button" className="btn btn-accent btn-block" disabled={!canExport} onClick={() => void runExport()}>
        <Download size={14} aria-hidden />
        {busy ? t('export.progress', { i: progress!.i, n: progress!.n }) : t('export.start', { n: photos.length })}
      </button>

      {busy && photos.length > 0 && (
        <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={progress!.n} aria-valuenow={progress!.i}>
          <div className="progress-bar" style={{ width: `${(progress!.i / progress!.n) * 100}%` }} />
        </div>
      )}

      {result && !busy && (
        <p className="hint">
          {result.failed > 0
            ? `${t('export.done', { n: result.succeeded })} · ${t('export.failed', { n: result.failed })}`
            : t('export.done', { n: result.succeeded })}
          {format === 'jpeg' && result.succeeded > 0 && (
            <>
              {' · '}
              {result.exifWritten > 0 ? t('export.exifKept') : t('export.exifSkipped')}
            </>
          )}
        </p>
      )}

      {photos.length === 0 && <p className="hint">{t('export.needPhotos')}</p>}
    </section>
  )
}

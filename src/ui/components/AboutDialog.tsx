import { useEffect, useRef, useState } from 'react'
import { ExternalLink, MessageCircle, X } from 'lucide-react'
import { useI18n } from '../../i18n/context'

interface Props {
  onClose: () => void
}

const GITHUB_ISSUES_URL = 'https://github.com/Yuban32/lens-mark/issues'
const BILIBILI_URL = 'https://space.bilibili.com/1963893'

/** 「关于」对话框:应用信息 + 反馈入口(GitHub Issues / B 站私信)。 */
export function AboutDialog({ onClose }: Props) {
  const { t } = useI18n()
  const [version, setVersion] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void window.ipcRenderer
      .invoke('app:version')
      .then((v: string) => setVersion(`v${v}`))
      .catch(() => setVersion(''))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  const openExternal = (url: string) => {
    void window.ipcRenderer.invoke('shell:open-external', url)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal about"
        role="dialog"
        aria-modal="true"
        aria-label={t('about.title')}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="modal-close" aria-label={t('about.close')} onClick={onClose}>
          <X size={16} aria-hidden />
        </button>
        <img src="/lensmark.svg" alt="" className="about-logo" />
        <h2 className="about-name">{t('about.appName')}</h2>
        <p className="about-version tnum">{version}</p>
        <p className="about-desc">{t('about.desc')}</p>
        <h3 className="about-feedback-title">{t('about.feedback')}</h3>
        <div className="about-links">
          <button type="button" className="btn btn-secondary about-link" onClick={() => openExternal(GITHUB_ISSUES_URL)}>
            <ExternalLink size={14} aria-hidden />
            {t('about.github')}
          </button>
          <button type="button" className="btn btn-secondary about-link" onClick={() => openExternal(BILIBILI_URL)}>
            <MessageCircle size={14} aria-hidden />
            {t('about.bilibili')}
          </button>
        </div>
      </div>
    </div>
  )
}

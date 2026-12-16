import { useCallback, useEffect, useState } from 'react'
import { ImageOff, Images, Info, Settings2 } from 'lucide-react'
import { I18nProvider } from './i18n'
import { useI18n } from './i18n/context'
import type { Lang } from './i18n/zh-CN'
import { importPhotos, type PhotoItem } from './core/photo'
import { loadSettings, saveSettings, type WatermarkSettings } from './core/settings'
import { deleteUserFont, getUserFonts, importUserFont, loadUserFonts, type UserFont } from './core/fonts'
import { ImportZone } from './ui/components/ImportZone'
import { PhotoList } from './ui/components/PhotoList'
import { Preview } from './ui/components/Preview'
import { SettingsPanel } from './ui/components/SettingsPanel'
import { ExportPanel } from './ui/components/ExportPanel'
import { AboutDialog } from './ui/components/AboutDialog'
import './styles/app.css'

function LangToggle() {
  const { lang, setLang, t } = useI18n()
  const options: { value: Lang; label: string }[] = [
    { value: 'zh-CN', label: '中文' },
    { value: 'en', label: 'EN' },
  ]
  return (
    <div className="lang-toggle" role="group" aria-label={t('header.language')}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={o.value === lang ? 'lang-option active' : 'lang-option'}
          aria-pressed={o.value === lang}
          onClick={() => setLang(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function AppShell() {
  const { t } = useI18n()
  const [photos, setPhotos] = useState<PhotoItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [settings, setSettings] = useState<WatermarkSettings>(loadSettings)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [userFonts, setUserFonts] = useState<UserFont[]>([])

  // 用户字体加载;配置已在 useState 惰性初始化时恢复(避免默认值写回竞态)
  useEffect(() => {
    void loadUserFonts().then(() => setUserFonts(getUserFonts())).catch(() => undefined)
  }, [])
  useEffect(() => {
    saveSettings(settings)
  }, [settings])

  const handleImportFont = useCallback((files: File[]) => {
    void (async () => {
      for (const file of files) {
        await importUserFont(file)
      }
      setUserFonts(getUserFonts())
    })()
  }, [])

  const handleDeleteFont = useCallback((name: string) => {
    void deleteUserFont(name).then(() => setUserFonts(getUserFonts()))
  }, [])

  // 窗口标题随语言切换(Electron 窗口标题跟随 document.title)
  useEffect(() => {
    document.title = t('app.title')
  }, [t])

  const handleImport = useCallback((files: File[]) => {
    void importPhotos(files).then((items) => {
      if (items.length > 0) setPhotos((prev) => [...prev, ...items])
    })
  }, [])

  const handleRemove = useCallback((id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id))
  }, [])

  const handleClear = useCallback(() => {
    setPhotos([])
  }, [])

  // 选中项跟随照片列表(删除/清空/导入后保持有效)
  useEffect(() => {
    if (photos.length === 0) {
      if (selectedId !== null) setSelectedId(null)
      return
    }
    if (selectedId === null || !photos.some((p) => p.id === selectedId)) {
      setSelectedId(photos[0].id)
    }
  }, [photos, selectedId])

  const selected = photos.find((p) => p.id === selectedId) ?? null

  return (
    <div className="app">
      <header className="app-header">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setAboutOpen(true)}
          aria-label={t('about.title')}
          title={t('about.title')}
        >
          <Info size={16} aria-hidden />
        </button>
        <LangToggle />
      </header>
      <div className="app-body">
        <aside className="panel panel-list">
          <h2 className="panel-title">
            <Images size={14} aria-hidden />
            {t('panel.photos')}
          </h2>
          <div className="panel-content">
            <ImportZone onImport={handleImport} />
            <PhotoList
              photos={photos}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onRemove={handleRemove}
              onClear={handleClear}
            />
          </div>
        </aside>
        <main className="preview-area">
          {selected ? (
            <Preview photo={selected} settings={settings} />
          ) : (
            <div className="empty-state">
              <ImageOff size={24} aria-hidden />
              <p>{t('preview.empty')}</p>
            </div>
          )}
        </main>
        <aside className="panel panel-settings">
          <h2 className="panel-title">
            <Settings2 size={14} aria-hidden />
            {t('panel.settings')}
          </h2>
          <div className="panel-content">
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              photo={selected}
              fonts={userFonts}
              onImportFont={handleImportFont}
              onDeleteFont={handleDeleteFont}
            />
            <ExportPanel photos={photos} settings={settings} />
          </div>
        </aside>
      </div>
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
    </div>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  )
}

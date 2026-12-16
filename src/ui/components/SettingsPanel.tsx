import { useRef, useState } from 'react'
import { FileJson, RotateCcw, Save, Upload } from 'lucide-react'
import { BRANDS, GENERIC_BRAND } from '../../core/brands'
import { CARD_TEMPLATES, OFFICIAL_TEMPLATES } from '../../core/templates'
import type { FieldKey, RowFontKey, WatermarkSettings } from '../../core/settings'
import { FIELD_KEYS, ROW_FONT_KEYS, fieldAutoValue, serializeConfig, importConfig } from '../../core/settings'
import type { CardTheme, Position } from '../../core/templates/types'
import type { UserFont } from '../../core/fonts'
import { BUILTIN_FONT } from '../../core/fonts'
import { useI18n } from '../../i18n/context'
import type { Dict } from '../../i18n/zh-CN'
import type { PhotoItem } from '../../core/photo'

interface Props {
  settings: WatermarkSettings
  onChange: (next: WatermarkSettings) => void
  photo: PhotoItem | null
  fonts: UserFont[]
  onImportFont: (files: File[]) => void
  onDeleteFont: (name: string) => void
}

const TEMPLATE_LABEL_KEY: Record<string, keyof Dict> = {
  frame: 'template.frame',
  backdrop: 'template.backdrop',
  card: 'template.card',
  strip: 'template.strip',
  stacked: 'template.stacked',
  'official-sony': 'tpl.official.sony',
  'official-canon': 'tpl.official.canon',
  'official-fujifilm': 'tpl.official.fujifilm',
  'official-hasselblad': 'tpl.official.hasselblad',
  'official-leica': 'tpl.official.leica',
}

const THEME_LABEL_KEY: Record<CardTheme, keyof Dict> = {
  dark: 'cardTheme.dark',
  light: 'cardTheme.light',
  adaptive: 'cardTheme.adaptive',
}

const POSITIONS: { value: Position; key: keyof Dict }[] = [
  { value: 'bottom-left', key: 'pos.bottomLeft' },
  { value: 'bottom-right', key: 'pos.bottomRight' },
  { value: 'bottom-center', key: 'pos.bottomCenter' },
  { value: 'top-left', key: 'pos.topLeft' },
  { value: 'top-right', key: 'pos.topRight' },
]

const FIELD_LABEL_KEY: Record<FieldKey, keyof Dict> = {
  model: 'field.model',
  lens: 'field.lens',
  focal: 'field.focal',
  aperture: 'field.aperture',
  shutter: 'field.shutter',
  iso: 'field.iso',
  date: 'field.date',
  note: 'field.note',
  author: 'field.author',
}

const FONT_ROW_LABEL_KEY: Record<RowFontKey, keyof Dict> = {
  brand: 'fonts.row.brand',
  model: 'fonts.row.model',
  lens: 'fonts.row.lens',
  params: 'fonts.row.params',
  meta: 'fonts.row.meta',
  author: 'fonts.row.author',
}

const PLACEHOLDER_KEYS: Partial<Record<FieldKey, keyof Dict>> = {
  model: 'placeholder.model',
  lens: 'placeholder.lens',
  note: 'placeholder.note',
}

export function SettingsPanel({ settings, onChange, photo, fonts, onImportFont, onDeleteFont }: Props) {
  const { t, lang } = useI18n()
  const fontInputRef = useRef<HTMLInputElement>(null)
  const configInputRef = useRef<HTMLInputElement>(null)
  const [configHint, setConfigHint] = useState('')

  const update = (patch: Partial<WatermarkSettings>) => onChange({ ...settings, ...patch })

  // 仅仿官方模板的位置由版式固定;其余模板的五档位置全部生效
  const positionLocked = settings.templateId.startsWith('official-')
  // 仿官方模板的版式字体同为品牌复刻的一部分,逐行字体选择一并锁定
  const fontsLocked = settings.templateId.startsWith('official-')

  const hasExif = photo !== null && photo.exif.model !== ''

  const overrideValue = (key: FieldKey): string => {
    const ov = settings.overrides[key]
    if (ov !== '') return ov
    return fieldAutoValue(photo, key)
  }

  const setFont = (kind: RowFontKey, family: string) => update({ fonts: { ...settings.fonts, [kind]: family } })

  const handleFontImport = (files: File[]) => {
    if (files.length > 0) onImportFont(files)
    if (fontInputRef.current) fontInputRef.current.value = ''
  }

  const handleConfigExport = async () => {
    const content = serializeConfig(settings)
    const name = `lensmark-config-${new Date().toISOString().slice(0, 10)}.json`
    await window.ipcRenderer.invoke('config:export', { defaultName: name, content })
  }

  const handleConfigImport = (file: File | undefined) => {
    if (!file || !configInputRef.current) return
    configInputRef.current.value = ''
    void file.text().then((text) => {
      const cfg = importConfig(text)
      if (cfg) {
        onChange(cfg)
        setConfigHint(t('config.importOk'))
      } else {
        setConfigHint(t('config.importFail'))
      }
    })
  }

  return (
    <>
      <section className="settings-group">
        <h3 className="settings-group-title">{t('settings.template')}</h3>
        <p className="field-label">{t('group.card')}</p>
        <div className="option-grid cols-1">
          {CARD_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className={settings.templateId === tpl.id ? 'option active' : 'option'}
              aria-pressed={settings.templateId === tpl.id}
              onClick={() => update({ templateId: tpl.id })}
            >
              {t(TEMPLATE_LABEL_KEY[tpl.id] ?? 'template.card')}
            </button>
          ))}
        </div>
        <p className="field-label">{t('group.official')}</p>
        <div className="option-grid cols-1">
          {OFFICIAL_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className={settings.templateId === tpl.id ? 'option active' : 'option'}
              aria-pressed={settings.templateId === tpl.id}
              onClick={() => update({ templateId: tpl.id })}
            >
              {t(TEMPLATE_LABEL_KEY[tpl.id] ?? 'template.card')}
            </button>
          ))}
        </div>
      </section>

      <section className="settings-group">
        <h3 className="settings-group-title">{t('settings.brand')}</h3>
        <div className="field">
          <select
            className="control"
            value={settings.brandId ?? ''}
            onChange={(e) => update({ brandId: e.target.value === '' ? null : e.target.value })}
          >
            <option value="">{t('brand.auto')}</option>
            <option value={GENERIC_BRAND.id}>{t('brand.generic')}</option>
            {BRANDS.map((b) => (
              <option key={b.id} value={b.id}>
                {lang === 'zh-CN' ? b.name.zh : b.name.en}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="settings-group">
        <h3 className="settings-group-title">{t('settings.appearance')}</h3>
        <div className="field">
          <span className="field-label">{t('settings.cardTheme')}</span>
          <div className={settings.templateId === 'frame' ? 'option-grid cols-3' : 'option-grid'}>
            {(settings.templateId === 'frame' ? (['dark', 'light', 'adaptive'] as CardTheme[]) : (['dark', 'light'] as CardTheme[])).map(
              (theme) => (
                <button
                  key={theme}
                  type="button"
                  className={settings.cardTheme === theme ? 'option active' : 'option'}
                  aria-pressed={settings.cardTheme === theme}
                  onClick={() => update({ cardTheme: theme })}
                >
                  {t(THEME_LABEL_KEY[theme])}
                </button>
              ),
            )}
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('settings.position')}</span>
          <div className="option-grid cols-3">
            {POSITIONS.map((p) => (
              <button
                key={p.value}
                type="button"
                className={settings.position === p.value ? 'option active' : 'option'}
                aria-pressed={settings.position === p.value}
                disabled={positionLocked}
                onClick={() => update({ position: p.value })}
              >
                {t(p.key)}
              </button>
            ))}
          </div>
          {positionLocked && <p className="hint">{t('position.lockedHint')}</p>}
        </div>
        <div className="field">
          <span className="field-label tnum">
            {t('settings.scale')} {Math.round(settings.scale * 100)}%
          </span>
          <input
            type="range"
            className="slider"
            min={0.5}
            max={1.5}
            step={0.05}
            value={settings.scale}
            onChange={(e) => update({ scale: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <span className="field-label tnum">
            {t('settings.opacity')} {Math.round(settings.opacity * 100)}%
          </span>
          <input
            type="range"
            className="slider"
            min={0.2}
            max={1}
            step={0.05}
            value={settings.opacity}
            onChange={(e) => update({ opacity: Number(e.target.value) })}
          />
        </div>
      </section>

      <section className="settings-group">
        <h3 className="settings-group-title">{t('fonts.title')}</h3>
        <div className="field">
          <button type="button" className="btn btn-secondary btn-block" onClick={() => fontInputRef.current?.click()}>
            <Upload size={14} aria-hidden />
            {t('fonts.import')}
          </button>
          <input
            ref={fontInputRef}
            type="file"
            accept=".ttf,.otf,.woff,.woff2,.ttc"
            multiple
            hidden
            onChange={(e) => {
              handleFontImport(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
        </div>
        {fonts.length === 0 ? (
          <p className="hint">{t('fonts.empty')}</p>
        ) : (
          fonts.map((f) => (
            <div key={f.family} className="check-row">
              <span className="font-preview" style={{ fontFamily: f.family }}>
                {f.name}
              </span>
              {f.family !== BUILTIN_FONT.family && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  aria-label={`${t('fonts.delete')} ${f.name}`}
                  onClick={() => onDeleteFont(f.name)}
                >
                  {t('fonts.delete')}
                </button>
              )}
            </div>
          ))
        )}
        {fontsLocked && <p className="hint">{t('fonts.locked')}</p>}
        {ROW_FONT_KEYS.map((kind) => (
          <div key={kind} className="field">
            <span className="field-label">{t(FONT_ROW_LABEL_KEY[kind])}</span>
            <select
              className="control"
              value={settings.fonts[kind]}
              disabled={fontsLocked}
              onChange={(e) => setFont(kind, e.target.value)}
            >
              <option value="">{t('fonts.fontDefault')}</option>
              {fonts.map((f) => (
                <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        ))}
      </section>

      <section className="settings-group">
        <h3 className="settings-group-title">{t('settings.fields')}</h3>
        {FIELD_KEYS.map((key) => (
          <label key={key} className="check-row">
            {t(FIELD_LABEL_KEY[key])}
            <input
              type="checkbox"
              checked={settings.show[key]}
              onChange={(e) => update({ show: { ...settings.show, [key]: e.target.checked } })}
            />
          </label>
        ))}
      </section>

      <section className="settings-group">
        <h3 className="settings-group-title">{t('settings.override')}</h3>
        <p className="hint">{hasExif ? t('override.hint') : t('override.noExifHint')}</p>
        {FIELD_KEYS.map((key) => {
          const phKey = PLACEHOLDER_KEYS[key]
          return (
            <div key={key} className="field">
              <span className="field-label">{t(FIELD_LABEL_KEY[key])}</span>
              <input
                type="text"
                className="control"
                value={settings.overrides[key]}
                placeholder={phKey ? t(phKey) : overrideValue(key) || t(FIELD_LABEL_KEY[key])}
                onChange={(e) => update({ overrides: { ...settings.overrides, [key]: e.target.value } })}
              />
            </div>
          )
        })}
        <button
          type="button"
          className="btn btn-secondary btn-block"
          onClick={() => {
            const cleared = { ...settings.overrides }
            for (const k of FIELD_KEYS) cleared[k] = ''
            update({ overrides: cleared })
          }}
        >
          <RotateCcw size={14} aria-hidden />
          {t('override.reset')}
        </button>
      </section>

      <section className="settings-group">
        <h3 className="settings-group-title">{t('config.title')}</h3>
        <div className="about-links">
          <button type="button" className="btn btn-secondary" onClick={() => void handleConfigExport()}>
            <Save size={14} aria-hidden />
            {t('config.export')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => configInputRef.current?.click()}>
            <FileJson size={14} aria-hidden />
            {t('config.import')}
          </button>
          <input
            ref={configInputRef}
            type="file"
            accept=".json"
            hidden
            onChange={(e) => handleConfigImport(e.target.files?.[0])}
          />
        </div>
        {configHint && <p className="hint">{configHint}</p>}
        <p className="hint">{t('config.hint')}</p>
      </section>
    </>
  )
}

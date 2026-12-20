import { BRANDS, GENERIC_BRAND, matchBrand, type Brand } from './brands'
import {
  emptyExif,
  formatFNumber,
  formatFocal,
  formatDate,
  formatShutter,
  type ExifParams,
} from './exif'
import { formatModel } from './model-format'
import type { PhotoItem } from './photo'
import { TEMPLATES } from './templates'
import type { Position, WatermarkParams } from './templates/types'

/** 可覆盖/显隐的水印字段 */
export type FieldKey = 'model' | 'lens' | 'focal' | 'aperture' | 'shutter' | 'iso' | 'date' | 'note' | 'author'

export const FIELD_KEYS: FieldKey[] = [
  'model',
  'lens',
  'focal',
  'aperture',
  'shutter',
  'iso',
  'date',
  'note',
  'author',
]

export type CardTheme = 'dark' | 'light' | 'adaptive'

/** 信息布局:rows = 经典堆叠行(各模板默认),bar = 署名信息条(双模块,所有模板可用) */
export type InfoLayout = 'rows' | 'bar'

/** 品牌 logo 风格(署名信息条):mono = 单色随文字色,color = 官方近似色 */
export type LogoStyle = 'mono' | 'color'

/** 逐参数字体作用的行(brand = 卡片类品牌字标;meta = 日期/备注行) */
export type RowFontKey = 'brand' | 'model' | 'lens' | 'params' | 'meta' | 'author'
export const ROW_FONT_KEYS: RowFontKey[] = ['brand', 'model', 'lens', 'params', 'meta', 'author']

const POSITION_VALUES: Position[] = ['bottom-left', 'bottom-right', 'bottom-center', 'top-left', 'top-right']
const CARD_THEME_VALUES: CardTheme[] = ['dark', 'light', 'adaptive']
const LOGO_STYLE_VALUES: LogoStyle[] = ['mono', 'color']
const INFO_LAYOUT_VALUES: InfoLayout[] = ['rows', 'bar']

/** 全局水印设置(作用于所有照片) */
export interface WatermarkSettings {
  templateId: string
  /** 品牌来源:null = 按 EXIF 自动识别 */
  brandId: string | null
  cardTheme: CardTheme
  /** 信息布局(所有模板):rows = 经典堆叠行,bar = 署名信息条 */
  infoLayout: InfoLayout
  /** 品牌 logo 风格(署名信息条用) */
  logoStyle: LogoStyle
  /** 作者显示模板(署名信息条作者行),{author} 占位符 */
  authorTemplate: string
  position: Position
  /** 水印整体缩放,1 为基准 */
  scale: number
  /** 不透明度 0–1 */
  opacity: number
  show: Record<FieldKey, boolean>
  /** 手动覆盖:'' = 使用 EXIF 值 */
  overrides: Record<FieldKey, string>
  /** 逐参数字体:值 = 字体族('' = 默认栈) */
  fonts: Record<RowFontKey, string>
}

function makeFonts(): Record<RowFontKey, string> {
  return { brand: '', model: '', lens: '', params: '', meta: '', author: '' }
}

function makeShow(): Record<FieldKey, boolean> {
  return {
    model: true,
    lens: true,
    focal: true,
    aperture: true,
    shutter: true,
    iso: true,
    date: true,
    note: false,
    author: false,
  }
}

function makeOverrides(): Record<FieldKey, string> {
  const o = {} as Record<FieldKey, string>
  for (const k of FIELD_KEYS) o[k] = ''
  return o
}

export const DEFAULT_SETTINGS: WatermarkSettings = {
  templateId: 'card',
  brandId: null,
  cardTheme: 'dark',
  infoLayout: 'rows',
  logoStyle: 'color',
  authorTemplate: '@{author}',
  position: 'bottom-left',
  scale: 1,
  opacity: 1,
  show: makeShow(),
  overrides: makeOverrides(),
  fonts: makeFonts(),
}

const PLACEHOLDER_PARAMS: ExifParams = {
  ...emptyExif(),
  model: 'CAMERA MODEL',
  lens: 'LENS',
  focalLength: 35,
  fNumber: 2.8,
  exposureTime: 1 / 250,
  iso: 400,
}

/** EXIF → 展示字符串(空 EXIF 用占位参数;brandId 决定型号格式化规则) */
export function autoStrings(exif: ExifParams, brandId?: string): Record<FieldKey, string> {
  const noExif = exif.model === '' && exif.iso === null
  const e = noExif ? PLACEHOLDER_PARAMS : exif
  const bid = brandId ?? matchBrand(exif.make, exif.model).id
  return {
    model: formatModel(bid, e.model),
    lens: e.lens,
    focal: e.focalLength !== null ? formatFocal(e.focalLength) : '',
    aperture: e.fNumber !== null ? formatFNumber(e.fNumber) : '',
    shutter: e.exposureTime !== null ? formatShutter(e.exposureTime) : '',
    iso: e.iso !== null ? `ISO ${e.iso}` : '',
    date: e.dateOriginal ? formatDate(e.dateOriginal) : '',
    author: e.artist,
    note: '',
  }
}

function resolveBrand(exif: ExifParams, brandId: string | null): Brand {
  if (brandId) {
    return BRANDS.find((b) => b.id === brandId) ?? GENERIC_BRAND
  }
  return matchBrand(exif.make, exif.model)
}

/** 合并 EXIF / 占位参数 / 手动覆盖 → 模板渲染参数 */
export function buildParams(photo: PhotoItem, settings: WatermarkSettings): WatermarkParams {
  const brand = resolveBrand(photo.exif, settings.brandId)
  const auto = autoStrings(photo.exif, brand.id)
  const ov = settings.overrides
  const value = (key: FieldKey): string => (ov[key] !== '' ? ov[key] : auto[key])
  return {
    brand: resolveBrand(photo.exif, settings.brandId),
    model: value('model'),
    lens: value('lens'),
    focal: value('focal'),
    aperture: value('aperture'),
    shutter: value('shutter'),
    iso: value('iso'),
    date: value('date'),
    note: value('note'),
    author: value('author'),
    dateOriginal: photo.exif.dateOriginal,
  }
}

/** 预览/导出共用的 EXIF → 字段值(设置面板占位提示也用它) */
export function fieldAutoValue(photo: PhotoItem | null, key: FieldKey): string {
  if (!photo) return ''
  const exif = photo.exif
  return autoStrings(exif, matchBrand(exif.make, exif.model).id)[key]
}

/* ==== 配置持久化 / 导出 / 导入 ==== */

const SETTINGS_KEY = 'lensmark.settings.v1'

function isStr(v: unknown): v is string {
  return typeof v === 'string'
}

/** 白名单式合并:未知/非法字段回落默认(向前兼容旧配置) */
export function sanitizeSettings(raw: unknown): WatermarkSettings {
  const d = (raw ?? {}) as Record<string, unknown>
  const show = makeShow()
  const showRaw = (d.show ?? {}) as Record<string, unknown>
  for (const k of FIELD_KEYS) if (typeof showRaw[k] === 'boolean') show[k] = showRaw[k] as boolean
  const overrides = makeOverrides()
  const overridesRaw = (d.overrides ?? {}) as Record<string, unknown>
  for (const k of FIELD_KEYS) if (typeof overridesRaw[k] === 'string') overrides[k] = overridesRaw[k] as string
  const fonts = makeFonts()
  const fontsRaw = (d.fonts ?? {}) as Record<string, unknown>
  for (const k of ROW_FONT_KEYS) if (typeof fontsRaw[k] === 'string') fonts[k] = fontsRaw[k] as string

  const position = POSITION_VALUES.includes(d.position as Position) ? (d.position as Position) : DEFAULT_SETTINGS.position
  const cardTheme = CARD_THEME_VALUES.includes(d.cardTheme as CardTheme) ? (d.cardTheme as CardTheme) : DEFAULT_SETTINGS.cardTheme
  const logoStyle = LOGO_STYLE_VALUES.includes(d.logoStyle as LogoStyle) ? (d.logoStyle as LogoStyle) : DEFAULT_SETTINGS.logoStyle
  const infoLayout = INFO_LAYOUT_VALUES.includes(d.infoLayout as InfoLayout) ? (d.infoLayout as InfoLayout) : DEFAULT_SETTINGS.infoLayout
  const authorTemplate = isStr(d.authorTemplate) ? d.authorTemplate.replace(/[\r\n]+/g, ' ').slice(0, 60) : DEFAULT_SETTINGS.authorTemplate
  const scale = typeof d.scale === 'number' ? Math.min(1.5, Math.max(0.5, d.scale)) : DEFAULT_SETTINGS.scale
  const opacity = typeof d.opacity === 'number' ? Math.min(1, Math.max(0.2, d.opacity)) : DEFAULT_SETTINGS.opacity
  const brandId = isStr(d.brandId) && (d.brandId === GENERIC_BRAND.id || BRANDS.some((b) => b.id === d.brandId)) ? d.brandId : null

  return {
    templateId: isStr(d.templateId) && TEMPLATES.some((t) => t.id === d.templateId) ? d.templateId : DEFAULT_SETTINGS.templateId,
    brandId,
    cardTheme,
    infoLayout,
    logoStyle,
    authorTemplate,
    position,
    scale,
    opacity,
    show,
    overrides,
    fonts,
  }
}

export function loadSettings(): WatermarkSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    return sanitizeSettings(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s: WatermarkSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  } catch {
    /* 存储不可用时静默 */
  }
}

export function serializeConfig(s: WatermarkSettings): string {
  return JSON.stringify(
    { app: 'lensmark', schema: 1, exportedAt: new Date().toISOString(), settings: s },
    null,
    2,
  )
}

/** 导入配置:校验 app/schema 后应用;失败返回 null */
export function importConfig(json: string): WatermarkSettings | null {
  try {
    const d = JSON.parse(json) as Record<string, unknown>
    if (d.app !== 'lensmark' || typeof d.settings !== 'object') return null
    return sanitizeSettings(d.settings)
  } catch {
    return null
  }
}

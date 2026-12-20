import type { Brand } from '../brands'
import type { CardTheme, FieldKey, RowFontKey, WatermarkSettings } from '../settings'

export type { CardTheme, FieldKey, RowFontKey, WatermarkSettings }

export type Position = 'bottom-left' | 'bottom-right' | 'bottom-center' | 'top-left' | 'top-right'

/** 合并 EXIF 与手动覆盖后的展示参数(字符串可能为 '') */
export interface WatermarkParams {
  brand: Brand
  model: string
  lens: string
  focal: string
  aperture: string
  shutter: string
  iso: string
  date: string
  note: string
  author: string
  /** 原始拍摄时间(署名信息条的完整时间戳用;格式化字符串见 date) */
  dateOriginal?: Date | null
  /** 相框自适应底色(render 管线采样计算,仅 cardTheme=adaptive 时存在) */
  frameColor?: string
}

/** 水印内容区(画布坐标) */
export interface RenderBox {
  x: number
  y: number
  width: number
  height: number
}

/** 模板 layout 结果 */
export interface TemplateLayoutResult {
  box: RenderBox
  unit: number
  /** frame 模板附加:照片矩形(canvas 坐标),供绘制描边等 */
  photoRect?: { x: number; y: number; width: number; height: number }
}

/** frame 模板:输出画布尺寸与照片放置位置 */
export interface TemplateFrameLayout {
  width: number
  height: number
  photoX: number
  photoY: number
}

/** 模板绘制上下文:unit 为基准字号(px) */
export interface TemplateContext {
  ctx: CanvasRenderingContext2D
  box: RenderBox
  unit: number
  params: WatermarkParams
  show: Record<FieldKey, boolean>
  theme: CardTheme
  photoRect?: { x: number; y: number; width: number; height: number }
  /** 由 settings.position 后缀派生(左/右 → 对齐,居中档 → center),供固定版式模板使用 */
  textAlign?: 'left' | 'center' | 'right'
  /** 逐参数字体(行 kind → 字体族,'' = 默认栈) */
  fonts?: Partial<Record<RowFontKey, string>>
  /** 完整设置(模板自有开关,如 sign 的 logoStyle) */
  settings?: WatermarkSettings
}

export interface TemplateDef {
  id: string
  layout: (
    ctx: CanvasRenderingContext2D,
    imgW: number,
    imgH: number,
    settings: WatermarkSettings,
    params: WatermarkParams,
  ) => TemplateLayoutResult
  draw: (tc: TemplateContext) => void
  /** 相框类模板:扩展输出画布(照片 + 边框 + 信息栏) */
  frameLayout?: (imgW: number, imgH: number, settings: WatermarkSettings, params: WatermarkParams) => TemplateFrameLayout
  /** 相框类模板:在照片绘制前铺底色(不参与水印不透明度);bitmap 为原始照片位图 */
  paintBackground?: (
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    bitmap: ImageBitmap,
    photoW: number,
    photoH: number,
    settings: WatermarkSettings,
    params: WatermarkParams,
  ) => void
  /** 卡片类模板:自定义照片绘制(圆角/投影等);缺省为普通 drawImage */
  drawPhoto?: (
    ctx: CanvasRenderingContext2D,
    bitmap: ImageBitmap,
    photoRect: { x: number; y: number; width: number; height: number },
    settings: WatermarkSettings,
    params: WatermarkParams,
  ) => void
}

/** 水印字体栈(canvas 用);Inter 打包前回退系统字体 */
export const WM_FONT = "'Inter', 'PingFang SC', 'Microsoft YaHei', sans-serif"

/** 行 kind → 字体族解析:未配置('')回落默认栈 */
export function rowFamily(fonts: Partial<Record<RowFontKey, string>> | undefined, kind: RowFontKey): string {
  const f = fonts?.[kind]
  return f && f.trim() !== '' ? f : WM_FONT
}

export function font(size: number, weight: number | string = 400, family: string = WM_FONT): string {
  return `${weight} ${Math.max(1, Math.round(size))}px ${family}`
}

/** 圆角矩形路径 */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** 超宽文本截断(加省略号) */
export function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  let s = text
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) {
    s = s.slice(0, -1)
  }
  return `${s}…`
}

/** 按 position 计算内容区左上角 */
export function placeBox(
  pos: Position,
  imgW: number,
  imgH: number,
  w: number,
  h: number,
  margin: number,
): { x: number; y: number } {
  const x = pos === 'bottom-right' || pos === 'top-right' ? imgW - margin - w : pos === 'bottom-center' ? (imgW - w) / 2 : margin
  const y = pos === 'top-left' || pos === 'top-right' ? margin : imgH - margin - h
  return { x: Math.max(0, x), y: Math.max(0, y) }
}

/** 过滤空值后以分隔符拼接 */
export function joinNonEmpty(parts: string[], sep = '  ·  '): string {
  return parts.filter((p) => p.trim() !== '').join(sep)
}

/** 深浅卡片配色(水印内容色,独立于 UI token) */
export interface ThemeColors {
  bg: string
  text: string
  textSub: string
  divider: string
}

export function themeColors(theme: CardTheme): ThemeColors {
  return theme === 'light'
    ? { bg: 'rgba(252, 252, 252, 0.85)', text: '#111114', textSub: 'rgba(17, 17, 20, 0.66)', divider: 'rgba(0, 0, 0, 0.12)' }
    : { bg: 'rgba(12, 12, 14, 0.78)', text: '#FAFAFA', textSub: 'rgba(250, 250, 250, 0.72)', divider: 'rgba(255, 255, 255, 0.14)' }
}

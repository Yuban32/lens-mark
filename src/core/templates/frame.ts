import { barColumns, barContentH, drawBarContent } from './bar'
import { fitText, font, joinNonEmpty, rowFamily, type TemplateDef, type TemplateFrameLayout, type WatermarkParams } from './types'
import type { FieldKey, WatermarkSettings } from '../settings'

const LH = 1.5 // 相框信息栏行距更宽松

interface Row {
  kind: 'model' | 'lens' | 'params' | 'meta' | 'author'
  text: string
  size: number
  weight: number
  color: 'text' | 'textSub'
}

export interface FrameColors {
  bg: string
  text: string
  textSub: string
  hairline: string
}

const LIGHT_COLORS: FrameColors = {
  bg: '#F5F5F4',
  text: '#1A1A1E',
  textSub: 'rgba(26, 26, 30, 0.64)',
  hairline: 'rgba(0, 0, 0, 0.10)',
}

const DARK_COLORS: FrameColors = {
  bg: '#0A0A0B',
  text: '#FAFAFA',
  textSub: 'rgba(250, 250, 250, 0.66)',
  hairline: 'rgba(255, 255, 255, 0.10)',
}

export function lumaOf(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

/** 相框配色:亮 / 暗 / 自适应(自适应底色由渲染管线采样得到);sign 模板共用 */
export function frameColors(theme: 'dark' | 'light' | 'adaptive', params: WatermarkParams): FrameColors {
  if (theme === 'light') return LIGHT_COLORS
  if (theme === 'dark') return DARK_COLORS
  const bg = params.frameColor ?? '#101012'
  return lumaOf(bg) >= 0.55 ? { ...LIGHT_COLORS, bg } : { ...DARK_COLORS, bg }
}

function frameRows(params: WatermarkParams, show: Record<FieldKey, boolean>): Row[] {
  const rows: Row[] = []
  const headline = joinNonEmpty([params.brand.logoText, show.model ? params.model : ''])
  if (headline) rows.push({ kind: 'model', text: headline, size: 0.95, weight: 600, color: 'text' })
  if (show.lens && params.lens) rows.push({ kind: 'lens', text: params.lens, size: 0.78, weight: 400, color: 'textSub' })
  const paramLine = joinNonEmpty([
    show.focal ? params.focal : '',
    show.aperture ? params.aperture : '',
    show.shutter ? params.shutter : '',
    show.iso ? params.iso : '',
  ])
  if (paramLine) rows.push({ kind: 'params', text: paramLine, size: 0.72, weight: 400, color: 'textSub' })
  const metaLine = joinNonEmpty([show.date ? params.date : '', show.note ? params.note : ''])
  if (metaLine) rows.push({ kind: 'meta', text: metaLine, size: 0.66, weight: 400, color: 'textSub' })
  if (show.author && params.author) rows.push({ kind: 'author', text: params.author, size: 0.66, weight: 400, color: 'textSub' })
  return rows
}

/** 相框几何:边框厚 pad;信息栏在底部(band=bottom)或顶部(top);bar 布局为双模块署名信息条 */
function metrics(imgW: number, imgH: number, settings: WatermarkSettings, params: WatermarkParams) {
  const base = Math.min(imgW, imgH)
  const unit = base * 0.02 * settings.scale
  const pad = base * 0.05 * settings.scale
  const rows = frameRows(params, settings.show)
  const rowsH =
    settings.infoLayout === 'bar' ? barContentH(unit).contentH : rows.reduce((acc, r) => acc + unit * r.size * LH, 0)
  const barPad = unit * 1.2
  const barH = Math.max(unit * 3.4, barPad * 2 + rowsH)
  const band = settings.position.startsWith('top') ? 'top' : 'bottom'
  return { unit, pad, rows, rowsH, barH, barPad, band }
}

/**
 * 相框水印:画布扩展为「照片 + 边框 + 底部信息栏」。
 * 颜色支持亮色 / 暗色 / 自适应(自适应底色 = 相片底部区域均色,经中性化与对比度修正)。
 */
export const frameTemplate: TemplateDef = {
  id: 'frame',

  frameLayout: (imgW, imgH, settings, params): TemplateFrameLayout => {
    const { pad, barH, band } = metrics(imgW, imgH, settings, params)
    if (band === 'top') {
      // 顶栏:信息栏在上,照片下移,底部为边框
      return { width: imgW + pad * 2, height: barH + imgH + pad, photoX: pad, photoY: barH }
    }
    return { width: imgW + pad * 2, height: pad + imgH + barH, photoX: pad, photoY: pad }
  },

  paintBackground: (ctx, canvasW, canvasH, _bitmap, _photoW, _photoH, settings, params) => {
    ctx.fillStyle = frameColors(settings.cardTheme, params).bg
    ctx.fillRect(0, 0, canvasW, canvasH)
  },

  layout: (_ctx, imgW, imgH, settings, params) => {
    const { unit, pad, rowsH, barH, barPad, band } = metrics(imgW, imgH, settings, params)
    const canvasW = imgW + pad * 2
    const inset = pad + unit * 0.6
    const textY = band === 'top' ? barPad : pad + imgH + barPad
    return {
      // box 为文字可用区(左缘/宽度),draw 按 textAlign 换算锚点
      box: { x: inset, y: textY, width: canvasW - inset * 2, height: rowsH },
      unit,
      photoRect: { x: pad, y: band === 'top' ? barH : pad, width: imgW, height: imgH },
    }
  },

  draw: ({ ctx, box, unit, params, show, theme, photoRect, textAlign, fonts, settings }) => {
    const colors = frameColors(theme, params)

    ctx.save()
    // 照片与相框之间的发丝线,亮色相框下给出轮廓
    if (photoRect) {
      ctx.strokeStyle = colors.hairline
      ctx.lineWidth = Math.max(1, unit * 0.06)
      ctx.strokeRect(photoRect.x, photoRect.y, photoRect.width, photoRect.height)
    }

    // 署名信息条布局:双模块 space-between
    if (settings?.infoLayout === 'bar') {
      drawBarContent(ctx, {
        box,
        unit,
        cols: barColumns(params, show, settings.authorTemplate),
        brand: params.brand,
        logoStyle: settings.logoStyle,
        colors,
        light: lumaOf(colors.bg) >= 0.55,
        fonts,
      })
      ctx.restore()
      return
    }

    const rows = frameRows(params, show)
    const align = textAlign ?? 'left'
    const x = align === 'left' ? box.x : align === 'center' ? box.x + box.width / 2 : box.x + box.width

    ctx.textAlign = align
    ctx.textBaseline = 'top'
    let y = box.y
    for (const row of rows) {
      ctx.font = font(unit * row.size, row.weight, rowFamily(fonts, row.kind))
      ctx.fillStyle = colors[row.color]
      ctx.fillText(fitText(ctx, row.text, box.width), x, y)
      y += unit * row.size * LH
    }
    ctx.restore()
  },
}

/**
 * 自适应底色采样:取照片底部 25% 区域(信息栏相邻区)的均色,
 * 向中性灰收敛 25% 降低饱和度;处于中间调死区(文字对比不足)时推到边界外。
 * 必须传入原始位图尺寸(bitmap.width/height),保证结果与渲染分辨率无关。
 */
export function sampleAdaptiveColor(bitmap: ImageBitmap, imgW: number, imgH: number): string {
  const SW = 32
  const SH = 12
  const c = document.createElement('canvas')
  c.width = SW
  c.height = SH
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return '#101012'
  const sy = Math.floor(imgH * 0.75)
  const sh = Math.max(1, imgH - sy)
  ctx.drawImage(bitmap, 0, sy, imgW, sh, 0, 0, SW, SH)
  const data = ctx.getImageData(0, 0, SW, SH).data

  const n = SW * SH
  let r = 0
  let g = 0
  let b = 0
  for (let i = 0; i < n * 4; i += 4) {
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
  }
  r /= n
  g /= n
  b /= n

  const luma = (rr: number, gg: number, bb: number) => (0.2126 * rr + 0.7152 * gg + 0.0722 * bb) / 255

  // 向中性灰收敛 25%
  const gray = luma(r, g, b) * 255
  r = r * 0.75 + gray * 0.25
  g = g * 0.75 + gray * 0.25
  b = b * 0.75 + gray * 0.25

  // 中间调死区:把底色推离灰阶中部,保证文字对比
  const L = luma(r, g, b)
  if (L > 0.46 && L < 0.58) {
    const k = (L >= 0.52 ? 0.62 : 0.45) / Math.max(L, 0.001)
    r *= k
    g *= k
    b *= k
  }

  const hex = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

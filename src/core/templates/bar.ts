import { formatTimestamp } from '../exif'
import { drawBrandLogo, logoWidth } from '../logos'
import { fitText, font, joinNonEmpty, rowFamily, type RowFontKey, type WatermarkParams } from './types'
import type { Brand } from '../brands'
import type { FieldKey, LogoStyle } from '../settings'

/** 信息条配色(由各引擎从自身配色体系换算传入) */
export interface BarColors {
  text: string
  textSub: string
  hairline: string
}

export interface BarRow {
  kind: RowFontKey
  text: string
  size: number
  weight: number
  color: 'text' | 'textSub'
}

export interface BarColumns {
  /** 模块一(贴左):型号 / 镜头 */
  left: BarRow[]
  /** 模块二(贴右)文字:参数 / 作者·时间戳 */
  right: BarRow[]
}

const LH = 1.3

/** 作者模板渲染:'@{author}' → '@Example';空作者剔除整段,不留悬空 @ */
export function applyAuthorTemplate(template: string, author: string): string {
  if (author.trim() === '') return ''
  const out = template.replace('{author}', author).trim()
  return out
}

/** 双模块行内容(几何与字号在 drawBarContent/barContentH 中统一) */
export function barColumns(params: WatermarkParams, show: Record<FieldKey, boolean>, authorTemplate: string): BarColumns {
  const left: BarRow[] = []
  if (show.model && params.model) left.push({ kind: 'model', text: params.model, size: 0.95, weight: 600, color: 'text' })
  if (show.lens && params.lens) left.push({ kind: 'lens', text: params.lens, size: 0.72, weight: 400, color: 'textSub' })

  const paramLine = joinNonEmpty([
    show.focal ? params.focal : '',
    show.aperture ? params.aperture : '',
    show.shutter ? params.shutter : '',
    show.iso ? params.iso : '',
  ])
  const stamp = show.date ? (params.dateOriginal ? formatTimestamp(params.dateOriginal) : params.date) : ''
  const authorStr = show.author ? applyAuthorTemplate(authorTemplate, params.author) : ''
  const metaLine = joinNonEmpty([authorStr, stamp], ' · ')

  const right: BarRow[] = []
  if (paramLine) right.push({ kind: 'params', text: paramLine, size: 0.85, weight: 600, color: 'text' })
  if (metaLine) right.push({ kind: 'meta', text: metaLine, size: 0.72, weight: 400, color: 'textSub' })

  return { left, right }
}

/** 两行内容高(模块一/模块二同构:粗体首行 + 次行) */
export function barContentH(unit: number): { row1H: number; row2H: number; contentH: number } {
  const row1H = unit * 0.95 * LH
  const row2H = unit * 0.72 * LH
  return { row1H, row2H, contentH: row1H + row2H }
}

export interface BarDrawArgs {
  box: { x: number; y: number; width: number; height: number }
  unit: number
  cols: BarColumns
  brand: Brand
  logoStyle: LogoStyle
  colors: BarColors
  /** 信息栏底色为浅色(彩色 logo 对比度回退用) */
  light: boolean
  fonts?: Partial<Record<RowFontKey, string>>
}

/**
 * 署名信息条:space-between 双模块。
 * 模块一(型号/镜头)贴左缘;模块二(logo ┃ 参数 / 作者·时间戳)贴右缘,分隔线在 logo 与文字之间。
 */
export function drawBarContent(ctx: CanvasRenderingContext2D, args: BarDrawArgs): void {
  const { box, unit, cols, brand, logoStyle, colors, light, fonts } = args
  const { contentH } = barContentH(unit)
  const gap = unit * 0.7
  const divW = Math.max(1, unit * 0.06)

  const measureRows = (rows: BarRow[], maxW: number): number => {
    let w = 0
    for (const row of rows) {
      ctx.font = font(unit * row.size, row.weight, rowFamily(fonts, row.kind))
      w = Math.max(w, Math.min(ctx.measureText(row.text).width, maxW))
    }
    return w
  }
  const drawRows = (rows: BarRow[], x: number, maxW: number) => {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    let y = box.y
    for (const row of rows) {
      ctx.font = font(unit * row.size, row.weight, rowFamily(fonts, row.kind))
      ctx.fillStyle = colors[row.color]
      ctx.fillText(fitText(ctx, row.text, maxW), x, y)
      y += unit * 0.95 * LH
    }
  }

  // 模块一:贴左
  const leftW = measureRows(cols.left, box.width * 0.45)
  drawRows(cols.left, box.x, leftW)

  // 模块二:贴右(logo ┃ 文字);logo 与分隔线按实际渲染行数垂直居中
  const textW = measureRows(cols.right, box.width * 0.45)
  const logoH = unit * 1.55
  const minGap = unit * 1.5
  const logoMaxW = Math.max(0, box.width - leftW - textW - gap * 2 - divW - minGap)
  const logoW = logoWidth(ctx, brand, logoH, { textColor: colors.text, light, maxWidth: logoMaxW })
  const hasRight = cols.right.length > 0
  const blockW = hasRight ? logoW + gap + divW + gap + textW : logoW
  const blockX = box.x + box.width - blockW

  const usedH = hasRight && cols.right.length === 2 ? contentH : barContentH(unit).row1H
  const logoY = box.y + (usedH - logoH) / 2
  const divX = blockX + logoW + gap
  drawBrandLogo(ctx, brand, blockX, logoY, logoH, logoStyle, { textColor: colors.text, light, maxWidth: logoMaxW })
  if (hasRight) {
    ctx.fillStyle = colors.hairline
    ctx.fillRect(divX, box.y, divW, usedH)
    drawRows(cols.right, divX + divW + gap, textW)
  }
}

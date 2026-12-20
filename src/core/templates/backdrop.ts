import { barColumns, barContentH, drawBarContent } from './bar'
import { fitText, font, joinNonEmpty, roundRect, rowFamily, type TemplateDef, type RowFontKey, type WatermarkParams } from './types'
import type { FieldKey, WatermarkSettings } from '../settings'

const LH = 1.45

interface Row {
  kind: RowFontKey
  text: string
  size: number
  weight: number
}

function backdropRows(params: WatermarkParams, show: Record<FieldKey, boolean>): Row[] {
  const rows: Row[] = []
  const headline = joinNonEmpty([params.brand.logoText, show.model ? params.model : ''], ' ')
  if (headline) rows.push({ kind: 'model', text: headline, size: 1.0, weight: 600 })
  if (show.lens && params.lens) rows.push({ kind: 'lens', text: params.lens, size: 0.75, weight: 400 })
  const paramLine = joinNonEmpty([
    show.focal ? params.focal : '',
    show.aperture ? params.aperture : '',
    show.shutter ? params.shutter : '',
    show.iso ? params.iso : '',
  ])
  if (paramLine) rows.push({ kind: 'params', text: paramLine, size: 0.75, weight: 400 })
  const metaLine = joinNonEmpty([show.date ? params.date : '', show.note ? params.note : ''])
  if (metaLine) rows.push({ kind: 'meta', text: metaLine, size: 0.7, weight: 400 })
  if (show.author && params.author) rows.push({ kind: 'author', text: params.author, size: 0.7, weight: 400 })
  return rows
}

function metrics(
  imgW: number,
  imgH: number,
  settings: WatermarkSettings,
  params: WatermarkParams,
): { base: number; unit: number; margin: number; gap: number; bottomPad: number; rows: Row[]; rowsH: number; radius: number; band: 'top' | 'bottom' } {
  const base = Math.min(imgW, imgH)
  const unit = base * 0.02 * settings.scale
  const margin = base * 0.045 * settings.scale
  const gap = base * 0.03 * settings.scale
  const bottomPad = base * 0.045 * settings.scale
  const rows = backdropRows(params, settings.show)
  const rowsH =
    settings.infoLayout === 'bar' ? barContentH(unit).contentH : rows.reduce((acc, r) => acc + unit * r.size * LH, 0)
  const radius = base * 0.012 * settings.scale
  const band = settings.position.startsWith('top') ? 'top' : 'bottom'
  return { base, unit, margin, gap, bottomPad, rows, rowsH, radius, band }
}

/**
 * 虚化底卡片(参考小红书/拼图风格):
 * 照片放大虚化铺满画布作背景,照片本体圆角卡片浮于其上并带投影,
 * 下方居中两行/多行文字;文字颜色按已绘制的背景亮度自动切换深浅。
 */
export const backdropTemplate: TemplateDef = {
  id: 'backdrop',

  frameLayout: (imgW, imgH, settings, params) => {
    const { margin, gap, rowsH, bottomPad, band } = metrics(imgW, imgH, settings, params)
    if (band === 'top') {
      // 文字带在照片上方:上边距 + 文字带 + 间距 + 照片 + 下边距
      return {
        width: imgW + margin * 2,
        height: margin + rowsH + gap + imgH + margin,
        photoX: margin,
        photoY: margin + rowsH + gap,
      }
    }
    return {
      width: imgW + margin * 2,
      height: margin + imgH + gap + rowsH + bottomPad,
      photoX: margin,
      photoY: margin,
    }
  },

  paintBackground: (ctx, canvasW, canvasH, bitmap, photoW, photoH, settings, params) => {
    const { base } = metrics(photoW, photoH, settings, params)
    const blurPx = Math.max(2, base * 0.035 * settings.scale)
    // cover 比例并外扩 15%,避免模糊采样到画布外的透明区造成边缘发暗
    const s = Math.max(canvasW / photoW, canvasH / photoH) * 1.15
    const bw = photoW * s
    const bh = photoH * s
    ctx.save()
    ctx.filter = `blur(${blurPx}px)`
    ctx.drawImage(bitmap, (canvasW - bw) / 2, (canvasH - bh) / 2, bw, bh)
    ctx.filter = 'none'
    ctx.restore()
  },

  drawPhoto: (ctx, bitmap, photoRect, settings, params) => {
    const { radius } = metrics(photoRect.width, photoRect.height, settings, params)
    // 投影:先以圆角路径填充剪影产出阴影
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.4)'
    ctx.shadowBlur = radius * 2
    ctx.shadowOffsetY = radius * 0.5
    roundRect(ctx, photoRect.x, photoRect.y, photoRect.width, photoRect.height, radius)
    ctx.fillStyle = '#000000'
    ctx.fill()
    ctx.restore()
    // 圆角裁剪绘制照片
    ctx.save()
    roundRect(ctx, photoRect.x, photoRect.y, photoRect.width, photoRect.height, radius)
    ctx.clip()
    ctx.drawImage(bitmap, photoRect.x, photoRect.y, photoRect.width, photoRect.height)
    ctx.restore()
  },

  layout: (_ctx, imgW, imgH, settings, params) => {
    const { unit, margin, rowsH, gap, band } = metrics(imgW, imgH, settings, params)
    const canvasW = imgW + margin * 2
    const maxTextW = canvasW - margin * 2
    const textY = band === 'top' ? margin : margin + imgH + gap
    // bar 布局按左上角定位(space-between);rows 布局的 x 存中点(draw 按 textAlign 换算锚点)
    return {
      box:
        settings.infoLayout === 'bar'
          ? { x: margin, y: textY, width: maxTextW, height: rowsH }
          : { x: canvasW / 2, y: textY, width: maxTextW, height: rowsH },
      unit,
    }
  },

  draw: ({ ctx, box, unit, params, show, textAlign, fonts, settings }) => {
    // 署名信息条布局:双模块 space-between,直接绘于虚化背景上,深浅按背景亮度
    if (settings?.infoLayout === 'bar') {
      const darkText = isBrightBackdrop(ctx, box)
      const textColor = darkText ? '#1A1A1E' : '#FAFAFA'
      const textSub = darkText ? 'rgba(26, 26, 30, 0.78)' : 'rgba(250, 250, 250, 0.85)'
      ctx.save()
      if (!darkText) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
        ctx.shadowBlur = unit * 0.5
      }
      drawBarContent(ctx, {
        box,
        unit,
        cols: barColumns(params, show, settings.authorTemplate),
        brand: params.brand,
        logoStyle: settings.logoStyle,
        colors: { text: textColor, textSub, hairline: darkText ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 255, 255, 0.3)' },
        light: darkText,
        fonts,
      })
      ctx.restore()
      return
    }

    const rows = backdropRows(params, show)
    const align = textAlign ?? 'center'
    const darkText = isBrightBackdrop(ctx, box)
    const textColor = darkText ? '#1A1A1E' : '#FAFAFA'
    const textSub = darkText ? 'rgba(26, 26, 30, 0.78)' : 'rgba(250, 250, 250, 0.85)'

    ctx.save()
    if (!darkText) {
      // 浅色文字在亮虚化底上加轻微暗投影提高可读性
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
      ctx.shadowBlur = unit * 0.5
    }
    ctx.textAlign = align
    ctx.textBaseline = 'top'
    const x = align === 'center' ? box.x : align === 'left' ? box.x - box.width / 2 : box.x + box.width / 2
    let y = box.y
    for (const row of rows) {
      ctx.font = font(unit * row.size, row.weight, rowFamily(fonts, row.kind))
      ctx.fillStyle = row.weight >= 600 ? textColor : textSub
      ctx.fillText(fitText(ctx, row.text, box.width), x, y)
      y += unit * row.size * LH
    }
    ctx.restore()
  },
}

/** 采样当前画布上文字区域(已绘制好的虚化背景)的平均亮度 */
function isBrightBackdrop(ctx: CanvasRenderingContext2D, box: { x: number; y: number; width: number; height: number }): boolean {
  const SW = 32
  const SH = 8
  if (box.width <= 0 || box.height <= 0) return false
  const tmp = document.createElement('canvas')
  tmp.width = SW
  tmp.height = SH
  const tctx = tmp.getContext('2d', { willReadFrequently: true })
  if (!tctx) return false
  tctx.drawImage(ctx.canvas, box.x, box.y, box.width, box.height, 0, 0, SW, SH)
  const data = tctx.getImageData(0, 0, SW, SH).data
  let luma = 0
  const n = SW * SH
  for (let i = 0; i < n * 4; i += 4) {
    luma += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
  }
  return luma / n >= 0.55
}

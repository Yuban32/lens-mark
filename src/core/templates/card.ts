import { barColumns, barContentH, drawBarContent } from './bar'
import { font, fitText, joinNonEmpty, placeBox, rowFamily, roundRect, themeColors, type TemplateDef, type RowFontKey, type WatermarkParams } from './types'
import type { FieldKey } from '../settings'

const LH = 1.4 // 行高系数

interface Row {
  kind: RowFontKey
  text: string
  size: number
  weight: number
  color: 'text' | 'textSub'
}

function cardRows(params: WatermarkParams, show: Record<FieldKey, boolean>): Row[] {
  const rows: Row[] = []
  if (show.model && params.model) rows.push({ kind: 'model', text: params.model, size: 1, weight: 600, color: 'text' })
  if (show.lens && params.lens) rows.push({ kind: 'lens', text: params.lens, size: 0.82, weight: 400, color: 'textSub' })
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

/** 信息卡片(小红书风):左侧品牌块 + 右侧参数行 */
export const cardTemplate: TemplateDef = {
  id: 'card',
  layout: (ctx, imgW, imgH, settings, params) => {
    const base = Math.min(imgW, imgH)
    const unit = base * 0.02 * settings.scale
    const margin = base * 0.035 * settings.scale
    const pad = unit * 1.1
    const gap = unit * 1.2

    // 署名信息条布局:整幅宽条(双模块 space-between)
    if (settings.infoLayout === 'bar') {
      const width = Math.min(imgW - margin * 2, imgW * 0.96)
      const height = unit * 1.1 * 2 + barContentH(unit).contentH
      const { x, y } = placeBox(settings.position, imgW, imgH, width, height, margin)
      return { box: { x, y, width, height }, unit }
    }

    const rows = cardRows(params, settings.show)

    ctx.font = font(unit * 1.02, 700)
    const brandW = Math.max(ctx.measureText(params.brand.logoText).width, unit * 4.4)
    let rightW = 0
    for (const row of rows) {
      ctx.font = font(unit * row.size, row.weight)
      rightW = Math.max(rightW, ctx.measureText(row.text).width)
    }
    if (rightW === 0) rightW = unit * 8

    const maxW = Math.min(imgW - margin * 2, imgW * 0.62)
    const width = Math.min(maxW, pad * 2 + brandW + gap + rightW)
    const contentH = rows.reduce((acc, r) => acc + unit * r.size * LH, 0)
    const height = Math.max(unit * 4.2, pad * 2 + contentH)
    const { x, y } = placeBox(settings.position, imgW, imgH, width, height, margin)
    return { box: { x, y, width, height }, unit }
  },

  draw: ({ ctx, box, unit, params, show, theme, fonts, settings }) => {
    const colors = themeColors(theme)
    const pad = unit * 1.1
    const gap = unit * 1.2

    ctx.save()
    roundRect(ctx, box.x, box.y, box.width, box.height, unit * 0.75)
    ctx.fillStyle = colors.bg
    ctx.fill()

    // 署名信息条布局:双模块 space-between
    if (settings?.infoLayout === 'bar') {
      drawBarContent(
        ctx,
        {
          box: { x: box.x + pad, y: box.y + pad, width: box.width - pad * 2, height: box.height - pad * 2 },
          unit,
          cols: barColumns(params, show, settings.authorTemplate),
          brand: params.brand,
          logoStyle: settings.logoStyle,
          colors: { text: colors.text, textSub: colors.textSub, hairline: colors.divider },
          light: theme === 'light',
          fonts,
        },
      )
      ctx.restore()
      return
    }

    const rows = cardRows(params, show)

    // 品牌块(垂直居中)
    ctx.font = font(unit * 1.02, 700, rowFamily(fonts, 'brand'))
    const brandW = Math.max(ctx.measureText(params.brand.logoText).width, unit * 4.4)
    const innerH = box.height - pad * 2
    const brandX = box.x + pad
    const brandCY = box.y + pad + innerH / 2
    ctx.textBaseline = 'middle'
    ctx.fillStyle = colors.text
    ctx.fillText(fitText(ctx, params.brand.logoText, brandW), brandX, brandCY - unit * 0.34)
    if (params.brand.mark === 'red-dot') {
      ctx.fillStyle = params.brand.accent
      ctx.beginPath()
      ctx.arc(brandX + ctx.measureText(params.brand.logoText).width / 2 + unit * 0.9, brandCY + unit * 0.42, unit * 0.26, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillStyle = params.brand.accent
      ctx.fillRect(brandX, brandCY + unit * 0.22, unit * 1.6, unit * 0.13)
    }

    // 分隔线
    ctx.fillStyle = colors.divider
    ctx.fillRect(brandX + brandW + gap / 2, box.y + pad, 1, innerH)

    // 右侧参数行(逐行字体)
    const textX = brandX + brandW + gap
    const maxTextW = box.x + box.width - pad - textX
    let y = box.y + pad
    ctx.textBaseline = 'top'
    for (const row of rows) {
      ctx.font = font(unit * row.size, row.weight, rowFamily(fonts, row.kind))
      ctx.fillStyle = colors[row.color]
      ctx.fillText(fitText(ctx, row.text, maxTextW), textX, y)
      y += unit * row.size * LH
    }
    ctx.restore()
  },
}

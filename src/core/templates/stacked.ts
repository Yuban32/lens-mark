import { barColumns, barContentH, drawBarContent } from './bar'
import { fitText, font, joinNonEmpty, placeBox, rowFamily, type TemplateDef, type RowFontKey } from './types'

const LH = 1.35

interface Row {
  kind: RowFontKey
  text: string
  size: number
  weight: number
  color: string
}

/** 大字排版:品牌字标 + 大号机型 + 参数行,无底卡,白字投影 */
export const stackedTemplate: TemplateDef = {
  id: 'stacked',
  layout: (ctx, imgW, imgH, settings, params) => {
    const base = Math.min(imgW, imgH)
    const unit = base * 0.02 * settings.scale
    const margin = base * 0.035 * settings.scale

    // 署名信息条布局:全宽双模块 + 白字投影
    if (settings.infoLayout === 'bar') {
      const width = imgW - margin * 2
      const height = barContentH(unit).contentH
      const { x, y } = placeBox(settings.position, imgW, imgH, width, height, margin)
      return { box: { x, y, width, height }, unit }
    }

    const rows: Row[] = []
    if (params.brand.logoText) rows.push({ kind: 'brand', text: params.brand.logoText, size: 0.85, weight: 700, color: params.brand.accent })
    if (settings.show.model && params.model) rows.push({ kind: 'model', text: params.model, size: 2.3, weight: 700, color: '#FFFFFF' })
    const paramLine = joinNonEmpty([
      settings.show.lens ? params.lens : '',
      settings.show.focal ? params.focal : '',
      settings.show.aperture ? params.aperture : '',
      settings.show.shutter ? params.shutter : '',
      settings.show.iso ? params.iso : '',
    ])
    if (paramLine) rows.push({ kind: 'params', text: paramLine, size: 0.85, weight: 400, color: 'rgba(255, 255, 255, 0.92)' })
    const metaLine = joinNonEmpty([settings.show.date ? params.date : '', settings.show.note ? params.note : ''])
    if (metaLine) rows.push({ kind: 'meta', text: metaLine, size: 0.75, weight: 400, color: 'rgba(255, 255, 255, 0.8)' })
    if (settings.show.author && params.author) rows.push({ kind: 'author', text: params.author, size: 0.85, weight: 400, color: 'rgba(255, 255, 255, 0.92)' })

    const maxW = imgW - margin * 2
    let width = 0
    let height = 0
    for (const row of rows) {
      ctx.font = font(unit * row.size, row.weight)
      width = Math.max(width, ctx.measureText(row.text).width)
      height += unit * row.size * LH
    }
    width = Math.min(width, maxW)
    const { x, y } = placeBox(settings.position, imgW, imgH, width, height, margin)
    return { box: { x, y, width, height }, unit }
  },

  draw: ({ ctx, box, unit, params, show, fonts, settings }) => {
    // 署名信息条布局:双模块 space-between,白字投影(无底)
    if (settings?.infoLayout === 'bar') {
      ctx.save()
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
      ctx.shadowBlur = unit * 0.4
      drawBarContent(ctx, {
        box,
        unit,
        cols: barColumns(params, show, settings.authorTemplate),
        brand: params.brand,
        logoStyle: settings.logoStyle,
        colors: { text: '#FFFFFF', textSub: 'rgba(255, 255, 255, 0.85)', hairline: 'rgba(255, 255, 255, 0.35)' },
        light: false,
        fonts,
      })
      ctx.restore()
      return
    }

    const rows: Row[] = []
    if (params.brand.logoText) rows.push({ kind: 'brand', text: params.brand.logoText, size: 0.85, weight: 700, color: params.brand.accent })
    if (show.model && params.model) rows.push({ kind: 'model', text: params.model, size: 2.3, weight: 700, color: '#FFFFFF' })
    const paramLine = joinNonEmpty([
      show.lens ? params.lens : '',
      show.focal ? params.focal : '',
      show.aperture ? params.aperture : '',
      show.shutter ? params.shutter : '',
      show.iso ? params.iso : '',
    ])
    if (paramLine) rows.push({ kind: 'params', text: paramLine, size: 0.85, weight: 400, color: 'rgba(255, 255, 255, 0.92)' })
    const metaLine = joinNonEmpty([show.date ? params.date : '', show.note ? params.note : ''])
    if (metaLine) rows.push({ kind: 'meta', text: metaLine, size: 0.75, weight: 400, color: 'rgba(255, 255, 255, 0.8)' })
    if (show.author && params.author) rows.push({ kind: 'author', text: params.author, size: 0.85, weight: 400, color: 'rgba(255, 255, 255, 0.92)' })

    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
    ctx.shadowBlur = unit * 0.4
    ctx.textBaseline = 'top'
    let y = box.y
    for (const row of rows) {
      ctx.font = font(unit * row.size, row.weight, rowFamily(fonts, row.kind))
      ctx.fillStyle = row.color
      ctx.fillText(fitText(ctx, row.text, box.width), box.x, y)
      y += unit * row.size * LH
    }
    ctx.restore()
  },
}

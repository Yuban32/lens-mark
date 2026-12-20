import { barColumns, barContentH, drawBarContent } from './bar'
import { font, fitText, joinNonEmpty, placeBox, roundRect, themeColors, rowFamily, type TemplateDef, type RowFontKey, type WatermarkParams } from './types'
import type { FieldKey } from '../settings'

interface Segment {
  text: string
  bold: boolean
  accent: boolean
  kind: RowFontKey
}

function buildSegments(params: WatermarkParams, show: Record<FieldKey, boolean>): Segment[] {
  const SEP = '  ·  '
  const s: Segment[] = []
  const rest = joinNonEmpty([
    show.model ? params.model : '',
    show.lens ? params.lens : '',
    show.focal ? params.focal : '',
    show.aperture ? params.aperture : '',
    show.shutter ? params.shutter : '',
    show.iso ? params.iso : '',
    show.date ? params.date : '',
    show.note ? params.note : '',
    show.author ? params.author : '',
  ], SEP)
  s.push({ text: params.brand.logoText, bold: true, accent: true, kind: 'brand' })
  if (rest) s.push({ text: rest, bold: false, accent: false, kind: 'params' })
  return s
}

/** 极简单行信息条:品牌字标(强调色)+ 单行参数 */
export const stripTemplate: TemplateDef = {
  id: 'strip',
  layout: (ctx, imgW, imgH, settings, params) => {
    const base = Math.min(imgW, imgH)
    const unit = base * 0.02 * settings.scale
    const margin = base * 0.035 * settings.scale
    const fontSize = unit * 0.9
    const padX = unit * 1.3

    // 署名信息条布局:宽胶囊双模块
    if (settings.infoLayout === 'bar') {
      const width = Math.min(imgW - margin * 2, imgW * 0.96)
      const height = unit * 0.9 + barContentH(unit).contentH
      const { x, y } = placeBox(settings.position, imgW, imgH, width, height, margin)
      return { box: { x, y, width, height }, unit }
    }

    ctx.font = font(fontSize, 700)
    let width = 0
    for (const seg of buildSegments(params, settings.show)) {
      ctx.font = font(fontSize, seg.bold ? 700 : 400, rowFamily(settings.fonts, seg.kind))
      width += ctx.measureText(seg.text).width
    }
    width += padX * 2
    const height = fontSize * 2.2
    const maxW = imgW - margin * 2
    width = Math.min(width, maxW)
    const { x, y } = placeBox(settings.position, imgW, imgH, width, height, margin)
    return { box: { x, y, width, height }, unit }
  },

  draw: ({ ctx, box, unit, params, show, theme, fonts, settings }) => {
    const colors = themeColors(theme)
    const fontSize = unit * 0.9
    const padX = unit * 1.3

    ctx.save()
    roundRect(ctx, box.x, box.y, box.width, box.height, box.height / 2)
    ctx.fillStyle = colors.bg
    ctx.fill()

    // 署名信息条布局:双模块 space-between(胶囊内)
    if (settings?.infoLayout === 'bar') {
      drawBarContent(ctx, {
        box: { x: box.x + padX, y: box.y + unit * 0.45, width: box.width - padX * 2, height: box.height - unit * 0.9 },
        unit,
        cols: barColumns(params, show, settings.authorTemplate),
        brand: params.brand,
        logoStyle: settings.logoStyle,
        colors: { text: colors.text, textSub: colors.textSub, hairline: colors.divider },
        light: theme === 'light',
        fonts,
      })
      ctx.restore()
      return
    }

    ctx.textBaseline = 'middle'
    const midY = box.y + box.height / 2
    let x = box.x + padX
    const maxTextW = box.width - padX * 2
    const segs = buildSegments(params, show)

    // 可用宽度按比例分配,超出截断
    ctx.font = font(fontSize, 400)
    const totalW = segs.reduce((acc, seg) => {
      ctx.font = font(fontSize, seg.bold ? 700 : 400, rowFamily(fonts, seg.kind))
      return acc + ctx.measureText(seg.text).width
    }, 0)
    const overflow = totalW > maxTextW

    for (const seg of segs) {
      ctx.font = font(fontSize, seg.bold ? 700 : 400, rowFamily(fonts, seg.kind))
      const segW = ctx.measureText(seg.text).width
      const allowed = overflow ? Math.max(0, segW * (maxTextW / totalW)) : segW
      ctx.fillStyle = seg.accent ? params.brand.accent : colors.text
      ctx.fillText(fitText(ctx, seg.text, allowed), x, midY)
      x += segW
    }
    ctx.restore()
  },
}

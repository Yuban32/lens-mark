import { fitText, font, joinNonEmpty, placeBox, type TemplateDef } from './types'
import type { WatermarkParams } from './types'
import type { FieldKey } from '../settings'

const LH = 1.35

interface OfficialConfig {
  id: string
  logo: string
  /** 品牌字标色(水印内容色) */
  logoColor: string
  align: 'left' | 'right' | 'center'
  /** 徕卡式:字标前红点 */
  redDot?: boolean
  /** 字标/机型字号(×unit); Sony 字标大、机型小,其余相反 */
  logoSize: number
  modelSize: number
}

interface Row {
  text: string
  size: number
  weight: number
  color: string
}

function officialRows(cfg: OfficialConfig, params: WatermarkParams, show: Record<FieldKey, boolean>): Row[] {
  const rows: Row[] = []
  if (cfg.logo) rows.push({ text: cfg.logo, size: cfg.logoSize, weight: 700, color: cfg.logoColor })
  if (show.model && params.model) rows.push({ text: params.model, size: cfg.modelSize, weight: 700, color: '#FFFFFF' })
  const paramLine = joinNonEmpty([
    show.lens ? params.lens : '',
    show.focal ? params.focal : '',
    show.aperture ? params.aperture : '',
    show.shutter ? params.shutter : '',
    show.iso ? params.iso : '',
  ])
  if (paramLine) rows.push({ text: paramLine, size: 0.85, weight: 400, color: 'rgba(255, 255, 255, 0.92)' })
  const metaLine = joinNonEmpty([show.date ? params.date : '', show.note ? params.note : ''])
  if (metaLine) rows.push({ text: metaLine, size: 0.75, weight: 400, color: 'rgba(255, 255, 255, 0.8)' })
  return rows
}

/** 仿官方排版引擎:白字投影 + 品牌字标(可选红点)+ 左/右/中对齐 */
function makeOfficial(cfg: OfficialConfig): TemplateDef {
  return {
    id: cfg.id,
    layout: (ctx, imgW, imgH, settings, params) => {
      const base = Math.min(imgW, imgH)
      const unit = base * 0.02 * settings.scale
      const margin = base * 0.035 * settings.scale
      const rows = officialRows(cfg, params, settings.show)
      let width = 0
      let height = 0
      for (const row of rows) {
        ctx.font = font(unit * row.size, row.weight)
        const dotExtra = cfg.redDot && row === rows[0] ? unit * 1.9 : 0
        width = Math.max(width, ctx.measureText(row.text).width + dotExtra)
        height += unit * row.size * LH
      }
      width = Math.min(Math.max(width, unit * 6), imgW - margin * 2)
      const { x, y } = placeBox(settings.position, imgW, imgH, width, height, margin)
      return { box: { x, y, width, height }, unit }
    },

    draw: ({ ctx, box, unit, params, show }) => {
      const rows = officialRows(cfg, params, show)
      ctx.save()
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
      ctx.shadowBlur = unit * 0.4
      ctx.textBaseline = 'top'
      let y = box.y
      rows.forEach((row, idx) => {
        ctx.font = font(unit * row.size, row.weight)
        const rowH = unit * row.size * LH
        const dotExtra = cfg.redDot && idx === 0 ? unit * 1.9 : 0
        const rowW = ctx.measureText(row.text).width + dotExtra
        let textX = box.x
        if (cfg.align === 'center') textX = box.x + (box.width - rowW) / 2
        else if (cfg.align === 'right') textX = box.x + box.width - rowW

        if (cfg.redDot && idx === 0) {
          const dotR = unit * 0.36
          ctx.fillStyle = '#E20612'
          ctx.beginPath()
          ctx.arc(textX + dotR, y + rowH / 2, dotR, 0, Math.PI * 2)
          ctx.fill()
          textX += dotR * 2 + unit * 0.55
        }

        ctx.fillStyle = row.color
        ctx.fillText(fitText(ctx, row.text, box.width - dotExtra), textX, y)
        y += rowH
      })
      ctx.restore()
    },
  }
}

export const OFFICIAL_TEMPLATES: TemplateDef[] = [
  makeOfficial({ id: 'official-sony', logo: 'SONY', logoColor: '#FFFFFF', align: 'left', logoSize: 1.9, modelSize: 0.95 }),
  makeOfficial({ id: 'official-canon', logo: 'Canon', logoColor: '#CC0000', align: 'left', logoSize: 0.9, modelSize: 2.0 }),
  makeOfficial({ id: 'official-fujifilm', logo: 'FUJIFILM', logoColor: '#00A34D', align: 'left', logoSize: 0.9, modelSize: 2.0 }),
  makeOfficial({ id: 'official-hasselblad', logo: 'HASSELBLAD', logoColor: '#FFFFFF', align: 'center', logoSize: 0.9, modelSize: 2.0 }),
  makeOfficial({ id: 'official-leica', logo: 'LEICA', logoColor: '#FFFFFF', align: 'right', redDot: true, logoSize: 0.95, modelSize: 2.0 }),
]

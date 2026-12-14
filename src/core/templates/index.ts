import { backdropTemplate } from './backdrop'
import { cardTemplate } from './card'
import { frameTemplate } from './frame'
import { stackedTemplate } from './stacked'
import { stripTemplate } from './strip'
import { OFFICIAL_TEMPLATES } from './official'
import type { TemplateDef } from './types'

/** 参数卡片类模板(相框、虚化底卡片居前) */
export const CARD_TEMPLATES: TemplateDef[] = [frameTemplate, backdropTemplate, cardTemplate, stripTemplate, stackedTemplate]

export { OFFICIAL_TEMPLATES }

export const TEMPLATES: TemplateDef[] = [...CARD_TEMPLATES, ...OFFICIAL_TEMPLATES]

export function getTemplate(id: string): TemplateDef {
  return TEMPLATES.find((t) => t.id === id) ?? cardTemplate
}

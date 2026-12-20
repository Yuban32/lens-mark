import { backdropTemplate } from './backdrop'
import { cardTemplate } from './card'
import { frameTemplate } from './frame'
import { stackedTemplate } from './stacked'
import { stripTemplate } from './strip'
import type { TemplateDef } from './types'

/** 参数卡片类模板(相框、虚化底卡片居前) */
export const CARD_TEMPLATES: TemplateDef[] = [frameTemplate, backdropTemplate, cardTemplate, stripTemplate, stackedTemplate]

export const TEMPLATES: TemplateDef[] = CARD_TEMPLATES

export function getTemplate(id: string): TemplateDef {
  return TEMPLATES.find((t) => t.id === id) ?? cardTemplate
}

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { en } from './en'
import { zhCN, type Dict, type Lang } from './zh-CN'

const DICTS: Record<Lang, Dict> = { 'zh-CN': zhCN, en }

const STORAGE_KEY = 'lensmark.lang'

function loadLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh-CN' || saved === 'en') return saved
  } catch {
    /* localStorage 不可用时用默认语言 */
  }
  return 'zh-CN'
}

type Params = Record<string, string | number>

export interface I18n {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: keyof Dict, params?: Params) => string
}

export const I18nContext = createContext<I18n | null>(null)

export function useI18n(): I18n {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within I18nProvider')
  return ctx
}

/** 供 Provider 使用:语言状态 + t 函数(拆出以便 index.tsx 仅导出组件) */
export function useI18nState(): I18n {
  const [lang, setLangState] = useState<Lang>(loadLang)

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* ignore */
    }
  }, [])

  const t = useCallback(
    (key: keyof Dict, params?: Params) => {
      let text: string = DICTS[lang][key] ?? key
      if (params) {
        for (const [name, value] of Object.entries(params)) {
          text = text.replaceAll(`{${name}}`, String(value))
        }
      }
      return text
    },
    [lang],
  )

  return useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
}

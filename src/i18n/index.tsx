import type { ReactNode } from 'react'
import { I18nContext, useI18nState } from './context'

/** 语言 Provider:应用根部挂载一次。hook 从 ./context 导入。 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const value = useI18nState()
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/**
 * 用户自定义字体:文件存 userData/fonts(主进程),渲染层按 family 注册 FontFace。
 * family 命名由主进程保证唯一:'user-' + 清洗后的文件名(去扩展名)。
 * 列表状态由本模块维护(loadUserFonts / importUserFont / deleteUserFont)。
 */

export interface UserFont {
  name: string
  family: string
}

/** 内置字体:随应用分发(@font-face),不可删除;选中后写入配置,跨机器导入配置无需重装 */
export const BUILTIN_FONT: UserFont = {
  name: '霞鹜文楷 Mono(内置)',
  family: 'LXGW WenKai Mono',
}

const registered = new Set<string>()
const list: UserFont[] = []
let loaded = false

async function registerFontBuffer(family: string, buf: ArrayBuffer | Uint8Array): Promise<void> {
  const fontFace = new FontFace(family, buf as ArrayBuffer)
  await fontFace.load()
  document.fonts.add(fontFace)
  registered.add(family)
}

/** 启动加载:列出 userData/fonts 中的字体并注册;幂等 */
export async function loadUserFonts(): Promise<UserFont[]> {
  if (loaded) return [...list]
  const main = (await window.ipcRenderer.invoke('fonts:list')) as UserFont[]
  for (const f of main) {
    if (registered.has(f.family)) continue
    try {
      const buf = (await window.ipcRenderer.invoke('fonts:read', { name: f.name })) as ArrayBuffer
      await registerFontBuffer(f.family, buf)
      list.push(f)
    } catch {
      // 单个字体损坏跳过
    }
  }
  loaded = true
  return [...list]
}

/** 导入:渲染层持有字节,主进程落盘,渲染层直接注册 */
export async function importUserFont(file: File): Promise<UserFont | null> {
  try {
    const buffer = await file.arrayBuffer()
    const saved = (await window.ipcRenderer.invoke('fonts:save', {
      name: file.name,
      buffer,
    })) as UserFont
    if (registered.has(saved.family)) return saved
    await registerFontBuffer(saved.family, buffer)
    list.push(saved)
    return saved
  } catch {
    return null
  }
}

export async function deleteUserFont(name: string): Promise<void> {
  await window.ipcRenderer.invoke('fonts:delete', { name })
  const f = list.find((x) => x.name === name)
  if (f) registered.delete(f.family)
  const idx = list.findIndex((x) => x.name === name)
  if (idx >= 0) list.splice(idx, 1)
}

export function getUserFonts(): UserFont[] {
  return [BUILTIN_FONT, ...list]
}

export function getRegisteredFamilies(): string[] {
  return [BUILTIN_FONT.family, ...registered]
}

/** canvas 渲染前确保内置/用户字体族完成加载 */
export async function ensureUserFontsLoaded(): Promise<void> {
  await Promise.all(
    getRegisteredFamilies().map((family) =>
      document.fonts.load(`16px ${family}`).catch(() => undefined),
    ),
  )
}

import { BRAND_LOGOS } from './logo-data'
import type { Brand } from './brands'
import type { LogoStyle } from './settings'
import { font } from './templates/types'

/** hex → 亮度(0-1);仅用于对比度回退判断 */
function hexLuma(hex: string): number | null {
  const m = hex.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return null
  const s = m[1]
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

/**
 * 彩色模式的对比度回退:官方色与信息栏底色过近(白上白/黑上黑)时改用文字色。
 * light = 信息栏底色为浅色。
 */
function pickColor(fill: string | undefined, textColor: string, light: boolean, accent?: string): string {
  if (fill) {
    const L = hexLuma(fill)
    if (L === null || (light ? L > 0.85 : L < 0.12)) return textColor
    return fill
  }
  if (accent) {
    const L = hexLuma(accent)
    if (L !== null && !(light ? L > 0.85 : L < 0.12)) return accent
  }
  return textColor
}

export function hasVectorLogo(brandId: string): boolean {
  return brandId in BRAND_LOGOS
}

export interface LogoOpts {
  textColor: string
  light: boolean
  maxWidth?: number
}

/** wordmark 文字字标的字号与宽度(超宽按比例压缩),矢量与文字两种实现共用定位逻辑 */
function wordmarkMetrics(ctx: CanvasRenderingContext2D, text: string, height: number, maxWidth?: number): { size: number; width: number } {
  let size = height * 0.92
  ctx.font = font(size, 700)
  let width = ctx.measureText(text).width
  if (maxWidth !== undefined) {
    while (size > 1 && width > maxWidth) {
      size *= 0.9
      ctx.font = font(size, 700)
      width = ctx.measureText(text).width
    }
  }
  return { size, width }
}

/**
 * 量取品牌 logo 在目标高度下的实际宽度(与 drawBrandLogo 一致;space-between 布局先量后画)。
 */
export function logoWidth(ctx: CanvasRenderingContext2D, brand: Brand, height: number, opts: LogoOpts): number {
  const logo = BRAND_LOGOS[brand.id]
  if (logo) {
    const aspect = logo.w / logo.h
    const h = opts.maxWidth !== undefined ? Math.min(height, opts.maxWidth / aspect) : height
    return h * aspect
  }
  return wordmarkMetrics(ctx, brand.logoText, height, opts.maxWidth).width
}

/**
 * 绘制品牌 logo(矢量 path 或 wordmark 文字字标回退),返回实际宽度。
 * x/y 为目标区域左上角;height 为目标像素高;maxWidth 限制宽度(超限时矢量按比例缩小、文字按宽度压缩)。
 */
export function drawBrandLogo(
  ctx: CanvasRenderingContext2D,
  brand: Brand,
  x: number,
  y: number,
  height: number,
  style: LogoStyle,
  opts: LogoOpts,
): number {
  const logo = BRAND_LOGOS[brand.id]
  if (logo) {
    const aspect = logo.w / logo.h
    const h = opts.maxWidth !== undefined ? Math.min(height, opts.maxWidth / aspect) : height
    const w = h * aspect
    const s = h / logo.h
    ctx.save()
    // viewBox 已收紧到内容包围盒:x0/y0 平移使内容左上角对准目标位置
    ctx.translate(x, y + (height - h) / 2)
    ctx.scale(s, s)
    ctx.translate(-logo.x0, -logo.y0)
    for (const p of logo.paths) {
      ctx.fillStyle = style === 'mono' ? opts.textColor : pickColor(p.fill, opts.textColor, opts.light)
      ctx.fill(new Path2D(p.d))
    }
    ctx.restore()
    return w
  }

  // wordmark 回退:品牌字标文字(无矢量资源的品牌 / 通用品牌)
  const color = style === 'mono' ? opts.textColor : pickColor(undefined, opts.textColor, opts.light, brand.accent)
  ctx.save()
  const { size, width } = wordmarkMetrics(ctx, brand.logoText, height, opts.maxWidth)
  ctx.fillStyle = color
  ctx.textBaseline = 'top'
  ctx.fillText(brand.logoText, x, y + (height - size) / 2)
  ctx.restore()
  return width
}

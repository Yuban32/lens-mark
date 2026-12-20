import { buildParams, type WatermarkSettings } from './settings'
import type { PhotoItem } from './photo'
import { getTemplate } from './templates'
import { sampleAdaptiveColor } from './templates/frame'
import { getRegisteredFamilies } from './fonts'

let fontsPromise: Promise<void> | null = null

/** canvas 绘制不会触发 webfont 加载,渲染前确保 Inter 与用户字体已就绪(失败则回退系统字体) */
function ensureFonts(): Promise<void> {
  if (fontsPromise === null) {
    fontsPromise = Promise.all([
      document.fonts.load('400 16px Inter'),
      document.fonts.load('600 16px Inter'),
      document.fonts.load('700 16px Inter'),
      ...getRegisteredFamilies().map((family) => document.fonts.load(`16px ${family}`)),
    ]).then(
      () => undefined,
      () => undefined,
    )
  }
  return fontsPromise
}

/** 自适应底色按照片缓存:基于原始位图尺寸采样,与渲染分辨率无关(各 zoom 档预览与导出共用同一颜色) */
const adaptiveColors = new Map<string, string>()

function adaptiveColorFor(photo: PhotoItem, bitmap: ImageBitmap): string {
  let color = adaptiveColors.get(photo.id)
  if (color === undefined) {
    color = sampleAdaptiveColor(bitmap, bitmap.width, bitmap.height)
    adaptiveColors.set(photo.id, color)
  }
  return color
}

/**
 * 渲染带水印的照片画布。
 * @param maxSide 预览时限制最大边长以保证性能;导出时不传(全分辨率)
 */
export async function renderWatermark(
  photo: PhotoItem,
  settings: WatermarkSettings,
  maxSide?: number,
): Promise<HTMLCanvasElement> {
  await ensureFonts()
  const bitmap = await createImageBitmap(photo.file)
  try {
    let w = bitmap.width
    let h = bitmap.height
    if (maxSide !== undefined && Math.max(w, h) > maxSide) {
      const s = maxSide / Math.max(w, h)
      w = Math.max(1, Math.round(w * s))
      h = Math.max(1, Math.round(h * s))
    }

    const params = buildParams(photo, settings)
    if (settings.cardTheme === 'adaptive') {
      params.frameColor = adaptiveColorFor(photo, bitmap)
    }

    const template = getTemplate(settings.templateId)
    const frame = template.frameLayout?.(w, h, settings, params)

    const canvas = document.createElement('canvas')
    canvas.width = frame ? frame.width : w
    canvas.height = frame ? frame.height : h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas unavailable')
    ctx.imageSmoothingQuality = 'high'

    // 相框/背景底色在照片之前铺(不参与水印不透明度)
    if (frame && template.paintBackground) {
      template.paintBackground(ctx, canvas.width, canvas.height, bitmap, w, h, settings, params)
    }
    const photoRect = { x: frame ? frame.photoX : 0, y: frame ? frame.photoY : 0, width: w, height: h }
    if (frame && template.drawPhoto) {
      template.drawPhoto(ctx, bitmap, photoRect, settings, params)
    } else {
      ctx.drawImage(bitmap, photoRect.x, photoRect.y, w, h)
    }

    const result = template.layout(ctx, w, h, settings, params)
    const textAlign = settings.position.endsWith('left') ? 'left' : settings.position.endsWith('right') ? 'right' : 'center'
    ctx.save()
    ctx.globalAlpha = settings.opacity
    template.draw({
      ctx,
      box: result.box,
      unit: result.unit,
      photoRect: result.photoRect,
      params,
      show: settings.show,
      theme: settings.cardTheme,
      textAlign,
      fonts: settings.fonts,
      settings,
    })
    ctx.restore()
    return canvas
  } finally {
    bitmap.close()
  }
}

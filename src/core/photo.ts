import { parseExif, type ExifParams } from './exif'

export interface PhotoItem {
  id: string
  file: File
  name: string
  /** 缩略图 dataURL */
  thumbUrl: string
  /** 已按 EXIF orientation 摆正后的像素尺寸 */
  width: number
  height: number
  exif: ExifParams
}

export const SUPPORTED_RE = /\.(jpe?g|png|webp)$/i
/** Chromium canvas 单边上限 */
export const CANVAS_MAX_SIDE = 16384

let idSeq = 0

/** 导入照片:过滤扩展名,逐张解码取尺寸 + 生成缩略图 + 解析 EXIF;单张失败跳过。 */
export async function importPhotos(files: File[]): Promise<PhotoItem[]> {
  const items: PhotoItem[] = []
  for (const file of files) {
    if (!SUPPORTED_RE.test(file.name)) continue
    try {
      items.push(await buildItem(file))
    } catch {
      // 解码失败/尺寸超限的照片跳过
    }
  }
  return items
}

async function buildItem(file: File): Promise<PhotoItem> {
  const bitmap = await createImageBitmap(file)
  try {
    if (Math.max(bitmap.width, bitmap.height) > CANVAS_MAX_SIDE) {
      throw new Error('image exceeds canvas limit')
    }
    return {
      id: `p${++idSeq}`,
      file,
      name: file.name,
      thumbUrl: makeThumb(bitmap),
      width: bitmap.width,
      height: bitmap.height,
      exif: await parseExif(file),
    }
  } finally {
    bitmap.close()
  }
}

const THUMB_MAX = 320

function makeThumb(bitmap: ImageBitmap): string {
  const scale = Math.min(1, THUMB_MAX / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  ctx.drawImage(bitmap, 0, 0, w, h)
  return canvas.toDataURL('image/jpeg', 0.8)
}

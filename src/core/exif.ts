import exifr from 'exifr'

/** 水印所需的拍摄参数(EXIF 解析结果)。字段缺失为 null。 */
export interface ExifParams {
  make: string
  model: string
  lensMake: string
  lens: string
  artist: string
  focalLength: number | null // mm
  focal35: number | null // 35mm 等效焦距
  fNumber: number | null // f 值
  exposureTime: number | null // 秒
  iso: number | null
  dateOriginal: Date | null
  orientation: number // 1-8
  width: number | null // EXIF 记录的像素宽
  height: number | null
}

const TAGS = [
  'Make',
  'Model',
  'LensMake',
  'LensModel',
  'Artist',
  'FNumber',
  'ExposureTime',
  'ISO',
  'FocalLength',
  'FocalLengthIn35mmFormat',
  'DateTimeOriginal',
  'Orientation',
  'ExifImageWidth',
  'ExifImageHeight',
]

export function emptyExif(): ExifParams {
  return {
    make: '',
    model: '',
    lensMake: '',
    lens: '',
    artist: '',
    focalLength: null,
    focal35: null,
    fNumber: null,
    exposureTime: null,
    iso: null,
    dateOriginal: null,
    orientation: 1,
    width: null,
    height: null,
  }
}

/** 解析 EXIF;失败/无 EXIF 时返回空参数(不抛错)。 */
export async function parseExif(file: Blob): Promise<ExifParams> {
  try {
    const data = await exifr.parse(file, { pick: TAGS, reviveValues: true })
    if (!data) return emptyExif()
    return {
      make: str(data.Make),
      model: str(data.Model),
      lensMake: str(data.LensMake),
      lens: str(data.LensModel),
      artist: str(data.Artist),
      focalLength: num(data.FocalLength),
      focal35: num(data.FocalLengthIn35mmFormat),
      fNumber: num(data.FNumber),
      exposureTime: num(data.ExposureTime),
      iso: num(data.ISO),
      dateOriginal: data.DateTimeOriginal instanceof Date ? data.DateTimeOriginal : null,
      orientation: num(data.Orientation) ?? 1,
      width: num(data.ExifImageWidth),
      height: num(data.ExifImageHeight),
    }
  } catch {
    return emptyExif()
  }
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/* ==== 显示格式化(水印文案用)==== */

export function formatFNumber(f: number): string {
  const s = Number.isInteger(f) ? String(f) : f.toFixed(1)
  return `ƒ/${s}`
}

export function formatShutter(sec: number): string {
  if (sec >= 1) return `${Number.isInteger(sec) ? sec : sec.toFixed(1)}s`
  const den = Math.round(1 / sec)
  if (den > 0 && Math.abs(sec - 1 / den) < 0.02) return `1/${den}`
  return `${sec.toFixed(2)}s`
}

export function formatFocal(mm: number): string {
  return `${Math.round(mm)}mm`
}

export function formatDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 完整时间戳(署名信息条用):2022.08.01 23:50:27 */
export function formatTimestamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}
